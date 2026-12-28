/* GET    /api/listings            -> all listings, metadata + cover_image
                                      + image_count + zip_name/zip_size
                                      (NEVER html/css/js, the full images
                                      array, the code file, or zip_url —
                                      the ZIP is released via /api/code
                                      after seller approval; seed live
                                      preview via /api/demo?id=)
   GET    /api/listings?id=123     -> one listing incl. full images array
   GET    /api/listings?q=coffee   -> search title/description/category/seller
   GET    /api/listings?category=Mobile Apps
   POST   /api/listings            -> publish (Verified Sellers only —
                                      ID verification approved by admin;
                                      seller sets price + own payment
                                      account, uploads 1–5 screenshots +
                                      ONE code ZIP ≤30MB — any code,
                                      software, plugin or mobile app —
                                      already uploaded to Vercel Blob via
                                      POST /api/upload; body carries
                                      zip_url/zip_name/zip_size)
   PUT    /api/listings            -> edit own listing (owner or admin;
                                      {id, ...} same validation as POST,
                                      screenshots/ZIP optional — omitted
                                      keeps existing; pinned preserved)
   DELETE /api/listings?id=123     -> soft-delete own listing (owner or
                                      admin): gone from marketplace, but
                                      approved buyers keep their download
                                      and order history keeps its title
   /api/reviews (rewrite ?reviews=1, merged here — function budget):
   GET    ?listing_id=123          -> reviews + avg/count, public
   POST   {listing_id,rating,comment} -> rate 1-5⭐ + comment (signed-in,
                                      not own listing; re-post updates)
   DELETE ?listing_id=123          -> delete own review
   Fulbek-style phase 1 (rewrites into this function):
   GET    /api/seller?id=123       -> public seller profile: bio, stats
                                      (listings/sales/avg rating/
                                      followers/views), listings,
                                      reviews received. id=0 (or none)
                                      = KEDRE TECH starter shop.
   POST   /api/follow {seller_id}  -> follow seller (signed-in; seller
   DELETE /api/follow?seller_id=      notified; new listings notify
   GET    /api/follow?seller_id=      followers)
   GET    /api/favorites           -> my favorite ids + listings
   POST   /api/favorites {listing_id} -> toggle favorite ♥
   DELETE /api/favorites?listing_id=  -> remove favorite
   POST   /api/view {listing_id}   -> product view counter +1 (public)
   Fulbek-style phase 2 (rewrites into this function):
   /api/posts feed/like/comment/view/delete, /api/messages inbox
   chat, /api/topsellers — see handlePosts/handleMessages below.
   Phase 3 stage A (rewrites into this function):
   GET /api/seller?u=<username>, GET /api/people?q=, POST /api/report,
   POST /api/listing-status, GET ?mine=1 (own incl. draft/archived);
   public list/detail/search/seller/favorites are live-only.
   Phase 3 stage B (rewrites into this function):
   POST /api/boost {listing_id} + GET own boost requests,
   GET /api/activity (privacy-safe home ticker, first names only).
   Phase 3 stage C (rewrites into this function): photo/poll/locked
   teaser posts + group feed on /api/posts, /api/groups, /api/stories.
   Listings carry commission_pct (affiliate %, 0-50).

   Without DATABASE_URL: GET returns the 6 seed listings so the site works
   immediately; POST/DELETE return 503 until the database is connected. */
const { getSql, ensureSchema, publicListing, getSessionUser, notify, notifyAdmin, isAdmin, CATEGORIES, PAYMENT_METHODS, SEED } = require("./_db");

const MAX_CODE = 60000;        // per legacy file (html/css/js), if sent
const MAX_TOTAL_CODE = 150000; // all three together
const MAX_IMAGES = 5;
const MAX_IMAGE_CHARS = 600 * 1024;          // per screenshot data URL
const MAX_IMAGES_TOTAL = 2.5 * 1024 * 1024;  // all screenshots together
const MAX_THUMB_CHARS = 150 * 1024;          // 640px cover thumbnail
const MAX_FILE_B64 = 11 * 1024 * 1024;       // ≈ 8 MB legacy code file
const MAX_ZIP_BYTES = 30 * 1024 * 1024;      // seller ZIP delivery cap
const FILE_MIME = {
  zip: "application/zip",
  html: "text/html",
  rar: "application/vnd.rar",
  "7z": "application/x-7z-compressed"
};

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

/* Public listings data (no per-user fields — verified in publicListing)
   may be shared-cached at the edge for 20s so repeat visits and the
   marketplace grid skip the database entirely. Any request carrying an
   Authorization header, and every mutation, stays no-store. */
const PUBLIC_CACHE = "public, s-maxage=20, stale-while-revalidate=60";
function cachePublicGet(req, res) {
  const authed = !!(req.headers && (req.headers.authorization || req.headers.Authorization));
  res.setHeader("Cache-Control", authed ? "no-store" : PUBLIC_CACHE);
}

/* Validate the seller's chosen payment method/account. Returns
   { payment_method, payment_account, payment_name } or an error string. */
function validatePayment(b) {
  const method = String(b.payment_method || "").trim();
  if (!PAYMENT_METHODS.includes(method))
    return "Choose how buyers pay you: Telebirr, CBE or USDT.";
  let account = String(b.payment_account || "").trim();
  if (method === "USDT") {
    if (!/^[A-Za-z0-9]{26,64}$/.test(account))
      return "Enter a valid USDT wallet address (TRC20).";
  } else {
    account = account.replace(/[\s-]/g, "");
    if (!/^\d{9,16}$/.test(account))
      return "Enter your " + method + " account number (9–16 digits).";
  }
  const name = String(b.payment_name || "").trim();
  if (!name || name.length > 60)
    return "Enter the account holder name buyers will see.";
  return { payment_method: method, payment_account: account, payment_name: name };
}

/* Validate 1–5 screenshots (compressed data URLs from the sell form).
   Returns the images array or an error string. */
function validateImages(b) {
  const images = b.images;
  if (!Array.isArray(images) || images.length < 1)
    return "Add at least 1 screenshot — buyers need to see your code.";
  if (images.length > MAX_IMAGES)
    return "Maximum 5 screenshots per listing.";
  let total = 0;
  for (const img of images) {
    if (typeof img !== "string" ||
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img))
      return "Screenshots must be JPEG, PNG or WebP images.";
    if (img.length > MAX_IMAGE_CHARS)
      return "Each screenshot must be under 600 KB — try a smaller image.";
    total += img.length;
  }
  if (total > MAX_IMAGES_TOTAL)
    return "Screenshots are too large together (max 2.5 MB) — remove or shrink some.";
  return images;
}

/* Validate the optional small cover thumbnail (640px JPEG the sell form
   derives from the first screenshot) so grid responses stay light.
   Returns { cover_thumb } (null when none sent) or an error string —
   wrapped in an object so a valid data URL is never mistaken for the
   error string. */
function validateCoverThumb(b) {
  const t = b.cover_thumb;
  if (t == null) return { cover_thumb: null };
  if (typeof t !== "string" ||
      !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(t))
    return "Cover thumbnail must be a JPEG, PNG or WebP image.";
  if (t.length > MAX_THUMB_CHARS)
    return "Cover thumbnail is too large — please publish again.";
  return { cover_thumb: t };
}

/* Validate ONE optional community photo (post/story): compressed
   JPEG data URL from CODEMEN_IMAGE (≤1024px), same format/cap rules
   as a listing screenshot. Returns { image } (null when none sent)
   or { error } — wrapped so a data URL is never read as an error. */
function validatePostImage(raw) {
  if (raw == null || raw === "") return { image: null };
  if (typeof raw !== "string" ||
      !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw))
    return { error: "Photo must be a JPEG, PNG or WebP image." };
  if (raw.length > MAX_IMAGE_CHARS)
    return { error: "Photo is too large (max 600 KB) — try a smaller image." };
  return { image: raw };
}

/* Validate optional poll options: 2–4 distinct labels, 1–80 chars.
   Returns { options } (null when no poll sent) or { error }. */
function validatePollOptions(raw) {
  if (raw == null) return { options: null };
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 4)
    return { error: "A poll needs 2–4 options." };
  const options = raw.map((o) => String(o == null ? "" : o).trim());
  if (options.some((o) => !o || o.length > 80))
    return { error: "Each poll option must be 1–80 characters." };
  const lower = options.map((o) => o.toLowerCase());
  if (new Set(lower).size !== lower.length)
    return { error: "Poll options must be different from each other." };
  return { options };
}

/* Validate the required delivery ZIP (any code, software, plugin or
   mobile app code — one .zip, max 30MB). The browser uploads it
   straight to the PRIVATE Vercel Blob store (POST /api/upload issues
   the token), so the publish body only carries the resulting URL +
   pathname + name + size. The URL must be an https Vercel Blob URL
   (private or public host) — sellers cannot point a listing at an
   arbitrary external file. zip_pathname (from the upload result) is
   what GET /api/code signs into a short-lived download URL after
   approval; derived from the URL path when not sent.
   Returns { zip_url, zip_pathname, zip_name, zip_size } or error. */
function validateZip(b) {
  const url = String(b.zip_url || "").trim();
  if (!url)
    return "Add your code ZIP — any code, software, plugin or mobile app, one .zip up to 30 MB.";
  let u;
  try { u = new URL(url); } catch { return "ZIP upload did not finish — please publish again."; }
  if (u.protocol !== "https:" ||
      !(u.hostname.endsWith(".private.blob.vercel-storage.com") ||
        u.hostname.endsWith(".public.blob.vercel-storage.com") ||
        u.hostname.endsWith(".blob.vercel-storage.com")))
    return "ZIP must be uploaded through CodeMen — please publish again.";
  let pathname = String(b.zip_pathname || "").trim().replace(/^\/+/, "");
  if (!pathname) {
    try { pathname = decodeURIComponent(u.pathname).replace(/^\/+/, ""); }
    catch { pathname = u.pathname.replace(/^\/+/, ""); }
  }
  if (!pathname || pathname.length > 300 ||
      pathname.split("/").includes("..") || !/\.zip$/i.test(pathname))
    return "ZIP upload did not finish — please publish again.";
  const rawName = String(b.zip_name || "").split(/[\\/]/).pop().trim();
  if (!/\.zip$/i.test(rawName))
    return "Delivery file must be a .zip file.";
  const name = rawName.replace(/[^\w.\-]+/g, "_").slice(0, 120);
  const size = Number(b.zip_size);
  if (!Number.isInteger(size) || size <= 0)
    return "ZIP size is missing — please publish again.";
  if (size > MAX_ZIP_BYTES)
    return "ZIP must be 30 MB or smaller.";
  return { zip_url: url, zip_pathname: pathname, zip_name: name, zip_size: size };
}

/* Validate the optional legacy code file delivered after approval
   (pre-ZIP listings; new listings use validateZip above).
   Returns null (none), { file_name, mime, data_base64 }, or error string. */
function validateCodeFile(b) {
  const f = b.code_file;
  if (f == null) return null;
  if (typeof f !== "object") return "Code file is invalid.";
  const rawName = String(f.name || "").split(/[\\/]/).pop().trim();
  const ext = (rawName.split(".").pop() || "").toLowerCase();
  if (!FILE_MIME[ext])
    return "Code file must be a .zip, .html, .rar or .7z file.";
  const name = rawName.replace(/[^\w.\-]+/g, "_").slice(0, 120) || ("code." + ext);
  const data = String(f.data_base64 || "");
  if (!data || !/^[A-Za-z0-9+/=]+$/.test(data))
    return "Code file could not be read — please choose it again.";
  if (data.length > MAX_FILE_B64)
    return "Code file must be under 8 MB.";
  return { file_name: name, mime: FILE_MIME[ext], data_base64: data };
}

/* existing (edit only): omitted screenshots/ZIP/legacy code/stripe
   keep the stored values, so seed demos and the delivery ZIP survive
   an edit that only changes e.g. the price. */
