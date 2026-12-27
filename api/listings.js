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

   Without DATABASE_URL: GET returns the 6 seed listings so the site works
   immediately; POST/DELETE return 503 until the database is connected. */
const { getSql, ensureSchema, publicListing, getSessionUser, notify, isAdmin, CATEGORIES, PAYMENT_METHODS, SEED } = require("./_db");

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

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store"); /* public GET success overrides */
  const sql = getSql();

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
            l.zip_name, l.zip_size, l.pinned, l.rating, l.sales, l.created_at,
            (l.user_id IS NULL OR COALESCE(u.is_verified_seller, false)) AS seller_verified
          FROM listings l
          LEFT JOIN users u ON u.id = l.user_id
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
          l.pinned, l.rating, l.sales, l.created_at,
          COALESCE(l.cover_thumb, l.images->>0) AS cover_image,
          jsonb_array_length(l.images) AS image_count,
          (l.user_id IS NULL OR COALESCE(u.is_verified_seller, false)) AS seller_verified
        FROM listings l
        LEFT JOIN users u ON u.id = l.user_id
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
