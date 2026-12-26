/* /api/notifications — in-app notifications for buyers and sellers.
   GET  (Bearer auth) -> { notifications: [latest 30], unread: count }
   POST { action: "read", id? } -> mark one (id) or all read
   Created by: new order (seller/admin), approve/reject (buyer),
   listing published (seller). Without DATABASE_URL returns 503. */
const { getSql, ensureSchema, getSessionUser } = require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store"); /* personalized data — never cached */
  const sql = getSql();
  if (!sql) return fail(res, 503, "Notifications open soon — the CodeMen database is being connected.");
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return fail(res, 405, "Method not allowed.");
  }
  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google to see notifications.");

    if (req.method === "GET") {
      const rows = await sql`
        SELECT id, type, title, body, listing_id, order_id, is_read, created_at
        FROM notifications
        WHERE user_id = ${user.id}
        ORDER BY created_at DESC, id DESC
        LIMIT 30`;
      const unreadRows = await sql`
        SELECT COUNT(*)::int AS n FROM notifications
        WHERE user_id = ${user.id} AND is_read = false`;
      return res.status(200).json({
        notifications: rows.map((r) => ({
          id: r.id, type: r.type, title: r.title, body: r.body || "",
          listing_id: r.listing_id, order_id: r.order_id,
          is_read: !!r.is_read, created_at: r.created_at
        })),
        unread: unreadRows[0] ? Number(unreadRows[0].n) : 0
      });
    }

    /* POST mark read */
    const b = req.body || {};
    if (b.action !== "read") return fail(res, 400, "Action must be \"read\".");
    const id = Number(b.id);
    if (b.id != null && (!Number.isInteger(id) || id <= 0))
      return fail(res, 400, "A valid notification id is required.");
    if (b.id != null) {
      await sql`
        UPDATE notifications SET is_read = true
        WHERE id = ${id} AND user_id = ${user.id}`;
    } else {
      await sql`
        UPDATE notifications SET is_read = true
        WHERE user_id = ${user.id} AND is_read = false`;
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("/api/notifications failed:", err);
    return fail(res, 503, "Could not load notifications. Please try again.");
  }
};