function validateListing(b, user, existing) {
  if (!b || typeof b !== "object") return "Invalid request body.";
  const title = String(b.title || "").trim();
  if (title.length < 3 || title.length > 100) return "Title must be 3–100 characters.";
  if (!CATEGORIES.includes(b.category)) return "Please choose a valid category.";
  const price = Number(b.price_usd);
  if (!Number.isFinite(price) || price < 1 || price > 9999) return "Price must be between $1 and $9,999.";
  const seller = String(b.seller_name || "").trim() || (user && user.name) || "";
  if (!seller || seller.length > 60) return "Seller name is required (max 60 characters).";
  const contact = String(b.seller_contact || "").trim();
  if (!contact || contact.length > 80) return "Seller contact (Telegram/WhatsApp/email) is required.";
  const desc = String(b.description || "").trim();
  if (desc.length > 500) return "Description must be 500 characters or less.";
  let stripe = String(b.stripe_link != null ? b.stripe_link
    : (existing && existing.stripe_link) || "").trim();
  if (stripe) {
    let u;
    try { u = new URL(stripe); } catch { return "Stripe Payment Link is not a valid URL."; }
    if (u.protocol !== "https:" || !/(^|\.)stripe\.com$/.test(u.hostname))
      return "Stripe link must be an https://buy.stripe.com/… payment link.";
  } else stripe = null;
  const pay = validatePayment(b);
  if (typeof pay === "string") return pay;
  let images;
  if (existing && b.images == null) {
    images = Array.isArray(existing.images) ? existing.images : [];
  } else {
    images = validateImages(b);
    if (typeof images === "string") return images;
  }
  const thumb = validateCoverThumb(b);
  if (typeof thumb === "string") return thumb;
  const coverThumb = thumb.cover_thumb != null ? thumb.cover_thumb
    : (existing ? (existing.cover_thumb || null) : null);
  let zip, zipReplaced = false;
  if (existing && !String(b.zip_url || "").trim()) {
    zip = {
      zip_url: existing.zip_url || null,
      zip_pathname: existing.zip_pathname || null,
      zip_name: existing.zip_name || null,
      zip_size: existing.zip_size == null ? null : Number(existing.zip_size)
    };
  } else {
    zip = validateZip(b);
    if (typeof zip === "string") return zip;
    zipReplaced = true;
  }
  const codeFile = validateCodeFile(b);
  if (typeof codeFile === "string") return codeFile;
  /* Legacy inline code is no longer collected in the sell form; accept
     it if sent (capped) but never require it — new listings store ''. */
  const html = String(b.html != null ? b.html : (existing && existing.html) || ""),
        css = String(b.css != null ? b.css : (existing && existing.css) || ""),
        js = String(b.js != null ? b.js : (existing && existing.js) || "");
  if (html.length > MAX_CODE || css.length > MAX_CODE || js.length > MAX_CODE)
    return "Each code file must be under 60,000 characters.";
  if (html.length + css.length + js.length > MAX_TOTAL_CODE)
    return "Total code must be under 150,000 characters.";
  /* Phase 3 stage A: tags (comma text, max 8), compare-at price
     (optional, must beat the price), draft/live/archived status. */
  let tagList;
  if (b.tags == null && existing) {
    tagList = Array.isArray(existing.tags) ? existing.tags
      : String(existing.tags || "").split(",").map((x) => x.trim()).filter(Boolean);
  } else {
    const raw = Array.isArray(b.tags) ? b.tags.join(",") : String(b.tags || "");
    tagList = [...new Set(raw.split(",").map((x) =>
      x.trim().toLowerCase().replace(/\s+/g, " ")).filter(Boolean))];
    if (tagList.length > 8) return "Maximum 8 tags per listing.";
    for (const tag of tagList)
      if (tag.length > 30 || !/^[a-z0-9][a-z0-9 _-]*$/.test(tag))
        return "Tags must be 1-30 characters: letters, numbers, spaces, - or _ (comma separated, max 8).";
  }
  let compareAt;
  if (b.compare_at_usd === undefined && existing)
    compareAt = existing.compare_at_usd == null ? null : Number(existing.compare_at_usd);
  else if (b.compare_at_usd == null || String(b.compare_at_usd).trim() === "")
    compareAt = null;
  else {
    compareAt = Number(b.compare_at_usd);
    if (!Number.isFinite(compareAt) || compareAt <= price || compareAt > 99999)
      return "Compare-at price must be higher than your price (or leave it empty).";
    compareAt = Math.round(compareAt * 100) / 100;
  }
  /* Phase 3 stage B: affiliate commission % promoters earn (0-50). */
  let commissionPct;
  if (b.commission_pct === undefined && existing)
    commissionPct = existing.commission_pct == null ? 0 : Number(existing.commission_pct);
  else if (b.commission_pct == null || String(b.commission_pct).trim() === "")
    commissionPct = 0;
  else {
    commissionPct = Number(b.commission_pct);
    if (!Number.isInteger(commissionPct) || commissionPct < 0 || commissionPct > 50)
      return "Affiliate commission must be a whole number between 0 and 50%.";
  }
  let status;
  if (b.status === undefined || b.status === null || b.status === "")
    status = existing ? (existing.status || "live") : "live";
  else if (["draft", "live", "archived"].includes(String(b.status)))
    status = String(b.status);
  else return "Status must be draft, live or archived.";
  return {
    title, category: b.category, price_usd: Math.round(price * 100) / 100,
    seller_name: seller, seller_contact: contact, description: desc,
    stripe_link: stripe, html, css, js, images, cover_thumb: coverThumb,
    zip_url: zip.zip_url, zip_pathname: zip.zip_pathname,
    zip_name: zip.zip_name, zip_size: zip.zip_size,
    zip_replaced: zipReplaced,
    code_file: codeFile, tags: tagList.join(","), compare_at_usd: compareAt,
    status, commission_pct: commissionPct, ...pay
  };
}

/* ---------- product reviews: /api/reviews (rewrite ?reviews=1) ----------
   Merged into this function — Hobby plan function budget (10).
   GET    /api/reviews?listing_id=123 -> { reviews, avg_rating,
          review_count, my_review } newest first, public.
   POST   /api/reviews {listing_id, rating 1-5, comment ≤500}
          signed-in only, never own listing; re-posting updates the
          user's existing review (UNIQUE listing_id+user_id).
   DELETE /api/reviews?listing_id=123 -> delete own review. */
function publicReview(r) {
  return {
    id: Number(r.id),
    user_id: Number(r.user_id),
    name: r.name || "",
    username: r.username || null,
    picture: r.picture || null,
    is_verified_seller: !!r.is_verified_seller,
    rating: Number(r.rating),
    comment: r.comment || "",
    created_at: r.created_at || null
  };
}

async function reviewAggregate(sql, listingId) {
  const rows = await sql`
    SELECT AVG(rating)::float AS avg_rating, COUNT(*)::int AS review_count
    FROM reviews WHERE listing_id = ${listingId}`;
  const a = rows[0] || {};
  return {
    avg_rating: a.avg_rating == null ? null
      : Math.round(Number(a.avg_rating) * 10) / 10,
    review_count: Number(a.review_count || 0)
  };
}

async function handleReviews(req, res, sql) {
  if (!sql) {
    if (req.method === "GET")
      return res.status(200).json({ reviews: [], avg_rating: null, review_count: 0, my_review: null, source: "seed" });
    return fail(res, 503, "Reviews open soon — the CodeMen database is being connected.");
  }
  try {
    await ensureSchema(sql);

    if (req.method === "GET") {
      const listingId = Number(req.query && req.query.listing_id);
      if (!Number.isInteger(listingId) || listingId <= 0)
        return fail(res, 400, "A valid listing id is required.");
      const found = await sql`
        SELECT id FROM listings
        WHERE id = ${listingId} AND deleted_at IS NULL AND status = 'live'`;
      if (!found.length) return fail(res, 404, "That listing no longer exists.");
      const rows = await sql`
        SELECT r.id, r.user_id, r.rating, r.comment, r.created_at,
               u.name, u.username, u.picture, u.is_verified_seller
        FROM reviews r JOIN users u ON u.id = r.user_id
        WHERE r.listing_id = ${listingId}
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT 100`;
      const agg = await reviewAggregate(sql, listingId);
      let myReview = null;
      const user = await getSessionUser(sql, req);
      if (user) {
        const mine = rows.find((r) => Number(r.user_id) === user.id);
        if (mine) myReview = publicReview(mine);
      }
      /* my_review is per-user: never shared-cache an authed response. */
      cachePublicGet(req, res);
      return res.status(200).json({
        reviews: rows.map(publicReview),
        avg_rating: agg.avg_rating, review_count: agg.review_count,
        my_review: myReview
      });
    }

    if (req.method === "POST") {
      const user = await getSessionUser(sql, req);
      if (!user) return fail(res, 401, "Continue with Google to rate this product.");
      const b = req.body || {};
      const listingId = Number(b.listing_id);
      if (!Number.isInteger(listingId) || listingId <= 0)
        return fail(res, 400, "A valid listing id is required.");
      const rating = Number(b.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5)
        return fail(res, 400, "Choose a rating from 1 to 5 stars.");
      const comment = String(b.comment || "").trim();
      if (comment.length > 500)
        return fail(res, 400, "Comment must be 500 characters or less.");
      const found = await sql`
        SELECT id, user_id, title FROM listings
        WHERE id = ${listingId} AND deleted_at IS NULL AND status = 'live'`;
      if (!found.length) return fail(res, 404, "That listing no longer exists.");
      const listing = found[0];
      if (listing.user_id != null && Number(listing.user_id) === user.id)
        return fail(res, 403, "You cannot review your own product.");
      const rows = await sql`
        INSERT INTO reviews (listing_id, user_id, rating, comment)
        VALUES (${listingId}, ${user.id}, ${rating}, ${comment})
        ON CONFLICT (listing_id, user_id) DO UPDATE
          SET rating = EXCLUDED.rating, comment = EXCLUDED.comment,
              created_at = now()
        RETURNING id, user_id, rating, comment, created_at`;
      const agg = await reviewAggregate(sql, listingId);
      /* Tell the seller (admin for seed listings) — in-app + push. */
      const stars = "⭐".repeat(rating);
      const title = "⭐ New review on your listing";
      const body = stars + " " + rating + "/5 on \"" + listing.title + "\"" +
        (comment ? " — \"" + comment.slice(0, 120) + "\"" : "");
      if (listing.user_id != null)
        await notify(sql, Number(listing.user_id), "review", title, body, listingId, null);
      else
        await notifyAdmin(sql, "review", title, body, listingId, null);
      return res.status(200).json({
        review: publicReview(Object.assign({}, rows[0], {
          name: user.name, username: user.username, picture: user.picture,
          is_verified_seller: user.is_verified_seller
        })),
        avg_rating: agg.avg_rating, review_count: agg.review_count
      });
    }

    if (req.method === "DELETE") {
      const user = await getSessionUser(sql, req);
      if (!user) return fail(res, 401, "Continue with Google to manage your review.");
      const listingId = Number(req.query && req.query.listing_id);
      if (!Number.isInteger(listingId) || listingId <= 0)
        return fail(res, 400, "A valid listing id is required.");
      await sql`
        DELETE FROM reviews
        WHERE listing_id = ${listingId} AND user_id = ${user.id}`;
      const agg = await reviewAggregate(sql, listingId);
      return res.status(200).json({
        ok: true, avg_rating: agg.avg_rating, review_count: agg.review_count
      });
    }

    res.setHeader("Allow", "GET, POST, DELETE");
    return fail(res, 405, "Method not allowed.");
  } catch (err) {
    console.error("/api/reviews failed:", err);
    return fail(res, 503, "Could not load reviews. Please try again.");
  }
}

/* ---------- Fulbek-style phase 1: seller profiles, follows,
   favorites, views (owner direction 2026-12-28, own style/content).
   All merged into this function — Hobby function budget (10).
   Seed/KEDRE TECH listings have user_id NULL: their shop is
   /seller?id=0, backed by the admin account for follows. ---------- */
async function adminUserId(sql) {
  const rows = await sql`
    SELECT id FROM users WHERE lower(email) = 'kedretech@gmail.com' LIMIT 1`;
  return rows.length ? Number(rows[0].id) : null;
}

/* Resolve a follow target: 0 = KEDRE TECH shop -> admin account. */
async function resolveSellerId(sql, raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 0) return null;
  if (id === 0) return adminUserId(sql);
  const rows = await sql`SELECT id FROM users WHERE id = ${id} LIMIT 1`;
  return rows.length ? id : null;
}

async function sellerListings(sql, sellerId) {
  /* sellerId null = KEDRE TECH starter (seed) listings. */
  return sql`
    SELECT l.id, l.user_id, l.title, l.category, l.price_usd, l.seller_name,
      l.seller_contact, l.description, l.stripe_link, l.payment_method,
      l.payment_account, l.payment_name, l.zip_name, l.zip_size,
      l.pinned, l.rating, l.sales, l.views, l.created_at,
      l.tags, l.compare_at_usd, l.commission_pct, l.status, u.username AS seller_username,
      COALESCE(l.cover_thumb, l.images->>0) AS cover_image,
      jsonb_array_length(l.images) AS image_count,
      rv.avg_rating, rv.review_count,
      (l.user_id IS NULL OR COALESCE(u.is_verified_seller, false)) AS seller_verified
    FROM listings l
    LEFT JOIN users u ON u.id = l.user_id
    LEFT JOIN (SELECT listing_id, AVG(rating)::float AS avg_rating,
                 COUNT(*)::int AS review_count
               FROM reviews GROUP BY listing_id) rv ON rv.listing_id = l.id
    WHERE l.deleted_at IS NULL AND l.status = 'live'
      AND ((${sellerId}::int IS NULL AND l.user_id IS NULL)
           OR l.user_id = ${sellerId})
    ORDER BY l.pinned DESC, l.created_at DESC, l.id DESC
    LIMIT 100`;
}

