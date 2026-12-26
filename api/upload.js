/* POST /api/upload  (Authorization: Bearer <session>)
   Issues a Vercel Blob client-upload token so a Verified Seller's
   browser can upload the delivery ZIP (any code, software, plugin or
   mobile app code — one .zip, max 30MB) DIRECTLY to Blob storage.
   The file never passes through this function, so the serverless
   payload limit does not apply at 30MB.

   The Blob store is PRIVATE: the client uploads with
   access:'private' (@vercel/blob v3), and buyers later download via
   a short-lived signed URL minted by GET /api/code after approval —
   the stored URL alone never downloads.
   Flow (sell form): upload() from @vercel/blob/client -> this endpoint
   (blob.generate-client-token, auth + verified-seller checked here)
   -> browser PUTs the ZIP to Blob -> Vercel calls back
   (blob.upload-completed, log only) -> form publishes the listing
   with zip_url/zip_name/zip_size via POST /api/listings.

   Degrades cleanly: until the Blob store is connected
   (BLOB_READ_WRITE_TOKEN env), returns 503 "ZIP upload opens soon"
   and the sell form refuses to publish without a ZIP. */
const { getSql, ensureSchema, getSessionUser, isAdmin } = require("./_db");

const MAX_ZIP_BYTES = 30 * 1024 * 1024;

function fail(res, status, message, extra) {
  return res.status(status).json(Object.assign({ error: message }, extra || {}));
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store"); /* tokens — never cached */
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(res, 405, "Method not allowed.");
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN)
    return fail(res, 503, "ZIP upload opens soon — storage is being connected.");
  const sql = getSql();
  if (!sql)
    return fail(res, 503, "ZIP upload opens soon — the CodeMen database is being connected.");

  let handleUpload;
  try {
    ({ handleUpload } = require("@vercel/blob/client"));
  } catch (err) {
    console.error("@vercel/blob unavailable:", err && err.message);
    return fail(res, 503, "ZIP upload opens soon — storage is being connected.");
  }

  const body = req.body || {};
  try {
    await ensureSchema(sql);

    /* Auth pre-check for token generation, so guests and unverified
       sellers get a clean 401/403 (same gate as publishing). The
       upload-completed callback comes from Vercel's servers without
       an auth header — handleUpload processes it; it only logs. */
    let authedUser = null;
    if (body.type === "blob.generate-client-token") {
      authedUser = await getSessionUser(sql, req);
      if (!authedUser)
        return fail(res, 401, "Continue with Google to sell on CodeMen.");
      if (!isAdmin(authedUser) && !authedUser.is_verified_seller)
        return fail(res, 403,
          "Seller verification required — upload your ID card and selfie and wait for admin approval before publishing.",
          { code: "verify_required" });
    }

    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!/\.zip$/i.test(String(pathname || "")))
          throw new Error("Delivery file must be a .zip file.");
        return {
          allowedContentTypes: [
            "application/zip",
            "application/x-zip-compressed",
            "application/octet-stream"
          ],
          maximumSizeInBytes: MAX_ZIP_BYTES,
          /* Private blob + random suffix: no public download at all;
             GET /api/code signs a 1-hour URL only after approval. */
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({
            userId: authedUser ? authedUser.id : null
          })
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        /* Listing creation (POST /api/listings) links the blob; an
           upload whose listing never publishes is an orphan only. */
        console.log("ZIP uploaded:", blob && blob.pathname, tokenPayload || "");
      }
    });
    return res.status(200).json(jsonResponse);
  } catch (err) {
    console.error("POST /api/upload failed:", err);
    return fail(res, 400,
      (err && err.message) || "ZIP upload failed. Please try again.");
  }
};
