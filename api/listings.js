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
  return {
    title, category: b.category, price_usd: Math.round(price * 100) / 100,
    seller_name: seller, seller_contact: contact, description: desc,
    stripe_link: stripe, html, css, js, images, cover_thumb: coverThumb,
    zip_url: zip.zip_url, zip_pathname: zip.zip_pathname,
    zip_name: zip.zip_name, zip_size: zip.zip_size,
    zip_replaced: zipReplaced,
    code_file: codeFile, ...pay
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
        SELECT id FROM listings WHERE id = ${listingId} AND deleted_at IS NULL`;
      if (!found.length) return fail(res, 404, "That listing no longer exists.");
      const rows = await sql`
        SELECT r.id, r.user_id, r.rating, r.comment, r.created_at,
               u.name, u.picture, u.is_verified_seller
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
        WHERE id = ${listingId} AND deleted_at IS NULL`;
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
          name: user.name, picture: user.picture,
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
  const id = rawId == null || rawId === "" || rawId === "kedre" ? 0 : Number(rawId);
  if (!Number.isInteger(id) || id < 0)
    return fail(res, 400, "A valid seller id is required.");
  if (!sql) {
    if (id !== 0) return fail(res, 404, "That seller no longer exists.");
    cachePublicGet(req, res);
    const list = SEED.map(publicListing);
    return res.status(200).json({
      seller: { id: 0, follow_id: null, name: "KEDRE TECH", picture: null,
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
    let seller, followId, listingRows;
    if (id === 0) {
      followId = await adminUserId(sql);
      let admin = null;
      if (followId) {
        const rows = await sql`
          SELECT name, picture, bio, created_at FROM users
          WHERE id = ${followId} LIMIT 1`;
        admin = rows[0] || null;
      }
      seller = {
        id: 0, follow_id: followId, name: "KEDRE TECH",
        picture: admin ? admin.picture : null,
        bio: admin ? admin.bio : null,
        is_verified_seller: true, is_kedre: true,
        created_at: admin ? admin.created_at : null
      };
      listingRows = await sellerListings(sql, null);
    } else {
      const rows = await sql`
        SELECT id, name, picture, bio, is_verified_seller, created_at
        FROM users WHERE id = ${id} LIMIT 1`;
      if (!rows.length) return fail(res, 404, "That seller no longer exists.");
      const u = rows[0];
      followId = id;
      seller = {
        id, follow_id: id, name: u.name || "CodeMen seller",
        picture: u.picture || null, bio: u.bio || null,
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
             u.name, u.picture, u.is_verified_seller,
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
        WHERE f.user_id = ${user.id} AND l.deleted_at IS NULL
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
        WHERE id = ${listingId} AND deleted_at IS NULL`;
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
      WHERE id = ${listingId} AND deleted_at IS NULL
      RETURNING views`;
    if (!rows.length) return fail(res, 404, "That listing no longer exists.");
    return res.status(200).json({ ok: true, views: Number(rows[0].views) });
  } catch (err) {
    console.error("/api/view failed:", err);
    return fail(res, 503, "Could not count the view.");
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

  if (req.method === "GET") {
    const q = String((req.query && req.query.q) || "").trim().toLowerCase();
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
          (l.title + " " + l.description + " " + l.category + " " + l.seller_name)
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
          AND (${category} = '' OR ${category} = 'all' OR l.category = ${category})
          AND (${q} = '' OR l.title ILIKE ${like} OR l.description ILIKE ${like}
               OR l.category ILIKE ${like} OR l.seller_name ILIKE ${like})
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
          zip_url, zip_pathname, zip_name, zip_size)
        VALUES (${user.id}, ${v.title}, ${v.category}, ${v.price_usd}, ${v.seller_name},
          ${v.seller_contact}, ${v.description}, ${v.stripe_link}, ${v.payment_method},
          ${v.payment_account}, ${v.payment_name}, ${v.html}, ${v.css}, ${v.js},
          ${JSON.stringify(v.images)}::jsonb, ${v.cover_thumb},
          ${v.zip_url}, ${v.zip_pathname}, ${v.zip_name}, ${v.zip_size})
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
      await notify(sql, user.id, "listing_published", "🎉 Your listing is live",
        "\"" + v.title + "\" is now in the marketplace at $" + v.price_usd +
          ". Buyers pay your " + v.payment_method + " account; approve orders to unlock their download.",
        rows[0].id, null);
      /* Followers hear about every new product from shops they follow. */
      try {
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
          zip_name = ${v.zip_name}, zip_size = ${v.zip_size}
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