async function handleSeller(req, res, sql) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return fail(res, 405, "Method not allowed.");
  }
  const rawId = req.query && req.query.id;
  /* Phase 3: /seller?u=<username> in addition to ?id=. */
  const rawU = String((req.query && req.query.u) || "").trim()
    .replace(/^@/, "").toLowerCase();
  let id = rawId == null || rawId === "" || rawId === "kedre" ? 0 : Number(rawId);
  if (!rawU && (!Number.isInteger(id) || id < 0))
    return fail(res, 400, "A valid seller id is required.");
  if (!sql) {
    if (rawU && rawU !== "kedretech")
      return fail(res, 404, "That seller no longer exists.");
    if (!rawU && id !== 0) return fail(res, 404, "That seller no longer exists.");
    cachePublicGet(req, res);
    const list = SEED.map(publicListing);
    return res.status(200).json({
      seller: { id: 0, follow_id: null, name: "KEDRE TECH",
        username: "kedretech", picture: null, cover: null,
        bio: null, is_verified_seller: true, is_kedre: true, created_at: null },
      stats: { listings: list.length,
        sales: list.reduce((n, l) => n + (l.sales || 0), 0),
        avg_rating: null, review_count: 0, followers: 0, views: 0 },
      is_following: false, is_self: false,
      listings: list, reviews: [], source: "seed"
    });
  }
  try {
    await ensureSchema(sql);
    const me = await getSessionUser(sql, req);
    if (rawU) {
      const urows = await sql`
        SELECT id FROM users WHERE username = ${rawU} LIMIT 1`;
      if (!urows.length)
        return fail(res, 404, "That seller no longer exists.");
      id = Number(urows[0].id);
    }
    let seller, followId, listingRows;
    if (id === 0) {
      followId = await adminUserId(sql);
      let admin = null;
      if (followId) {
        const rows = await sql`
          SELECT name, username, picture, cover, bio, created_at FROM users
          WHERE id = ${followId} LIMIT 1`;
        admin = rows[0] || null;
      }
      seller = {
        id: 0, follow_id: followId, name: "KEDRE TECH",
        username: admin && admin.username ? admin.username : "kedretech",
        picture: admin ? admin.picture : null,
        cover: admin ? admin.cover : null,
        bio: admin ? admin.bio : null,
        is_verified_seller: true, is_kedre: true,
        created_at: admin ? admin.created_at : null
      };
      listingRows = await sellerListings(sql, null);
    } else {
      const rows = await sql`
        SELECT id, name, username, picture, cover, bio, is_verified_seller, created_at
        FROM users WHERE id = ${id} LIMIT 1`;
      if (!rows.length) return fail(res, 404, "That seller no longer exists.");
      const u = rows[0];
      followId = id;
      seller = {
        id, follow_id: id, name: u.name || "CodeMen seller",
        username: u.username || null,
        picture: u.picture || null, cover: u.cover || null, bio: u.bio || null,
        is_verified_seller: !!u.is_verified_seller, is_kedre: false,
        created_at: u.created_at || null
      };
      listingRows = await sellerListings(sql, id);
    }
    const agg = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM follows
          WHERE seller_id = ${followId}) AS followers,
        (SELECT AVG(r.rating)::float FROM reviews r
          JOIN listings l ON l.id = r.listing_id
          WHERE l.deleted_at IS NULL
            AND ((${id} = 0 AND l.user_id IS NULL) OR l.user_id = ${id}))
          AS avg_rating,
        (SELECT COUNT(*)::int FROM reviews r
          JOIN listings l ON l.id = r.listing_id
          WHERE l.deleted_at IS NULL
            AND ((${id} = 0 AND l.user_id IS NULL) OR l.user_id = ${id}))
          AS review_count,
        (${me ? me.id : null}::int IS NOT NULL AND EXISTS (
          SELECT 1 FROM follows
          WHERE follower_id = ${me ? me.id : null}
            AND seller_id = ${followId})) AS is_following`;
    const a = agg[0] || {};
    const reviewRows = await sql`
      SELECT r.id, r.user_id, r.rating, r.comment, r.created_at,
             u.name, u.username, u.picture, u.is_verified_seller,
             l.title AS listing_title, l.id AS listing_id
      FROM reviews r
      JOIN users u ON u.id = r.user_id
      JOIN listings l ON l.id = r.listing_id
      WHERE l.deleted_at IS NULL
        AND ((${id} = 0 AND l.user_id IS NULL) OR l.user_id = ${id})
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT 20`;
    const listings = listingRows.map(publicListing);
    /* is_following/is_self are per-user: authed responses no-store. */
    cachePublicGet(req, res);
    return res.status(200).json({
      seller,
      stats: {
        listings: listings.length,
        sales: listings.reduce((n, l) => n + (l.sales || 0), 0),
        avg_rating: a.avg_rating == null ? null
          : Math.round(Number(a.avg_rating) * 10) / 10,
        review_count: Number(a.review_count || 0),
        followers: Number(a.followers || 0),
        views: listings.reduce((n, l) => n + (l.views || 0), 0)
      },
      is_following: !!a.is_following,
      is_self: !!(me && followId && me.id === followId),
      listings,
      reviews: reviewRows.map((r) => Object.assign(publicReview(r), {
        listing_id: Number(r.listing_id), listing_title: r.listing_title
      })),
      source: "database"
    });
  } catch (err) {
    console.error("/api/seller failed:", err);
    return fail(res, 503, "Could not load the seller. Please try again.");
  }
}

async function handleFollow(req, res, sql) {
  if (!sql) return fail(res, 503, "Following opens soon — the CodeMen database is being connected.");
  try {
    await ensureSchema(sql);
    const rawId = req.method === "POST"
      ? (req.body && req.body.seller_id)
      : (req.query && req.query.seller_id);
    const sellerId = await resolveSellerId(sql, rawId);
    if (!sellerId) return fail(res, 404, "That seller no longer exists.");
    const count = async () => {
      const rows = await sql`
        SELECT COUNT(*)::int AS n FROM follows WHERE seller_id = ${sellerId}`;
      return Number(rows[0].n || 0);
    };
    if (req.method === "GET") {
      const me = await getSessionUser(sql, req);
      let following = false;
      if (me) {
        const rows = await sql`
          SELECT 1 FROM follows
          WHERE follower_id = ${me.id} AND seller_id = ${sellerId}`;
        following = rows.length > 0;
      }
      return res.status(200).json({ following, followers: await count() });
    }
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google to follow sellers.");
    if (sellerId === user.id)
      return fail(res, 400, "You cannot follow yourself.");
    if (req.method === "POST") {
      const rows = await sql`
        INSERT INTO follows (follower_id, seller_id)
        VALUES (${user.id}, ${sellerId})
        ON CONFLICT (follower_id, seller_id) DO NOTHING
        RETURNING follower_id`;
      if (rows.length) {
        await notify(sql, sellerId, "new_follower", "👥 New follower",
          (user.name || "A CodeMen user") + " started following your shop.",
          null, null);
      }
      return res.status(200).json({ following: true, followers: await count() });
    }
    if (req.method === "DELETE") {
      await sql`
        DELETE FROM follows
        WHERE follower_id = ${user.id} AND seller_id = ${sellerId}`;
      return res.status(200).json({ following: false, followers: await count() });
    }
    res.setHeader("Allow", "GET, POST, DELETE");
    return fail(res, 405, "Method not allowed.");
  } catch (err) {
    console.error("/api/follow failed:", err);
    return fail(res, 503, "Could not update following. Please try again.");
  }
}

async function handleFavorites(req, res, sql) {
  if (!sql) return fail(res, 503, "Favorites open soon — the CodeMen database is being connected.");
  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google to save favorites.");
    if (req.method === "GET") {
      const rows = await sql`
        SELECT l.id, l.user_id, l.title, l.category, l.price_usd, l.seller_name,
          l.seller_contact, l.description, l.stripe_link, l.payment_method,
          l.payment_account, l.payment_name, l.zip_name, l.zip_size,
          l.pinned, l.rating, l.sales, l.views, l.created_at,
          l.tags, l.compare_at_usd, l.commission_pct, l.status, u.username AS seller_username,
          COALESCE(l.cover_thumb, l.images->>0) AS cover_image,
          jsonb_array_length(l.images) AS image_count,
          rv.avg_rating, rv.review_count,
          (l.user_id IS NULL OR COALESCE(u.is_verified_seller, false)) AS seller_verified
        FROM favorites f
        JOIN listings l ON l.id = f.listing_id
        LEFT JOIN users u ON u.id = l.user_id
        LEFT JOIN (SELECT listing_id, AVG(rating)::float AS avg_rating,
                     COUNT(*)::int AS review_count
                   FROM reviews GROUP BY listing_id) rv ON rv.listing_id = l.id
        WHERE f.user_id = ${user.id} AND l.deleted_at IS NULL AND l.status = 'live'
        ORDER BY f.created_at DESC
        LIMIT 100`;
      const listings = rows.map(publicListing);
      return res.status(200).json({
        favorites: listings.map((l) => l.id), listings
      });
    }
    const rawId = req.method === "POST"
      ? (req.body && req.body.listing_id)
      : (req.query && req.query.listing_id);
    const listingId = Number(rawId);
    if (!Number.isInteger(listingId) || listingId <= 0)
      return fail(res, 400, "A valid listing id is required.");
    if (req.method === "POST") {
      /* Toggle: insert, or delete if already favorited. */
      const found = await sql`
        SELECT id FROM listings
        WHERE id = ${listingId} AND deleted_at IS NULL AND status = 'live'`;
      if (!found.length) return fail(res, 404, "That listing no longer exists.");
      const rows = await sql`
        INSERT INTO favorites (user_id, listing_id)
        VALUES (${user.id}, ${listingId})
        ON CONFLICT (user_id, listing_id) DO NOTHING
        RETURNING listing_id`;
      if (rows.length)
        return res.status(200).json({ favorite: true, listing_id: listingId });
      await sql`
        DELETE FROM favorites
        WHERE user_id = ${user.id} AND listing_id = ${listingId}`;
      return res.status(200).json({ favorite: false, listing_id: listingId });
    }
    if (req.method === "DELETE") {
      await sql`
        DELETE FROM favorites
        WHERE user_id = ${user.id} AND listing_id = ${listingId}`;
      return res.status(200).json({ favorite: false, listing_id: listingId });
    }
    res.setHeader("Allow", "GET, POST, DELETE");
    return fail(res, 405, "Method not allowed.");
  } catch (err) {
    console.error("/api/favorites failed:", err);
    return fail(res, 503, "Could not update favorites. Please try again.");
  }
}

async function handleView(req, res, sql) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(res, 405, "Method not allowed.");
  }
  const listingId = Number(req.body && req.body.listing_id);
  if (!Number.isInteger(listingId) || listingId <= 0)
    return fail(res, 400, "A valid listing id is required.");
  if (!sql) return res.status(200).json({ ok: true, views: null, source: "seed" });
  try {
    await ensureSchema(sql);
    const rows = await sql`
      UPDATE listings SET views = views + 1
      WHERE id = ${listingId} AND deleted_at IS NULL AND status = 'live'
      RETURNING views`;
    if (!rows.length) return fail(res, 404, "That listing no longer exists.");
    return res.status(200).json({ ok: true, views: Number(rows[0].views) });
  } catch (err) {
    console.error("/api/view failed:", err);
    return fail(res, 503, "Could not count the view.");
  }
}


/* ---------- Fulbek-style phase 2: community posts, inbox chat,
   top sellers (owner direction 2026-12-28, own style/content).
   All merged into this function — Hobby function budget (10).
   /api/posts     (rewrite ?posts=1)
     GET  ?tab=all|following[&id=]   -> feed newest first (public;
                                        following needs sign-in)
     GET  ?post_id=&comments=1       -> comments for one post
     POST {body, listing_id?}        -> create (attach OWN listing;
                                        admin may attach seed)
     POST {action:"like", post_id}   -> toggle ♥ (author notified)
     POST {action:"comment", post_id, body} -> comment (notified)
     POST {action:"view", post_id}   -> view counter +1 (public)
     DELETE ?id=                     -> delete own post (admin: any)
   /api/messages  (rewrite ?messages=1, signed-in only)
     GET                             -> conversations + unread total
     GET  ?with=<id>[&listing=]      -> thread (marks incoming read)
     GET  ?unread=1                  -> { unread } badge count
     POST {to, body, listing_id?}    -> send (to=0 = KEDRE TECH/admin;
                                        receiver notified in-app+push)
   /api/topsellers (rewrite ?topsellers=1)
     GET                             -> sellers by followers/sales     */
/* Public post shape. LOCKED posts: the full body (and photo/poll)
   is sent ONLY to the author and admin. Everyone else — signed-in
   or guest — gets locked:true + a teaser of the first ~80 chars;
   the rest of the body never leaves the server in this payload. */
const LOCKED_TEASER_CHARS = 80;
function pollShape(options, votesObj, myVote) {
  if (!Array.isArray(options) || options.length < 2) return null;
  const counts = options.map((_, i) =>
    Number((votesObj && votesObj[String(i)]) || 0));
  return {
    options: options.map((o) => String(o)),
    votes: counts,
    total_votes: counts.reduce((n, c) => n + c, 0),
    my_vote: myVote == null ? null : Number(myVote)
  };
}
function publicPost(r, viewer) {
  const locked = !!r.locked;
  const canSeeFull = !locked || (viewer &&
    (Number(viewer.id) === Number(r.user_id) || isAdmin(viewer)));
  const fullBody = r.body || "";
  return {
    id: Number(r.id),
    user_id: Number(r.user_id),
    author_name: r.author_name || "CodeMen user",
    author_username: r.author_username || null,
    author_picture: r.author_picture || null,
    author_verified: !!r.author_verified,
    body: canSeeFull ? fullBody : fullBody.slice(0, LOCKED_TEASER_CHARS),
    locked: locked,
    price_usd: locked && r.price_usd != null ? Number(r.price_usd) : null,
    image: canSeeFull ? (r.image || null) : null,
    poll: canSeeFull
      ? pollShape(r.poll_options, r.poll_votes, r.my_vote) : null,
    group_id: r.group_id == null ? null : Number(r.group_id),
    group: r.group_id == null ? null : {
      id: Number(r.group_id), name: r.g_name || "",
      emoji: r.g_emoji || "🌍", color: r.g_color || "#b6f34a"
    },
    listing_id: r.listing_id == null ? null : Number(r.listing_id),
    listing: r.l_title ? {
      id: Number(r.listing_id), title: r.l_title,
      price_usd: Number(r.l_price), cover_image: r.l_cover || null,
      seller_name: r.l_seller || "", user_id: r.l_user_id == null ? null : Number(r.l_user_id)
    } : null,
    views: Number(r.views || 0),
    likes: Number(r.likes || 0),
    comments: Number(r.comments || 0),
    liked_by_me: !!r.liked_by_me,
    created_at: r.created_at || null
  };
}

async function postRows(sql, meId, tab, onlyId, groupId) {
  return sql`
    SELECT p.id, p.user_id, p.body, p.listing_id, p.views, p.created_at,
      p.image, p.poll_options, p.locked, p.price_usd, p.group_id,
      g.name AS g_name, g.emoji AS g_emoji, g.color AS g_color,
      u.name AS author_name, u.username AS author_username,
      u.picture AS author_picture,
      u.is_verified_seller AS author_verified,
      l.title AS l_title, l.price_usd AS l_price,
      COALESCE(l.cover_thumb, l.images->>0) AS l_cover,
      l.seller_name AS l_seller, l.user_id AS l_user_id,
      (SELECT COUNT(*)::int FROM post_likes WHERE post_id = p.id) AS likes,
      (SELECT COUNT(*)::int FROM post_comments WHERE post_id = p.id) AS comments,
      (SELECT COALESCE(jsonb_object_agg(option_idx::text, cnt), '{}'::jsonb)
         FROM (SELECT option_idx, COUNT(*)::int AS cnt
               FROM post_votes WHERE post_id = p.id
               GROUP BY option_idx) v) AS poll_votes,
      (SELECT option_idx FROM post_votes
        WHERE post_id = p.id AND user_id = ${meId}) AS my_vote,
      (${meId}::int IS NOT NULL AND EXISTS (
        SELECT 1 FROM post_likes
        WHERE post_id = p.id AND user_id = ${meId})) AS liked_by_me
    FROM posts p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN groups g ON g.id = p.group_id
    LEFT JOIN listings l ON l.id = p.listing_id AND l.deleted_at IS NULL AND l.status = 'live'
    WHERE (${onlyId}::int IS NULL OR p.id = ${onlyId})
      AND (${groupId == null ? null : groupId}::int IS NULL
           OR p.group_id = ${groupId == null ? null : groupId})
      AND (${tab} <> 'following' OR p.user_id = ${meId}
           OR EXISTS (SELECT 1 FROM follows f
                      WHERE f.follower_id = ${meId} AND f.seller_id = p.user_id))
    ORDER BY p.created_at DESC, p.id DESC
    LIMIT 50`;
}

async function handlePosts(req, res, sql) {
  if (!sql) {
    if (req.method === "GET")
      return res.status(200).json({ posts: [], source: "seed" });
    return fail(res, 503, "Community opens soon — the CodeMen database is being connected.");
  }
  try {
    await ensureSchema(sql);
    const me = await getSessionUser(sql, req);

    if (req.method === "GET") {
      /* Comments for one post. */
      if (req.query && req.query.comments) {
        const postId = Number(req.query.post_id);
        if (!Number.isInteger(postId) || postId <= 0)
          return fail(res, 400, "A valid post id is required.");
        const rows = await sql`
          SELECT c.id, c.post_id, c.user_id, c.body, c.created_at,
                 u.name, u.username, u.picture, u.is_verified_seller
          FROM post_comments c JOIN users u ON u.id = c.user_id
          WHERE c.post_id = ${postId}
          ORDER BY c.created_at ASC, c.id ASC
          LIMIT 200`;
        return res.status(200).json({
          comments: rows.map((r) => ({
            id: Number(r.id), post_id: Number(r.post_id),
            user_id: Number(r.user_id), name: r.name || "CodeMen user",
            username: r.username || null, picture: r.picture || null,
            is_verified_seller: !!r.is_verified_seller,
            body: r.body, created_at: r.created_at
          }))
        });
      }
      const tab = req.query && req.query.tab === "following" ? "following" : "all";
      if (tab === "following" && !me)
        return fail(res, 401, "Continue with Google to see posts from sellers you follow.");
      const onlyId = req.query && req.query.id != null ? Number(req.query.id) : null;
      if (onlyId != null && (!Number.isInteger(onlyId) || onlyId <= 0))
        return fail(res, 400, "A valid post id is required.");
      const groupId = req.query && req.query.group != null && req.query.group !== ""
        ? Number(req.query.group) : null;
      if (groupId != null && (!Number.isInteger(groupId) || groupId <= 0))
        return fail(res, 400, "A valid group id is required.");
      if (groupId != null) {
        const g = await sql`SELECT id FROM groups WHERE id = ${groupId}`;
        if (!g.length) return fail(res, 404, "That group no longer exists.");
      }
      const rows = await postRows(sql, me ? me.id : null, tab, onlyId, groupId);
      cachePublicGet(req, res);
      return res.status(200).json({
        posts: rows.map((r) => publicPost(r, me)), source: "database"
      });
    }

    if (req.method === "DELETE") {
      if (!me) return fail(res, 401, "Continue with Google to manage your posts.");
      const id = Number(req.query && req.query.id);
      if (!Number.isInteger(id) || id <= 0)
        return fail(res, 400, "A valid post id is required.");
      const found = await sql`SELECT user_id FROM posts WHERE id = ${id}`;
      if (!found.length) return fail(res, 404, "That post no longer exists.");
      if (Number(found[0].user_id) !== me.id && !isAdmin(me))
        return fail(res, 403, "You can only delete your own posts.");
      await sql`DELETE FROM posts WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST, DELETE");
      return fail(res, 405, "Method not allowed.");
    }
    const b = req.body || {};
    const action = String(b.action || "create");

    /* View counter is public (session-throttled client-side). */
    if (action === "view") {
      const postId = Number(b.post_id);
      if (!Number.isInteger(postId) || postId <= 0)
        return fail(res, 400, "A valid post id is required.");
      const rows = await sql`
        UPDATE posts SET views = views + 1 WHERE id = ${postId}
        RETURNING views`;
      if (!rows.length) return fail(res, 404, "That post no longer exists.");
      return res.status(200).json({ ok: true, views: Number(rows[0].views) });
    }

    if (!me) return fail(res, 401, "Continue with Google to join the community.");

    if (action === "vote") {
      const postId = Number(b.post_id);
      const optionIdx = Number(b.option_idx);
      if (!Number.isInteger(postId) || postId <= 0)
        return fail(res, 400, "A valid post id is required.");
      if (!Number.isInteger(optionIdx) || optionIdx < 0 || optionIdx > 3)
        return fail(res, 400, "Choose a valid poll option.");
      const found = await sql`
        SELECT user_id, poll_options, locked FROM posts WHERE id = ${postId}`;
      if (!found.length) return fail(res, 404, "That post no longer exists.");
      const options = found[0].poll_options;
      if (!Array.isArray(options) || options.length < 2)
        return fail(res, 400, "That post has no poll.");
      if (optionIdx >= options.length)
        return fail(res, 400, "Choose a valid poll option.");
      if (found[0].locked && Number(found[0].user_id) !== me.id && !isAdmin(me))
        return fail(res, 403, "That poll is locked — message the author to unlock it.");
      /* Vote once; voting again moves the vote (PK post+user). */
      await sql`
        INSERT INTO post_votes (post_id, user_id, option_idx)
        VALUES (${postId}, ${me.id}, ${optionIdx})
        ON CONFLICT (post_id, user_id)
        DO UPDATE SET option_idx = EXCLUDED.option_idx`;
      const tally = await sql`
        SELECT option_idx, COUNT(*)::int AS n FROM post_votes
        WHERE post_id = ${postId} GROUP BY option_idx`;
      const votesObj = {};
      tally.forEach((r) => { votesObj[String(r.option_idx)] = Number(r.n); });
      return res.status(200).json({
        poll: pollShape(options, votesObj, optionIdx)
      });
    }

    if (action === "like" || action === "comment") {
      const postId = Number(b.post_id);
      if (!Number.isInteger(postId) || postId <= 0)
        return fail(res, 400, "A valid post id is required.");
      const found = await sql`
        SELECT user_id, body FROM posts WHERE id = ${postId}`;
      if (!found.length) return fail(res, 404, "That post no longer exists.");
      const authorId = Number(found[0].user_id);
      const excerpt = String(found[0].body || "").slice(0, 80);
      if (action === "like") {
        const rows = await sql`
          INSERT INTO post_likes (post_id, user_id)
          VALUES (${postId}, ${me.id})
          ON CONFLICT (post_id, user_id) DO NOTHING
          RETURNING post_id`;
        let liked = rows.length > 0;
        if (!liked) {
          await sql`
            DELETE FROM post_likes
            WHERE post_id = ${postId} AND user_id = ${me.id}`;
        } else if (authorId !== me.id) {
          await notify(sql, authorId, "post_like", "♥ New like on your post",
            (me.name || "A CodeMen user") + " liked: \"" + excerpt + "\"",
            null, null);
        }
        const cnt = await sql`
          SELECT COUNT(*)::int AS n FROM post_likes WHERE post_id = ${postId}`;
        return res.status(200).json({ liked, likes: Number(cnt[0].n || 0) });
      }
      const body = String(b.body || "").trim();
      if (!body) return fail(res, 400, "Write a comment first.");
      if (body.length > 1000)
        return fail(res, 400, "Comment is too long (max 1000 characters).");
      const rows = await sql`
        INSERT INTO post_comments (post_id, user_id, body)
        VALUES (${postId}, ${me.id}, ${body})
        RETURNING id, post_id, user_id, body, created_at`;
      if (authorId !== me.id) {
        await notify(sql, authorId, "post_comment", "💬 New comment on your post",
          (me.name || "A CodeMen user") + ": \"" + body.slice(0, 80) + "\"",
          null, null);
      }
      const cnt = await sql`
        SELECT COUNT(*)::int AS n FROM post_comments WHERE post_id = ${postId}`;
      return res.status(200).json({
        comment: {
          id: Number(rows[0].id), post_id: postId, user_id: me.id,
          name: me.name || "CodeMen user", username: me.username || null,
          picture: me.picture || null,
          is_verified_seller: !!me.is_verified_seller,
          body: rows[0].body, created_at: rows[0].created_at
        },
        comments: Number(cnt[0].n || 0)
      });
    }

    if (action !== "create")
      return fail(res, 400, "Unknown action.");
    const body = String(b.body || "").trim();
    if (body.length > 1000)
      return fail(res, 400, "Post is too long (max 1000 characters).");
    let listingId = null;
    if (b.listing_id != null && b.listing_id !== "") {
      listingId = Number(b.listing_id);
      if (!Number.isInteger(listingId) || listingId <= 0)
        return fail(res, 400, "A valid listing id is required.");
      const found = await sql`
        SELECT user_id FROM listings
        WHERE id = ${listingId} AND deleted_at IS NULL AND status = 'live'`;
      if (!found.length) return fail(res, 404, "That listing no longer exists.");
      const owner = found[0].user_id == null ? null : Number(found[0].user_id);
      if (owner !== me.id && !isAdmin(me))
        return fail(res, 403, "You can only attach your own product to a post.");
    }
    const img = validatePostImage(b.image);
    if (img.error) return fail(res, 400, img.error);
    const poll = validatePollOptions(b.poll_options);
    if (poll.error) return fail(res, 400, poll.error);
    const locked = !!b.locked;
    let priceUsd = null;
    if (locked) {
      priceUsd = Number(b.price_usd);
      if (!Number.isFinite(priceUsd) || priceUsd <= 0 || priceUsd > 10000)
        return fail(res, 400, "Set an unlock price above $0 (max $10,000).");
      priceUsd = Math.round(priceUsd * 100) / 100;
      /* The teaser shows the first ~80 chars to everyone, so a
         locked post must carry more than the teaser. */
      if (body.length <= LOCKED_TEASER_CHARS)
        return fail(res, 400,
          "Locked posts need more than " + LOCKED_TEASER_CHARS +
          " characters — the first " + LOCKED_TEASER_CHARS +
          " are the public teaser.");
    }
    let groupId = null;
    if (b.group_id != null && b.group_id !== "") {
      groupId = Number(b.group_id);
      if (!Number.isInteger(groupId) || groupId <= 0)
        return fail(res, 400, "A valid group id is required.");
      const g = await sql`SELECT id FROM groups WHERE id = ${groupId}`;
      if (!g.length) return fail(res, 404, "That group no longer exists.");
      const member = await sql`
        SELECT group_id FROM group_members
        WHERE group_id = ${groupId} AND user_id = ${me.id}`;
      if (!member.length)
        return fail(res, 403, "Join that group before posting in it.");
    }
    if (!body && !listingId && !img.image && !poll.options)
      return fail(res, 400, "Write something, add a photo, a poll, or attach your product.");
    const rows = await sql`
      INSERT INTO posts (user_id, body, listing_id, image, poll_options,
                         locked, price_usd, group_id)
      VALUES (${me.id}, ${body}, ${listingId}, ${img.image},
              ${poll.options ? JSON.stringify(poll.options) : null}::jsonb,
              ${locked}, ${priceUsd}, ${groupId})
      RETURNING id`;
    const fresh = await postRows(sql, me.id, "all", Number(rows[0].id), null);
    return res.status(201).json({ post: publicPost(fresh[0], me) });
  } catch (err) {
    console.error("/api/posts failed:", err);
    return fail(res, 503, "Could not load the community. Please try again.");
  }
}

