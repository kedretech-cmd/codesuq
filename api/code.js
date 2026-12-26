/* GET /api/code?listing_id=<id>  (Authorization: Bearer <session>)
   -> the purchased code, in one of three shapes:
      { zip_url, zip_name, zip_size }   seller's delivery ZIP (≤30MB,
                                        Vercel Blob — any code/software)
      { file_name, mime, data_base64 }  legacy uploaded code file
      { title, html, css, js }          legacy starter/seed listing
   Released ONLY to: the listing owner, the KEDRE TECH admin, or a buyer
   whose order for this listing the seller has APPROVED. Everyone else
   gets 403. This is the seller-approval lock: paying is not enough,
   the seller must approve before any buyer can download. zip_url is
   never exposed by the public listing endpoints — only here.
   If the seller has no ZIP/file and no legacy code, 404 tells the
   buyer the seller delivers via their contact. */
const { getSql, ensureSchema, getSessionUser, isAdmin } = require("./_db");

function fail(res, status, message, extra) {
  return res.status(status).json(Object.assign({ error: message }, extra || {}));
}

/* The Blob store is PRIVATE: the stored zip_url cannot download by
   itself. Mint a short-lived (1 hour) signed GET URL for the blob
   pathname via @vercel/blob v3 issueSignedToken + presignUrl.
   Legacy public-host blobs keep their direct URL. Returns the
   download URL, or null when signing is unavailable. */
async function signedZipUrl(listing) {
  let host = "";
  try { host = new URL(listing.zip_url).hostname; } catch { /* pathname only */ }
  const isPrivate = host.endsWith(".private.blob.vercel-storage.com") ||
    (!host.endsWith(".public.blob.vercel-storage.com") && !!listing.zip_pathname);
  if (!isPrivate) return listing.zip_url;
  let pathname = listing.zip_pathname || "";
  if (!pathname) {
    try { pathname = decodeURIComponent(new URL(listing.zip_url).pathname).replace(/^\/+/, ""); }
    catch { pathname = ""; }
  }
  if (!pathname || !process.env.BLOB_READ_WRITE_TOKEN) return null;
  const { issueSignedToken, presignUrl } = require("@vercel/blob");
  const validUntil = Date.now() + 60 * 60 * 1000;
  const signed = await issueSignedToken({
    pathname, operations: ["get"], validUntil
  });
  const { presignedUrl } = await presignUrl(signed, {
    operation: "get", pathname, access: "private", validUntil
  });
  return presignedUrl;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store"); /* personalized data — never cached */
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return fail(res, 405, "Method not allowed.");
  }
  const sql = getSql();
  if (!sql) return fail(res, 503, "Code delivery opens soon — the CodeMen database is being connected.");

  const listingId = Number(req.query && req.query.listing_id);
  if (!Number.isInteger(listingId) || listingId <= 0)
    return fail(res, 400, "A valid listing is required.");

  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google to access your code.");

    const rows = await sql`
      SELECT id, user_id, title, seller_contact, html, css, js,
        zip_url, zip_pathname, zip_name, zip_size
      FROM listings WHERE id = ${listingId}`;
    if (!rows.length) return fail(res, 404, "That listing no longer exists.");
    const listing = rows[0];

    const isOwner = listing.user_id != null && Number(listing.user_id) === user.id;
    if (!isOwner && !isAdmin(user)) {
      const approved = await sql`
        SELECT id FROM orders
        WHERE listing_id = ${listingId} AND buyer_user_id = ${user.id}
          AND status = 'approved'
        LIMIT 1`;
      if (!approved.length)
        return fail(res, 403, "🔒 The code unlocks after the seller approves your payment.");
    }

    res.setHeader("Cache-Control", "private, no-store");

    if (listing.zip_url || listing.zip_pathname) {
      let downloadUrl = null;
      try { downloadUrl = await signedZipUrl(listing); }
      catch (err) { console.error("ZIP signing failed:", err && err.message); }
      if (!downloadUrl)
        return fail(res, 503, "Download is temporarily unavailable — please try again shortly.");
      return res.status(200).json({
        listing_id: listing.id,
        title: listing.title,
        zip_url: downloadUrl,
        zip_name: listing.zip_name || "codemen-code.zip",
        zip_size: listing.zip_size == null ? null : Number(listing.zip_size)
      });
    }

    const files = await sql`
      SELECT file_name, mime, data_base64 FROM listing_files
      WHERE listing_id = ${listingId}`;
    if (files.length) {
      return res.status(200).json({
        listing_id: listing.id,
        title: listing.title,
        file_name: files[0].file_name,
        mime: files[0].mime,
        data_base64: files[0].data_base64
      });
    }

    if ((listing.html || "").trim() || (listing.css || "").trim() || (listing.js || "").trim()) {
      return res.status(200).json({
        listing_id: listing.id,
        title: listing.title,
        html: listing.html || "",
        css: listing.css || "",
        js: listing.js || ""
      });
    }

    return fail(res, 404,
      "Seller delivers the code via contact — message the seller to receive your files.",
      { seller_contact: listing.seller_contact || null });
  } catch (err) {
    console.error("GET /api/code failed:", err);
    return fail(res, 503, "Could not load the code. Please try again.");
  }
};
