/* POST /api/orders — buyer order/inquiry for a listing without a Stripe link.
   Body: { listing_id, buyer_name, buyer_phone, message? }
   Saved to the orders table so KEDRE TECH / the seller can follow up.
   Without DATABASE_URL returns 503; the frontend then just shows contacts. */
const { getSql, ensureSchema } = require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(res, 405, "Method not allowed.");
  }
  const sql = getSql();
  if (!sql) return fail(res, 503, "Ordering opens soon — the CodeMen database is being connected.");

  const b = req.body || {};
  const listingId = Number(b.listing_id);
  const name = String(b.buyer_name || "").trim();
  const phone = String(b.buyer_phone || "").trim();
  const message = String(b.message || "").trim();

  if (!Number.isInteger(listingId) || listingId <= 0) return fail(res, 400, "A valid listing is required.");
  if (name.length < 2 || name.length > 80) return fail(res, 400, "Please enter your name.");
  if (!/^[+0-9][0-9\s\-()]{6,19}$/.test(phone)) return fail(res, 400, "Please enter a valid phone number.");
  if (message.length > 500) return fail(res, 400, "Message must be 500 characters or less.");

  try {
    await ensureSchema(sql);
    const found = await sql`SELECT id, title FROM listings WHERE id = ${listingId}`;
    if (!found.length) return fail(res, 404, "That listing no longer exists.");
    const rows = await sql`
      INSERT INTO orders (listing_id, buyer_name, buyer_phone, message)
      VALUES (${listingId}, ${name}, ${phone}, ${message})
      RETURNING id, listing_id, status, created_at`;
    return res.status(201).json({ order: rows[0], listing_title: found[0].title });
  } catch (err) {
    console.error("POST /api/orders failed:", err);
    return fail(res, 500, "Could not send your order. Please contact us on Telegram @kedres.");
  }
};