/* ---------- Phase 3 stage C: groups + stories (merged here) ----------
   /api/groups  (rewrite ?groups=1)
     GET                       -> groups, member/post counts, is_member
     GET  ?id=                 -> one group
     POST {name,description?,emoji?,color?} -> create (creator joins)
     POST {action:"join"|"leave", group_id}
     DELETE ?id=               -> creator/admin (posts keep, ungrouped)
   /api/stories (rewrite ?stories=1)
     GET                       -> active (<24h) stories, newest author first
     POST {text?, image?}      -> create (text ≤120 and/or photo)
     POST {action:"view", story_id} -> mark viewed (signed-in, not own)
     DELETE ?id=               -> delete own story (admin: any)     */
const GROUP_EMOJIS = ["🌍", "💻", "📱", "🤖", "🎨", "🚀", "💰", "🧩", "🔌", "🛒"];
const GROUP_COLORS = ["#b6f34a", "#4ac8f3", "#f34a8c", "#f3b64a",
  "#9a6bff", "#4af3b6", "#f36a4a", "#e8e8e8"];
function publicGroup(r, meId) {
  return {
    id: Number(r.id), name: r.name, description: r.description || "",
    emoji: r.emoji || "🌍", color: r.color || "#b6f34a",
    creator_id: Number(r.creator_id),
    creator_name: r.creator_name || null,
    members: Number(r.members || 0), posts: Number(r.posts || 0),
    is_member: !!r.is_member,
    is_creator: meId != null && Number(r.creator_id) === meId,
    created_at: r.created_at || null
  };
}
async function groupRows(sql, meId, onlyId) {
  return sql`
    SELECT g.id, g.name, g.description, g.emoji, g.color,
      g.creator_id, g.created_at, u.name AS creator_name,
      (SELECT COUNT(*)::int FROM group_members WHERE group_id = g.id) AS members,
      (SELECT COUNT(*)::int FROM posts WHERE group_id = g.id) AS posts,
      (${meId}::int IS NOT NULL AND EXISTS (
        SELECT 1 FROM group_members
        WHERE group_id = g.id AND user_id = ${meId})) AS is_member
    FROM groups g JOIN users u ON u.id = g.creator_id
    WHERE (${onlyId}::int IS NULL OR g.id = ${onlyId})
    ORDER BY members DESC, g.created_at DESC
    LIMIT 100`;
}
async function handleGroups(req, res, sql) {
  if (!sql) {
    if (req.method === "GET")
      return res.status(200).json({ groups: [], source: "seed" });
    return fail(res, 503, "Groups open soon — the CodeMen database is being connected.");
  }
  try {
    await ensureSchema(sql);
    const me = await getSessionUser(sql, req);
    const meId = me ? me.id : null;
    if (req.method === "GET") {
      const onlyId = req.query && req.query.id != null ? Number(req.query.id) : null;
      if (onlyId != null && (!Number.isInteger(onlyId) || onlyId <= 0))
        return fail(res, 400, "A valid group id is required.");
      const rows = await groupRows(sql, meId, onlyId);
      if (onlyId != null && !rows.length)
        return fail(res, 404, "That group no longer exists.");
      cachePublicGet(req, res);
      return res.status(200).json({
        groups: rows.map((r) => publicGroup(r, meId)), source: "database"
      });
    }
    if (!me) return fail(res, 401, "Continue with Google to use groups.");
    if (req.method === "DELETE") {
      const id = Number(req.query && req.query.id);
      if (!Number.isInteger(id) || id <= 0)
        return fail(res, 400, "A valid group id is required.");
      const found = await sql`SELECT creator_id FROM groups WHERE id = ${id}`;
      if (!found.length) return fail(res, 404, "That group no longer exists.");
      if (Number(found[0].creator_id) !== me.id && !isAdmin(me))
        return fail(res, 403, "Only the group creator can delete this group.");
      await sql`DELETE FROM groups WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST, DELETE");
      return fail(res, 405, "Method not allowed.");
    }
    const b = req.body || {};
    const action = String(b.action || "create");
    if (action === "join" || action === "leave") {
      const groupId = Number(b.group_id);
      if (!Number.isInteger(groupId) || groupId <= 0)
        return fail(res, 400, "A valid group id is required.");
      const found = await sql`SELECT id FROM groups WHERE id = ${groupId}`;
      if (!found.length) return fail(res, 404, "That group no longer exists.");
      if (action === "join") {
        await sql`
          INSERT INTO group_members (group_id, user_id)
          VALUES (${groupId}, ${me.id})
          ON CONFLICT (group_id, user_id) DO NOTHING`;
      } else {
        await sql`
          DELETE FROM group_members
          WHERE group_id = ${groupId} AND user_id = ${me.id}`;
      }
      const rows = await groupRows(sql, me.id, groupId);
      return res.status(200).json({ group: publicGroup(rows[0], me.id) });
    }
    if (action !== "create") return fail(res, 400, "Unknown action.");
    const name = String(b.name || "").trim().replace(/\s+/g, " ");
    if (name.length < 3 || name.length > 40)
      return fail(res, 400, "Group name must be 3–40 characters.");
    const description = String(b.description || "").trim();
    if (description.length > 200)
      return fail(res, 400, "Group description is too long (max 200 characters).");
    const emoji = GROUP_EMOJIS.includes(b.emoji) ? b.emoji : "🌍";
    const color = GROUP_COLORS.includes(b.color) ? b.color : "#b6f34a";
    const dupe = await sql`
      SELECT id FROM groups WHERE lower(name) = ${name.toLowerCase()}`;
    if (dupe.length)
      return fail(res, 409, "A group with that name already exists — join it instead.");
    const rows = await sql`
      INSERT INTO groups (name, description, emoji, color, creator_id)
      VALUES (${name}, ${description}, ${emoji}, ${color}, ${me.id})
      RETURNING id`;
    const groupId = Number(rows[0].id);
    await sql`
      INSERT INTO group_members (group_id, user_id)
      VALUES (${groupId}, ${me.id})
      ON CONFLICT (group_id, user_id) DO NOTHING`;
    const fresh = await groupRows(sql, me.id, groupId);
    return res.status(201).json({ group: publicGroup(fresh[0], me.id) });
  } catch (err) {
    console.error("/api/groups failed:", err);
    return fail(res, 503, "Could not load groups. Please try again.");
  }
}

function publicStory(r) {
  return {
    id: Number(r.id), user_id: Number(r.user_id),
    author_name: r.author_name || "CodeMen user",
    author_username: r.author_username || null,
    author_picture: r.author_picture || null,
    author_verified: !!r.author_verified,
    text: r.text || "", image: r.image || null,
    views: Number(r.views || 0), viewed_by_me: !!r.viewed_by_me,
    created_at: r.created_at || null, expires_at: r.expires_at || null
  };
}
async function storyRows(sql, meId, onlyId) {
  return sql`
    SELECT s.id, s.user_id, s.text, s.image, s.created_at, s.expires_at,
      u.name AS author_name, u.username AS author_username,
      u.picture AS author_picture,
      u.is_verified_seller AS author_verified,
      (SELECT COUNT(*)::int FROM story_views WHERE story_id = s.id) AS views,
      (${meId}::int IS NOT NULL AND EXISTS (
        SELECT 1 FROM story_views
        WHERE story_id = s.id AND user_id = ${meId})) AS viewed_by_me
    FROM stories s JOIN users u ON u.id = s.user_id
    WHERE s.expires_at > now()
      AND (${onlyId}::int IS NULL OR s.id = ${onlyId})
    ORDER BY s.created_at DESC, s.id DESC
    LIMIT 200`;
}
async function handleStories(req, res, sql) {
  if (!sql) {
    if (req.method === "GET")
      return res.status(200).json({ stories: [], source: "seed" });
    return fail(res, 503, "Stories open soon — the CodeMen database is being connected.");
  }
  try {
    await ensureSchema(sql);
    const me = await getSessionUser(sql, req);
    if (req.method === "GET") {
      const rows = await storyRows(sql, me ? me.id : null, null);
      cachePublicGet(req, res);
      return res.status(200).json({
        stories: rows.map(publicStory), source: "database"
      });
    }
    if (!me) return fail(res, 401, "Continue with Google to use stories.");
    if (req.method === "DELETE") {
      const id = Number(req.query && req.query.id);
      if (!Number.isInteger(id) || id <= 0)
        return fail(res, 400, "A valid story id is required.");
      const found = await sql`SELECT user_id FROM stories WHERE id = ${id}`;
      if (!found.length) return fail(res, 404, "That story no longer exists.");
      if (Number(found[0].user_id) !== me.id && !isAdmin(me))
        return fail(res, 403, "You can only delete your own stories.");
      await sql`DELETE FROM stories WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST, DELETE");
      return fail(res, 405, "Method not allowed.");
    }
    const b = req.body || {};
    const action = String(b.action || "create");
    if (action === "view") {
      const storyId = Number(b.story_id);
      if (!Number.isInteger(storyId) || storyId <= 0)
        return fail(res, 400, "A valid story id is required.");
      const found = await sql`
        SELECT user_id FROM stories
        WHERE id = ${storyId} AND expires_at > now()`;
      if (!found.length) return fail(res, 404, "That story has expired.");
      if (Number(found[0].user_id) !== me.id) {
        await sql`
          INSERT INTO story_views (story_id, user_id)
          VALUES (${storyId}, ${me.id})
          ON CONFLICT (story_id, user_id) DO NOTHING`;
      }
      const cnt = await sql`
        SELECT COUNT(*)::int AS n FROM story_views WHERE story_id = ${storyId}`;
      return res.status(200).json({ ok: true, views: Number(cnt[0].n || 0) });
    }
    if (action !== "create") return fail(res, 400, "Unknown action.");
    const text = String(b.text || "").trim();
    if (text.length > 120)
      return fail(res, 400, "Story text is too long (max 120 characters).");
    const img = validatePostImage(b.image);
    if (img.error) return fail(res, 400, img.error);
    if (!text && !img.image)
      return fail(res, 400, "Write something or add a photo to your story.");
    const rows = await sql`
      INSERT INTO stories (user_id, text, image, expires_at)
      VALUES (${me.id}, ${text}, ${img.image}, now() + interval '24 hours')
      RETURNING id`;
    const fresh = await storyRows(sql, me.id, Number(rows[0].id));
    return res.status(201).json({ story: publicStory(fresh[0]) });
  } catch (err) {
    console.error("/api/stories failed:", err);
    return fail(res, 503, "Could not load stories. Please try again.");
  }
}

