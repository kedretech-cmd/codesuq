/* /api/profile — the signed-in user's profile area.
   GET (Bearer) -> { user, verification, counts }
     user:         id, name, email, picture, is_verified_seller,
                   contact, payment_method, payment_account,
                   payment_name, created_at (member since)
     verification: { status: none|pending|approved|rejected, note,
                     is_verified_seller } — never ID/selfie images
     counts:       { listings, orders_pending, purchases, sales_approved }
   PUT (Bearer) { name, contact, payment_method, payment_account,
                  payment_name } -> { user }
     Profile-edit defaults; the sell form prefills from these.
     payment_method must be Telebirr/CBE/USDT or empty; when a method
     is chosen its account + holder name are required.
   Without DATABASE_URL every method returns 503. */
const { getSql, ensureSchema, getSessionUser, publicUser, isAdmin, PAYMENT_METHODS } =
  require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

const clean = (v, max) => String(v == null ? "" : v).trim().slice(0, max);

async function profilePayload(sql, user) {
  const rows = await sql`
    SELECT id, email, name, picture, is_verified_seller,
           contact, payment_method, payment_account, payment_name, created_at
    FROM users WHERE id = ${user.id} LIMIT 1`;
  const me = publicUser(rows[0] || user);

  const vrows = await sql`
    SELECT status, note FROM seller_verifications
    WHERE user_id = ${user.id} LIMIT 1`;
  const verification = {
    status: vrows.length ? vrows[0].status : "none",
    note: vrows.length ? (vrows[0].note || "") : "",
    is_verified_seller: !!me.is_verified_seller
  };

  /* Admin also approves starter/seed orders (seller_user_id NULL),
     so those count toward the admin's orders-to-approve / sales. */
  const admin = isAdmin(me);
  const crows = await sql`
    SELECT
      (SELECT COUNT(*)::int FROM listings WHERE user_id = ${user.id}) AS listings,
      (SELECT COUNT(*)::int FROM orders
        WHERE status = 'pending'
          AND (seller_user_id = ${user.id}
               OR (${admin} AND seller_user_id IS NULL))) AS orders_pending,
      (SELECT COUNT(*)::int FROM orders
        WHERE buyer_user_id = ${user.id}) AS purchases,
      (SELECT COUNT(*)::int FROM orders
        WHERE status = 'approved'
          AND (seller_user_id = ${user.id}
               OR (${admin} AND seller_user_id IS NULL))) AS sales_approved`;
  const c = crows[0] || {};
  const counts = {
    listings: Number(c.listings || 0),
    orders_pending: Number(c.orders_pending || 0),
    purchases: Number(c.purchases || 0),
    sales_approved: Number(c.sales_approved || 0)
  };

  return { user: me, verification, counts };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store"); /* personalized data — never cached */
  const sql = getSql();
  if (!sql) return fail(res, 503, "Profile opens soon — the CodeMen database is being connected.");
  if (req.method !== "GET" && req.method !== "PUT") {
    res.setHeader("Allow", "GET, PUT");
    return fail(res, 405, "Method not allowed.");
  }

  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google first.");

    if (req.method === "GET") {
      return res.status(200).json(await profilePayload(sql, user));
    }

    /* ---------- PUT: profile edit ---------- */
    const b = req.body || {};
    const name = clean(b.name, 60);
    if (!name) return fail(res, 400, "Display name is required.");
    if (String(b.name || "").trim().length > 60)
      return fail(res, 400, "Display name is too long (max 60 characters).");
    if (String(b.contact || "").trim().length > 80)
      return fail(res, 400, "Contact is too long (max 80 characters).");
    const contact = clean(b.contact, 80) || null;

    const method = clean(b.payment_method, 20) || null;
    if (method && !PAYMENT_METHODS.includes(method))
      return fail(res, 400, "Payment method must be Telebirr, CBE or USDT.");
    if (String(b.payment_account || "").trim().length > 64)
      return fail(res, 400, "Payment account is too long (max 64 characters).");
    if (String(b.payment_name || "").trim().length > 60)
      return fail(res, 400, "Account holder name is too long (max 60 characters).");
    const account = clean(b.payment_account, 64) || null;
    const payName = clean(b.payment_name, 60) || null;
    if (method && (!account || !payName))
      return fail(res, 400, "Add the account / wallet address and holder name for " + method + ".");

    await sql`
      UPDATE users
      SET name = ${name}, contact = ${contact},
          payment_method = ${method}, payment_account = ${account},
          payment_name = ${payName}
      WHERE id = ${user.id}`;

    return res.status(200).json(await profilePayload(sql, user));
  } catch (err) {
    console.error("/api/profile failed:", err && err.message);
    return fail(res, 503, "Profile failed. Please try again.");
  }
};
