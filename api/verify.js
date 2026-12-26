/* /api/verify — seller ID verification (ID front + back + selfie),
   admin-approved. Selling on CodeMen requires verification so
   buyers' money is safe: the seller uploads ID front, ID back and
   a selfie, the KEDRE TECH
   admin reviews them, and approval flips users.is_verified_seller
   (the ✓ Verified Seller badge + permission to publish).

   POST { id_image, id_back_image, selfie_image } (Bearer) apply
   GET                              (Bearer) own { status, note,
                                     is_verified_seller } — never images
   GET  ?admin=pending              (admin)  review queue WITH images
   POST { action:"approve"|"reject", user_id, note? } (admin) decide

   🔒 ID/selfie images are private: they are returned ONLY to the
   admin review queue — never by any public or applicant endpoint.
   Without DATABASE_URL every method returns 503. */
const { getSql, ensureSchema, getSessionUser, notify, notifyAdmin, isAdmin } = require("./_db");

const MAX_IMAGE_CHARS = 900 * 1024; /* per ID/selfie data URL */

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

/* Validate one verification photo. Returns the data URL or error string. */
function validatePhoto(value, label) {
  if (!value || typeof value !== "string")
    return label + " photo is required.";
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value))
    return label + " photo must be a JPEG, PNG or WebP image.";
  if (value.length > MAX_IMAGE_CHARS)
    return label + " photo is too large — try a smaller, clearer photo.";
  return value;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store"); /* personalized data — never cached */
  const sql = getSql();
  if (!sql) return fail(res, 503, "Seller verification opens soon — the CodeMen database is being connected.");
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return fail(res, 405, "Method not allowed.");
  }

  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google first.");

    /* ---------- GET: admin review queue (with private images) ---------- */
    if (req.method === "GET" && req.query && req.query.admin != null) {
      if (!isAdmin(user)) return fail(res, 403, "Only the KEDRE TECH admin can review verification requests.");
      const rows = await sql`
        SELECT v.user_id, v.id_image, v.id_back_image, v.selfie_image,
               v.status, v.note,
               v.created_at, v.reviewed_at,
               u.name AS user_name, u.email AS user_email, u.picture AS user_picture
        FROM seller_verifications v
        JOIN users u ON u.id = v.user_id
        ORDER BY (v.status = 'pending') DESC,
                 COALESCE(v.reviewed_at, v.created_at) DESC
        LIMIT 100`;
      return res.status(200).json({
        applications: rows.map((r) => ({
          user_id: Number(r.user_id),
          name: r.user_name || "", email: r.user_email, picture: r.user_picture || null,
          id_image: r.id_image, id_back_image: r.id_back_image || null,
          selfie_image: r.selfie_image,
          status: r.status, note: r.note || "",
          created_at: r.created_at, reviewed_at: r.reviewed_at || null
        }))
      });
    }

    /* ---------- GET: own verification status (no images) ---------- */
    if (req.method === "GET") {
      const rows = await sql`
        SELECT status, note, created_at, reviewed_at
        FROM seller_verifications WHERE user_id = ${user.id} LIMIT 1`;
      const app = rows[0] || null;
      return res.status(200).json({
        status: app ? app.status : "none",
        note: app ? (app.note || "") : "",
        is_verified_seller: !!user.is_verified_seller,
        created_at: app ? app.created_at : null,
        reviewed_at: app ? (app.reviewed_at || null) : null
      });
    }

    /* ---------- POST: admin decision ---------- */
    const b = req.body || {};
    if (b.action === "approve" || b.action === "reject") {
      if (!isAdmin(user)) return fail(res, 403, "Only the KEDRE TECH admin can approve sellers.");
      const targetId = Number(b.user_id);
      if (!Number.isInteger(targetId) || targetId <= 0)
        return fail(res, 400, "A valid user_id is required.");
      const found = await sql`
        SELECT user_id, status FROM seller_verifications WHERE user_id = ${targetId} LIMIT 1`;
      if (!found.length) return fail(res, 404, "That verification request no longer exists.");
      const note = String(b.note || "").trim().slice(0, 500);
      const status = b.action === "approve" ? "approved" : "rejected";
      await sql`
        UPDATE seller_verifications
        SET status = ${status}, note = ${note}, reviewed_at = now()
        WHERE user_id = ${targetId}`;
      await sql`
        UPDATE users SET is_verified_seller = ${status === "approved"}
        WHERE id = ${targetId}`;
      if (status === "approved") {
        await notify(sql, targetId, "verification_approved",
          "✅ You're a Verified Seller",
          "Your ID was approved by KEDRE TECH — you can now publish listings with the ✓ Verified badge.",
          null, null);
      } else {
        await notify(sql, targetId, "verification_rejected",
          "❌ Verification rejected",
          (note ? note + " " : "") +
            "Please upload clear ID card front and back photos and a selfie and apply again.",
          null, null);
      }
      return res.status(200).json({ ok: true, user_id: targetId, status });
    }
    if (b.action != null) return fail(res, 400, "Action must be \"approve\" or \"reject\".");

    /* ---------- POST: apply / re-apply / replace photos ---------- */
    if (user.is_verified_seller)
      return fail(res, 400, "You are already verified — you can publish listings.");
    const existing = await sql`
      SELECT status FROM seller_verifications WHERE user_id = ${user.id} LIMIT 1`;
    if (existing.length && existing[0].status === "approved")
      return fail(res, 400, "You are already verified — you can publish listings.");
    const idImage = validatePhoto(b.id_image, "ID card front");
    if (typeof idImage === "string" && !idImage.startsWith("data:image/"))
      return fail(res, 400, idImage);
    const idBackImage = validatePhoto(b.id_back_image, "ID card back");
    if (typeof idBackImage === "string" && !idBackImage.startsWith("data:image/"))
      return fail(res, 400, idBackImage);
    const selfieImage = validatePhoto(b.selfie_image, "Selfie");
    if (typeof selfieImage === "string" && !selfieImage.startsWith("data:image/"))
      return fail(res, 400, selfieImage);

    await sql`
      INSERT INTO seller_verifications (user_id, id_image, id_back_image, selfie_image, status, note, created_at, reviewed_at)
      VALUES (${user.id}, ${idImage}, ${idBackImage}, ${selfieImage}, 'pending', '', now(), NULL)
      ON CONFLICT (user_id) DO UPDATE
        SET id_image = EXCLUDED.id_image,
            id_back_image = EXCLUDED.id_back_image,
            selfie_image = EXCLUDED.selfie_image,
            status = 'pending', note = '',
            created_at = now(), reviewed_at = NULL`;
    await notifyAdmin(sql, "verification_request",
      "🪪 Seller verification request",
      (user.name || "A seller") + " (" + user.email + ") uploaded ID front + back + selfie for review.",
      null, null);
    return res.status(200).json({ ok: true, status: "pending" });
  } catch (err) {
    console.error("/api/verify failed:", err);
    return fail(res, 503, "Verification failed. Please try again.");
  }
};