function publicMessage(r, meId) {
  return {
    id: Number(r.id),
    sender_id: Number(r.sender_id),
    receiver_id: Number(r.receiver_id),
    mine: Number(r.sender_id) === meId,
    listing_id: r.listing_id == null ? null : Number(r.listing_id),
    body: r.body,
    read_at: r.read_at || null,
    created_at: r.created_at || null
  };
}

async function handleMessages(req, res, sql) {
  if (!sql) return fail(res, 503, "Messages open soon — the CodeMen database is being connected.");
  try {
    await ensureSchema(sql);
    const me = await getSessionUser(sql, req);
    if (!me) return fail(res, 401, "Continue with Google to use messages.");

    if (req.method === "GET" && req.query && req.query.unread) {
      const rows = await sql`
        SELECT COUNT(*)::int AS n FROM messages
        WHERE receiver_id = ${me.id} AND read_at IS NULL`;
      return res.status(200).json({ unread: Number(rows[0].n || 0) });
    }

    if (req.method === "GET" && req.query && req.query.with != null) {
      const otherId = await resolveSellerId(sql, req.query.with);
      if (!otherId) return fail(res, 404, "That user no longer exists.");
      if (otherId === me.id) return fail(res, 400, "You cannot message yourself.");
      const urows = await sql`
        SELECT id, name, username, picture, is_verified_seller FROM users
        WHERE id = ${otherId} LIMIT 1`;
      const other = urows[0];
      /* Opening the thread reads everything they sent me. */
      await sql`
        UPDATE messages SET read_at = now()
        WHERE receiver_id = ${me.id} AND sender_id = ${otherId}
          AND read_at IS NULL`;
      const rows = await sql`
        SELECT id, sender_id, receiver_id, listing_id, body, read_at, created_at
        FROM messages
        WHERE (sender_id = ${me.id} AND receiver_id = ${otherId})
           OR (sender_id = ${otherId} AND receiver_id = ${me.id})
        ORDER BY created_at ASC, id ASC
        LIMIT 200`;
      let listing = null;
      const lid = req.query.listing != null ? Number(req.query.listing) : null;
      const ctxId = Number.isInteger(lid) && lid > 0 ? lid
        : (rows.length && rows[rows.length - 1].listing_id != null
            ? Number(rows[rows.length - 1].listing_id) : null);
      if (ctxId) {
        const lrows = await sql`
          SELECT id, title, price_usd,
                 COALESCE(cover_thumb, images->>0) AS cover_image,
                 seller_name, user_id
          FROM listings WHERE id = ${ctxId} AND deleted_at IS NULL AND status = 'live'`;
        if (lrows.length) listing = {
          id: Number(lrows[0].id), title: lrows[0].title,
          price_usd: Number(lrows[0].price_usd),
          cover_image: lrows[0].cover_image || null,
          seller_name: lrows[0].seller_name,
          user_id: lrows[0].user_id == null ? null : Number(lrows[0].user_id)
        };
      }
      return res.status(200).json({
        other: {
          id: otherId, name: other.name || "CodeMen user",
          username: other.username || null, picture: other.picture || null,
          is_verified_seller: !!other.is_verified_seller
        },
        listing,
        messages: rows.map((r) => publicMessage(r, me.id))
      });
    }

    if (req.method === "GET") {
      /* One row per conversation partner: latest message + unread. */
      const rows = await sql`
        SELECT other_id, u.name, u.username, u.picture, u.is_verified_seller,
               last_body, last_at, last_mine, unread
        FROM (
          SELECT DISTINCT ON (other_id)
            other_id, body AS last_body, created_at AS last_at,
            (sender_id = ${me.id}) AS last_mine
          FROM (
            SELECT CASE WHEN sender_id = ${me.id}
                        THEN receiver_id ELSE sender_id END AS other_id,
                   sender_id, body, created_at
            FROM messages
            WHERE sender_id = ${me.id} OR receiver_id = ${me.id}
          ) m
          ORDER BY other_id, created_at DESC
        ) latest
        JOIN users u ON u.id = latest.other_id
        LEFT JOIN (
          SELECT sender_id, COUNT(*)::int AS unread FROM messages
          WHERE receiver_id = ${me.id} AND read_at IS NULL
          GROUP BY sender_id
        ) un ON un.sender_id = latest.other_id
        ORDER BY last_at DESC
        LIMIT 100`;
      const conversations = rows.map((r) => ({
        other_id: Number(r.other_id),
        name: r.name || "CodeMen user", username: r.username || null,
        picture: r.picture || null,
        is_verified_seller: !!r.is_verified_seller,
        last_body: r.last_body, last_at: r.last_at,
        last_mine: !!r.last_mine,
        unread: Number(r.unread || 0)
      }));
      return res.status(200).json({
        conversations,
        unread: conversations.reduce((n, c) => n + c.unread, 0)
      });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return fail(res, 405, "Method not allowed.");
    }
    const b = req.body || {};
    const body = String(b.body || "").trim();
    if (!body) return fail(res, 400, "Write a message first.");
    if (body.length > 1000)
      return fail(res, 400, "Message is too long (max 1000 characters).");
    const toId = await resolveSellerId(sql, b.to);
    if (!toId) return fail(res, 404, "That user no longer exists.");
    if (toId === me.id) return fail(res, 400, "You cannot message yourself.");
    let listingId = null;
    if (b.listing_id != null && b.listing_id !== "") {
      listingId = Number(b.listing_id);
      if (!Number.isInteger(listingId) || listingId <= 0)
        return fail(res, 400, "A valid listing id is required.");
      const found = await sql`
        SELECT id FROM listings
        WHERE id = ${listingId} AND deleted_at IS NULL AND status = 'live'`;
      if (!found.length) return fail(res, 404, "That listing no longer exists.");
    }
    const rows = await sql`
      INSERT INTO messages (sender_id, receiver_id, listing_id, body)
      VALUES (${me.id}, ${toId}, ${listingId}, ${body})
      RETURNING id, sender_id, receiver_id, listing_id, body, read_at, created_at`;
    await notify(sql, toId, "message",
      "💬 Message from " + (me.name || "a CodeMen user"),
      body.slice(0, 120), listingId, null);
    return res.status(201).json({ message: publicMessage(rows[0], me.id) });
  } catch (err) {
    console.error("/api/messages failed:", err);
    return fail(res, 503, "Could not load messages. Please try again.");
  }
}

