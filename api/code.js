/* GET /api/code?listing_id=<id>  (Authorization: Bearer <session>)
   -> { title, html, css, js } — the full source code.
   Released ONLY to: the listing owner, the KEDRE TECH admin, or a buyer
   whose order for this listing the seller has APPROVED. Everyone else
   gets 403. This is the seller-approval lock: paying is not enough,
   the seller must approve before any buyer can download the code. */
const { getSql, ensureSchema, getSessionUser, isAdmin } = require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

module.exports = async (req, res) => {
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
      SELECT id, user_id, title, html, css, js FROM listings WHERE id = ${listingId}`;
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
        return fail(res, 403, "🔒 The full source code unlocks after the seller approves your payment.");
    }

    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).json({
      listing_id: listing.id,
      title: listing.title,
      html: listing.html || "",
      css: listing.css || "",
      js: listing.js || ""
    });
  } catch (err) {
    console.error("GET /api/code failed:", err);
    return fail(res, 500, "Could not load the code. Please try again.");
  }
};