async function handleTopSellers(req, res, sql) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return fail(res, 405, "Method not allowed.");
  }
  if (!sql) return res.status(200).json({ sellers: [], source: "seed" });
  try {
    await ensureSchema(sql);
    const me = await getSessionUser(sql, req);
    const rows = await sql`
      SELECT u.id, u.name, u.username, u.picture, u.cover, u.is_verified_seller,
        (SELECT COUNT(*)::int FROM follows f WHERE f.seller_id = u.id) AS followers,
        COALESCE(SUM(l.sales), 0)::int AS sales,
        COUNT(l.id)::int AS listings,
        (${me ? me.id : null}::int IS NOT NULL AND EXISTS (
          SELECT 1 FROM follows
          WHERE follower_id = ${me ? me.id : null} AND seller_id = u.id)) AS is_following
      FROM users u
      LEFT JOIN listings l ON l.user_id = u.id AND l.deleted_at IS NULL AND l.status = 'live'
      GROUP BY u.id, u.name, u.username, u.picture, u.cover, u.is_verified_seller
      HAVING COUNT(l.id) > 0
          OR (SELECT COUNT(*) FROM follows f WHERE f.seller_id = u.id) > 0
      ORDER BY followers DESC, sales DESC, listings DESC, u.id ASC
      LIMIT 10`;
    cachePublicGet(req, res);
    return res.status(200).json({
      sellers: rows.map((r) => ({
        id: Number(r.id), name: r.name || "CodeMen seller",
        username: r.username || null,
        picture: r.picture || null, cover: r.cover || null,
        is_verified_seller: !!r.is_verified_seller,
        followers: Number(r.followers || 0),
        sales: Number(r.sales || 0),
        listings: Number(r.listings || 0),
        is_following: !!r.is_following,
        is_self: !!(me && Number(r.id) === me.id)
      })),
      source: "database"
    });
  } catch (err) {
    console.error("/api/topsellers failed:", err);
    return fail(res, 503, "Could not load top sellers. Please try again.");
  }
}


/* ---------- phase 3 stage A: people search, reports, status, mine ----------
   /api/people (rewrite ?people=1&q=term)  sellers by name/@username
   /api/report (rewrite ?report=1) POST {listing_id, reason<=300}
   /api/listing-status (rewrite ?status=1) POST {id, status}
   GET /api/listings?mine=1  own listings incl. draft/archived
   All merged into this function — Hobby function budget (10). */
async function handlePeople(req, res, sql) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return fail(res, 405, "Method not allowed.");
  }
  const rawQ = req.query && req.query.q != null ? req.query.q
    : (req.query && req.query.people !== "1" ? req.query.people : "");
  const q = String(rawQ || "").trim().replace(/^@/, "").toLowerCase().slice(0, 60);
  if (!q) return res.status(200).json({ people: [] });
  if (!sql) return res.status(200).json({ people: [], source: "seed" });
  try {
    await ensureSchema(sql);
    const me = await getSessionUser(sql, req);
    const like = "%" + q + "%";
    const rows = await sql`
      SELECT u.id, u.name, u.username, u.picture, u.cover,
        u.is_verified_seller, u.bio,
        (SELECT COUNT(*)::int FROM follows f WHERE f.seller_id = u.id) AS followers,
        (SELECT COUNT(*)::int FROM listings l
          WHERE l.user_id = u.id AND l.deleted_at IS NULL
            AND l.status = 'live') AS listings,
        (SELECT COALESCE(SUM(l.sales), 0)::int FROM listings l
          WHERE l.user_id = u.id AND l.deleted_at IS NULL
            AND l.status = 'live') AS sales,
        (${me ? me.id : null}::int IS NOT NULL AND EXISTS (
          SELECT 1 FROM follows
          WHERE follower_id = ${me ? me.id : null} AND seller_id = u.id)) AS is_following
      FROM users u
      WHERE u.name ILIKE ${like} OR u.username ILIKE ${like}
      ORDER BY (u.username = ${q}) DESC, followers DESC, listings DESC, u.id ASC
      LIMIT 20`;
    cachePublicGet(req, res);
    return res.status(200).json({
      people: rows.map((r) => ({
        id: Number(r.id), name: r.name || "CodeMen seller",
        username: r.username || null, picture: r.picture || null,
        cover: r.cover || null, bio: r.bio || null,
        is_verified_seller: !!r.is_verified_seller,
        followers: Number(r.followers || 0),
        listings: Number(r.listings || 0), sales: Number(r.sales || 0),
        is_following: !!r.is_following,
        is_self: !!(me && Number(r.id) === me.id)
      })),
      source: "database"
    });
  } catch (err) {
    console.error("/api/people failed:", err);
    return fail(res, 503, "Could not search people. Please try again.");
  }
}

async function handleReport(req, res, sql) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(res, 405, "Method not allowed.");
  }
  if (!sql) return fail(res, 503, "Reports open soon — the CodeMen database is being connected.");
  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google to report a listing.");
    const b = req.body || {};
    const listingId = Number(b.listing_id);
    if (!Number.isInteger(listingId) || listingId <= 0)
      return fail(res, 400, "A valid listing id is required.");
    const reason = String(b.reason || "").trim();
    if (!reason) return fail(res, 400, "Tell us briefly why you are reporting this listing.");
    if (reason.length > 300)
      return fail(res, 400, "Report reason must be 300 characters or less.");
    const found = await sql`
      SELECT id, user_id, title FROM listings
      WHERE id = ${listingId} AND deleted_at IS NULL AND status = 'live'`;
    if (!found.length) return fail(res, 404, "That listing no longer exists.");
    if (found[0].user_id != null && Number(found[0].user_id) === user.id)
      return fail(res, 403, "You cannot report your own listing.");
    const rows = await sql`
      INSERT INTO reports (listing_id, reporter_id, reason)
      VALUES (${listingId}, ${user.id}, ${reason})
      RETURNING id, listing_id, reporter_id, reason, created_at`;
    await notifyAdmin(sql, "listing_report", "🚩 Listing reported",
      "\"" + found[0].title + "\" — " + reason.slice(0, 120), listingId, null);
    return res.status(201).json({
      ok: true,
      report: { id: Number(rows[0].id), listing_id: listingId,
        reason: rows[0].reason, created_at: rows[0].created_at }
    });
  } catch (err) {
    console.error("/api/report failed:", err);
    return fail(res, 503, "Could not send the report. Please try again.");
  }
}

/* Publish / archive / unarchive own listing without a full edit. */
async function handleListingStatus(req, res, sql) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(res, 405, "Method not allowed.");
  }
  if (!sql) return fail(res, 503, "Publishing opens soon — the CodeMen database is being connected.");
  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google to manage your listings.");
    const b = req.body || {};
    const id = Number(b.id != null ? b.id : b.listing_id);
    if (!Number.isInteger(id) || id <= 0)
      return fail(res, 400, "A valid listing id is required.");
    const status = String(b.status || "");
    if (!["draft", "live", "archived"].includes(status))
      return fail(res, 400, "Status must be draft, live or archived.");
    const found = await sql`
      SELECT id, user_id, title, price_usd, status FROM listings
      WHERE id = ${id} AND deleted_at IS NULL`;
    if (!found.length) return fail(res, 404, "That listing no longer exists.");
    const existing = found[0];
    const isOwner = existing.user_id != null &&
      Number(existing.user_id) === user.id;
    if (!isOwner && !isAdmin(user))
      return fail(res, 403, "You can only manage your own listings.");
    const wasLive = (existing.status || "live") === "live";
    const rows = await sql`
      UPDATE listings SET status = ${status}
      WHERE id = ${id} AND deleted_at IS NULL
      RETURNING *`;
    if (!rows.length) return fail(res, 404, "That listing no longer exists.");
    /* Going live (draft/archived -> live) notifies followers, like a
       fresh publish; archiving/drafting stays quiet. */
    if (status === "live" && !wasLive && existing.user_id != null) {
      try {
        const followers = await sql`
          SELECT follower_id FROM follows WHERE seller_id = ${existing.user_id}
          LIMIT 500`;
        await Promise.all(followers.map((f) =>
          notify(sql, Number(f.follower_id), "new_listing",
            "🆕 New product from " + (user.name || "a seller you follow"),
            "\"" + existing.title + "\" — $" + Number(existing.price_usd) +
              " on CodeMen.", id, null)));
      } catch (err) {
        console.error("follower notify failed:", err && err.message);
      }
    }
    rows[0].seller_username = user.username || null;
    rows[0].seller_verified = existing.user_id == null
      ? true : !!user.is_verified_seller || isAdmin(user);
    return res.status(200).json({ ok: true, listing: publicListing(rows[0]) });
  } catch (err) {
    console.error("/api/listing-status failed:", err);
    return fail(res, 503, "Could not update the listing. Please try again.");
  }
}

/* Own listings in every status (my-listings section); admin also gets
   the KEDRE TECH starter listings. Public list stays live-only. */
async function handleMine(req, res, sql) {
  if (!sql) return fail(res, 503, "Listings open soon — the CodeMen database is being connected.");
  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google to see your listings.");
    const admin = isAdmin(user);
    const rows = await sql`
      SELECT l.id, l.user_id, l.title, l.category, l.price_usd, l.seller_name,
        l.seller_contact, l.description, l.stripe_link, l.payment_method,
        l.payment_account, l.payment_name, l.zip_name, l.zip_size,
        l.pinned, l.rating, l.sales, l.views, l.created_at,
        l.tags, l.compare_at_usd, l.commission_pct, l.status, u.username AS seller_username,
        COALESCE(l.cover_thumb, l.images->>0) AS cover_image,
        jsonb_array_length(l.images) AS image_count,
        rv.avg_rating, rv.review_count,
        (l.user_id IS NULL OR COALESCE(u.is_verified_seller, false)) AS seller_verified
      FROM listings l
      LEFT JOIN users u ON u.id = l.user_id
      LEFT JOIN (SELECT listing_id, AVG(rating)::float AS avg_rating,
                   COUNT(*)::int AS review_count
                 FROM reviews GROUP BY listing_id) rv ON rv.listing_id = l.id
      WHERE l.deleted_at IS NULL
        AND (l.user_id = ${user.id} OR (${admin} AND l.user_id IS NULL))
      ORDER BY l.pinned DESC, l.created_at DESC, l.id DESC
      LIMIT 100`;
    return res.status(200).json({
      listings: rows.map(publicListing), source: "database"
    });
  } catch (err) {
    console.error("GET /api/listings?mine failed:", err);
    return fail(res, 503, "Could not load your listings. Please try again.");
  }
}

/* ---------- phase 3 stage B: boost, activity ----------
   /api/boost    (rewrite ?boost=1) POST {listing_id} request a paid
                 pin (own live listing; one pending per listing),
                 GET own boost requests. Admin approves in /api/admin
                 (= pin + notify seller) after confirming price in chat.
   /api/activity (rewrite ?activity=1) GET privacy-safe ticker:
                 first names only, listing titles, no amounts/emails.
   All merged into this function — Hobby function budget (10). */
function publicBoost(r) {
  return {
    id: Number(r.id), listing_id: Number(r.listing_id),
    listing_title: r.listing_title || null,
    status: r.status, created_at: r.created_at || null
  };
}
async function handleBoost(req, res, sql) {
  if (!sql) return fail(res, 503, "Boost opens soon — the CodeMen database is being connected.");
  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google to boost your listing.");
    if (req.method === "GET") {
      const rows = await sql`
        SELECT b.id, b.listing_id, b.status, b.created_at,
               l.title AS listing_title
        FROM boost_requests b
        LEFT JOIN listings l ON l.id = b.listing_id
        WHERE b.user_id = ${user.id}
        ORDER BY b.created_at DESC, b.id DESC LIMIT 50`;
      return res.status(200).json({ boost_requests: rows.map(publicBoost) });
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return fail(res, 405, "Method not allowed.");
    }
    const listingId = Number(req.body && req.body.listing_id);
    if (!Number.isInteger(listingId) || listingId <= 0)
      return fail(res, 400, "A valid listing id is required.");
    const found = await sql`
      SELECT id, user_id, title, status, pinned FROM listings
      WHERE id = ${listingId} AND deleted_at IS NULL`;
    if (!found.length) return fail(res, 404, "That listing no longer exists.");
    const listing = found[0];
    const isOwner = listing.user_id != null &&
      Number(listing.user_id) === user.id;
    if (!isOwner && !isAdmin(user))
      return fail(res, 403, "You can only boost your own listings.");
    if ((listing.status || "live") !== "live")
      return fail(res, 400, "Only live listings can be boosted — publish it first.");
    if (listing.pinned)
      return fail(res, 409, "This listing is already pinned on top 📌");
    const pending = await sql`
      SELECT id FROM boost_requests
      WHERE listing_id = ${listingId} AND status = 'pending' LIMIT 1`;
    if (pending.length)
      return fail(res, 409, "A boost request for this listing is already pending — admin will confirm the price in chat.");
    let rows;
    try {
      rows = await sql`
        INSERT INTO boost_requests (listing_id, user_id, status)
        VALUES (${listingId}, ${user.id}, 'pending')
        RETURNING id, listing_id, status, created_at`;
    } catch (err) {
      if (/unique|duplicate/i.test(String(err && err.message)))
        return fail(res, 409, "A boost request for this listing is already pending — admin will confirm the price in chat.");
      throw err;
    }
    if (!isAdmin(user))
      await notifyAdmin(sql, "boost_request", "🚀 Boost request",
        (user.name || "A seller") + " wants to boost \"" + listing.title +
          "\". Confirm the price in chat; approving pins it to the top.",
        listingId, null);
    return res.status(201).json({
      ok: true,
      boost_request: Object.assign(publicBoost(rows[0]),
        { listing_title: listing.title }),
      note: "Admin will confirm price in chat — pinned to top when paid"
    });
  } catch (err) {
    console.error("/api/boost failed:", err);
    return fail(res, 503, "Could not send the boost request. Please try again.");
  }
}

/* Home activity ticker: recent approved sales, new live listings,
   new followers and community posts. Privacy-safe by construction:
   the payload carries FIRST names only and public listing titles —
   never emails, phones, amounts (follows/posts) or message text. */
const firstNameOf = (name) =>
  String(name || "").trim().split(/\s+/)[0] || "Someone";
async function handleActivity(req, res, sql) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return fail(res, 405, "Method not allowed.");
  }
  if (!sql) return res.status(200).json({ activity: [], source: "seed" });
  try {
    await ensureSchema(sql);
    const rows = await sql`
      SELECT * FROM (
        SELECT 'sale' AS type, COALESCE(bu.name, o.buyer_name) AS actor,
               l.title AS title, NULL::text AS target,
               o.listing_id AS listing_id, o.created_at AS created_at
        FROM orders o
        JOIN listings l ON l.id = o.listing_id
        LEFT JOIN users bu ON bu.id = o.buyer_user_id
        WHERE o.status = 'approved' AND l.deleted_at IS NULL
        UNION ALL
        SELECT 'listing', COALESCE(u.name, l.seller_name), l.title,
               NULL::text, l.id, l.created_at
        FROM listings l LEFT JOIN users u ON u.id = l.user_id
        WHERE l.deleted_at IS NULL AND l.status = 'live'
        UNION ALL
        SELECT 'follow', fu.name, NULL::text, su.name,
               NULL::int, f.created_at
        FROM follows f
        JOIN users fu ON fu.id = f.follower_id
        JOIN users su ON su.id = f.seller_id
        UNION ALL
        SELECT 'post', u.name, NULL::text, NULL::text,
               p.listing_id, p.created_at
        FROM posts p JOIN users u ON u.id = p.user_id
      ) a
      ORDER BY created_at DESC
      LIMIT 20`;
    cachePublicGet(req, res);
    return res.status(200).json({
      activity: rows.map((r) => ({
        type: r.type,
        name: firstNameOf(r.actor),
        title: r.title || null,
        target: r.target ? firstNameOf(r.target) : null,
        listing_id: r.listing_id == null ? null : Number(r.listing_id),
        created_at: r.created_at || null
      })),
      source: "database"
    });
  } catch (err) {
    console.error("/api/activity failed:", err);
    return fail(res, 503, "Could not load activity. Please try again.");
  }
}


module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store"); /* public GET success overrides */
  const sql = getSql();
  if (req.query && req.query.reviews) return handleReviews(req, res, sql);
  if (req.query && req.query.seller) return handleSeller(req, res, sql);
  if (req.query && req.query.follow) return handleFollow(req, res, sql);
  if (req.query && req.query.favorites) return handleFavorites(req, res, sql);
  if (req.query && req.query.view) return handleView(req, res, sql);
  if (req.query && req.query.posts) return handlePosts(req, res, sql);
  if (req.query && req.query.messages) return handleMessages(req, res, sql);
  if (req.query && req.query.topsellers) return handleTopSellers(req, res, sql);
  if (req.query && req.query.groups) return handleGroups(req, res, sql);
  if (req.query && req.query.stories) return handleStories(req, res, sql);
  if (req.query && req.query.people !== undefined) return handlePeople(req, res, sql);
  if (req.query && req.query.report) return handleReport(req, res, sql);
  if (req.query && req.query.status) return handleListingStatus(req, res, sql);
  if (req.query && req.query.boost) return handleBoost(req, res, sql);
  if (req.query && req.query.activity) return handleActivity(req, res, sql);
  if (req.method === "GET" && req.query && req.query.mine) return handleMine(req, res, sql);

  if (req.method === "GET") {
    const q = String((req.query && req.query.q) || "").trim().replace(/^@/, "").toLowerCase();
    const category = String((req.query && req.query.category) || "").trim();
    const detailId = req.query && req.query.id != null ? Number(req.query.id) : null;
    try {
      if (!sql) {
        if (detailId != null) {
          const seed = SEED.find((l) => Number(l.id) === detailId);
          if (!seed) return fail(res, 404, "That listing no longer exists.");
          cachePublicGet(req, res);
          return res.status(200).json({
            listing: Object.assign(publicListing(seed), { images: [] }),
            source: "seed"
          });
        }
        let list = SEED.map(publicListing);
        if (category && category !== "all") list = list.filter(l => l.category === category);
        if (q) list = list.filter(l =>
          (l.title + " " + l.description + " " + l.category + " " + l.seller_name +
           " " + (l.tags || []).join(" "))
            .toLowerCase().includes(q));
        cachePublicGet(req, res);
        return res.status(200).json({ listings: list, source: "seed" });
      }
      await ensureSchema(sql);
      if (detailId != null) {
        if (!Number.isInteger(detailId) || detailId <= 0)
          return fail(res, 400, "A valid listing id is required.");
        const rows = await sql`
          SELECT l.id, l.user_id, l.title, l.category, l.price_usd, l.seller_name,
            l.seller_contact, l.description, l.stripe_link, l.payment_method,
            l.payment_account, l.payment_name, l.images, l.cover_thumb,
            l.zip_name, l.zip_size, l.pinned, l.rating, l.sales, l.views, l.created_at,
            l.tags, l.compare_at_usd, l.commission_pct, l.status, u.username AS seller_username,
            rv.avg_rating, rv.review_count,
            (l.user_id IS NULL OR COALESCE(u.is_verified_seller, false)) AS seller_verified
          FROM listings l
          LEFT JOIN users u ON u.id = l.user_id
          LEFT JOIN (SELECT listing_id, AVG(rating)::float AS avg_rating,
                       COUNT(*)::int AS review_count
                     FROM reviews GROUP BY listing_id) rv ON rv.listing_id = l.id
          WHERE l.id = ${detailId} AND l.deleted_at IS NULL`;
        if (!rows.length) return fail(res, 404, "That listing no longer exists.");
        const row = rows[0];
        /* Draft/archived detail is owner/admin only (edit flow);
           everyone else gets the same 404 as a deleted listing. */
        if ((row.status || "live") !== "live") {
          const me = await getSessionUser(sql, req);
          const mine = me && row.user_id != null &&
            Number(row.user_id) === me.id;
          if (!mine && !isAdmin(me))
            return fail(res, 404, "That listing no longer exists.");
        }
        cachePublicGet(req, res);
        return res.status(200).json({
          listing: Object.assign(publicListing(row),
            { images: Array.isArray(row.images) ? row.images : [] }),
          source: "database"
        });
      }
      const like = "%" + q + "%";
      const rows = await sql`
        SELECT l.id, l.user_id, l.title, l.category, l.price_usd, l.seller_name,
          l.seller_contact, l.description, l.stripe_link, l.payment_method,
          l.payment_account, l.payment_name, l.zip_name, l.zip_size,
          l.pinned, l.rating, l.sales, l.views, l.created_at,
          l.tags, l.compare_at_usd, l.commission_pct, l.status, u.username AS seller_username,
          COALESCE(l.cover_thumb, l.images->>0) AS cover_image,
          jsonb_array_length(l.images) AS image_count,
          rv.avg_rating, rv.review_count,
          (l.user_id IS NULL OR COALESCE(u.is_verified_seller, false)) AS seller_verified
        FROM listings l
        LEFT JOIN users u ON u.id = l.user_id
        LEFT JOIN (SELECT listing_id, AVG(rating)::float AS avg_rating,
                     COUNT(*)::int AS review_count
                   FROM reviews GROUP BY listing_id) rv ON rv.listing_id = l.id
        WHERE l.deleted_at IS NULL AND l.status = 'live'
          AND (${category} = '' OR ${category} = 'all' OR l.category = ${category})
          AND (${q} = '' OR l.title ILIKE ${like} OR l.description ILIKE ${like}
               OR l.category ILIKE ${like} OR l.seller_name ILIKE ${like}
               OR l.tags ILIKE ${like} OR u.username ILIKE ${like})
        ORDER BY l.pinned DESC, l.created_at DESC, l.id DESC
        LIMIT 100`; /* pinned (paid) first, then newest 100 — grid stays fast as the marketplace grows;
                       search/category filters narrow within the database */
      cachePublicGet(req, res);
      return res.status(200).json({ listings: rows.map(publicListing), source: "database" });
    } catch (err) {
      console.error("GET /api/listings failed:", err);
      return fail(res, 503, "Could not load listings. Please try again.");
    }
  }

  if (req.method === "POST") {
    if (!sql) return fail(res, 503, "Publishing opens soon — the CodeMen database is being connected.");
    try {
      await ensureSchema(sql);
      const user = await getSessionUser(sql, req);
      if (!user) return fail(res, 401, "Continue with Google to sell on CodeMen.");
      /* Only Verified Sellers publish (admin exempt): ID + selfie
         reviewed by the KEDRE TECH admin first, so buyers' money
         goes to a known, accountable person. */
      if (!isAdmin(user) && !user.is_verified_seller)
        return res.status(403).json({
          error: "Seller verification required — upload your ID card and selfie and wait for admin approval before publishing.",
          code: "verify_required"
        });
      const v = validateListing(req.body, user);
      if (typeof v === "string") return fail(res, 400, v);
      const rows = await sql`
        INSERT INTO listings (user_id, title, category, price_usd, seller_name,
          seller_contact, description, stripe_link, payment_method,
          payment_account, payment_name, html, css, js, images, cover_thumb,
          zip_url, zip_pathname, zip_name, zip_size, tags, compare_at_usd, commission_pct, status)
        VALUES (${user.id}, ${v.title}, ${v.category}, ${v.price_usd}, ${v.seller_name},
          ${v.seller_contact}, ${v.description}, ${v.stripe_link}, ${v.payment_method},
          ${v.payment_account}, ${v.payment_name}, ${v.html}, ${v.css}, ${v.js},
          ${JSON.stringify(v.images)}::jsonb, ${v.cover_thumb},
          ${v.zip_url}, ${v.zip_pathname}, ${v.zip_name}, ${v.zip_size},
          ${v.tags}, ${v.compare_at_usd}, ${v.commission_pct}, ${v.status})
        RETURNING *`;
      if (v.code_file) {
        await sql`
          INSERT INTO listing_files (listing_id, file_name, mime, data_base64)
          VALUES (${rows[0].id}, ${v.code_file.file_name}, ${v.code_file.mime},
            ${v.code_file.data_base64})
          ON CONFLICT (listing_id) DO UPDATE
            SET file_name = EXCLUDED.file_name, mime = EXCLUDED.mime,
                data_base64 = EXCLUDED.data_base64`;
      }
      if (v.status === "live") await notify(sql, user.id, "listing_published", "🎉 Your listing is live",
        "\"" + v.title + "\" is now in the marketplace at $" + v.price_usd +
          ". Buyers pay your " + v.payment_method + " account; approve orders to unlock their download.",
        rows[0].id, null);
      /* Followers hear about every new LIVE product from shops they follow. */
      if (v.status === "live") try {
        const followers = await sql`
          SELECT follower_id FROM follows WHERE seller_id = ${user.id}
          LIMIT 500`;
        await Promise.all(followers.map((f) =>
          notify(sql, Number(f.follower_id), "new_listing",
            "🆕 New product from " + (user.name || v.seller_name),
            "\"" + v.title + "\" — $" + v.price_usd + " on CodeMen.",
            rows[0].id, null)));
      } catch (err) {
        console.error("follower notify failed:", err && err.message);
      }
      rows[0].seller_verified = true; /* publisher passed the verified gate */
      rows[0].seller_username = user.username || null;
      return res.status(201).json({ listing: publicListing(rows[0]) });
    } catch (err) {
      console.error("POST /api/listings failed:", err);
      return fail(res, 503, "Could not publish your listing. Please try again.");
    }
  }

  if (req.method === "PUT") {
    if (!sql) return fail(res, 503, "Publishing opens soon — the CodeMen database is being connected.");
    const b = req.body || {};
    const id = Number(b.id != null ? b.id : (req.query && req.query.id));
    if (!Number.isInteger(id) || id <= 0) return fail(res, 400, "A valid listing id is required.");
    try {
      await ensureSchema(sql);
      const user = await getSessionUser(sql, req);
      if (!user) return fail(res, 401, "Continue with Google to manage your listings.");
      const found = await sql`
        SELECT * FROM listings WHERE id = ${id} AND deleted_at IS NULL`;
      if (!found.length) return fail(res, 404, "That listing no longer exists.");
      const existing = found[0];
      /* Owner edits anytime; seed listings (no owner) are admin-only. */
      const isOwner = existing.user_id != null &&
        Number(existing.user_id) === user.id;
      if (!isOwner && !isAdmin(user))
        return fail(res, 403, "You can only edit your own listings.");
      const v = validateListing(b, user, existing);
      if (typeof v === "string") return fail(res, 400, v);
      /* pinned / user_id / sales / rating / created_at untouched. */
      const rows = await sql`
        UPDATE listings SET
          title = ${v.title}, category = ${v.category},
          price_usd = ${v.price_usd}, seller_name = ${v.seller_name},
          seller_contact = ${v.seller_contact}, description = ${v.description},
          stripe_link = ${v.stripe_link}, payment_method = ${v.payment_method},
          payment_account = ${v.payment_account}, payment_name = ${v.payment_name},
          html = ${v.html}, css = ${v.css}, js = ${v.js},
          images = ${JSON.stringify(v.images)}::jsonb,
          cover_thumb = ${v.cover_thumb},
          zip_url = ${v.zip_url}, zip_pathname = ${v.zip_pathname},
          zip_name = ${v.zip_name}, zip_size = ${v.zip_size},
          tags = ${v.tags}, compare_at_usd = ${v.compare_at_usd},
          commission_pct = ${v.commission_pct},
          status = ${v.status}
        WHERE id = ${id} AND deleted_at IS NULL
        RETURNING *`;
      if (!rows.length) return fail(res, 404, "That listing no longer exists.");
      if (v.code_file) {
        await sql`
          INSERT INTO listing_files (listing_id, file_name, mime, data_base64)
          VALUES (${id}, ${v.code_file.file_name}, ${v.code_file.mime},
            ${v.code_file.data_base64})
          ON CONFLICT (listing_id) DO UPDATE
            SET file_name = EXCLUDED.file_name, mime = EXCLUDED.mime,
                data_base64 = EXCLUDED.data_base64`;
      }
      /* Replaced ZIP: best-effort remove the OLD blob so storage
         doesn't leak; failure never fails the edit. */
      if (v.zip_replaced && existing.zip_pathname &&
          existing.zip_pathname !== v.zip_pathname &&
          process.env.BLOB_READ_WRITE_TOKEN) {
        try {
          const { del } = require("@vercel/blob");
          await del(existing.zip_pathname);
        } catch (err) {
          console.error("old blob delete failed:", err && err.message);
        }
      }
      rows[0].seller_verified = existing.user_id == null
        ? true : !!user.is_verified_seller || isAdmin(user);
      rows[0].seller_username = existing.user_id == null
        ? null : (user.username || null);
      return res.status(200).json({ listing: publicListing(rows[0]) });
    } catch (err) {
      console.error("PUT /api/listings failed:", err);
      return fail(res, 503, "Could not save your changes. Please try again.");
    }
  }

  if (req.method === "DELETE") {
    if (!sql) return fail(res, 503, "Publishing opens soon — the CodeMen database is being connected.");
    const id = Number(req.query && req.query.id);
    if (!Number.isInteger(id) || id <= 0) return fail(res, 400, "A valid listing id is required.");
    try {
      await ensureSchema(sql);
      const user = await getSessionUser(sql, req);
      if (!user) return fail(res, 401, "Continue with Google to manage your listings.");
      const found = await sql`
        SELECT id, user_id FROM listings
        WHERE id = ${id} AND deleted_at IS NULL`;
      if (!found.length) return fail(res, 404, "That listing no longer exists.");
      const isOwner = found[0].user_id != null &&
        Number(found[0].user_id) === user.id;
      if (!isOwner && !isAdmin(user))
        return fail(res, 403, "You can only delete your own listings.");
      /* Soft delete: marketplace/detail/orders/demo exclude it, but the
         row + ZIP stay so existing approved buyers keep their download
         (GET /api/code) and order history keeps its title. */
      await sql`
        UPDATE listings SET deleted_at = now()
        WHERE id = ${id} AND deleted_at IS NULL`;
      return res.status(200).json({ ok: true, id });
    } catch (err) {
      console.error("DELETE /api/listings failed:", err);
      return fail(res, 503, "Could not delete the listing. Please try again.");
    }
  }

  res.setHeader("Allow", "GET, POST, PUT, DELETE");
  return fail(res, 405, "Method not allowed.");
};
