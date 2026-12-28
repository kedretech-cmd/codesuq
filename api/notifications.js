/* /api/notifications — in-app notifications for buyers and sellers.
   GET  (Bearer auth) -> { notifications: [latest 30], unread: count }
   POST { action: "read", id? } -> mark one (id) or all read
   Created by: new order (seller/admin), approve/reject (buyer),
   listing published (seller). Without DATABASE_URL returns 503.

   /api/push (Web Push subscriptions) is merged into this function
   (Vercel Hobby 12-function limit) and rewritten here by
   vercel.json as /api/notifications?push=1 — public URL unchanged.
   POST { subscription } upserts this device; DELETE { endpoint }
   removes it. Sending happens in notify()/sendPush (api/_db.js). */
const { getSql, ensureSchema, getSessionUser } = require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

async function handleNotifications(req, res) {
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
      const rawLimit = Number(req.query && req.query.limit);
      const limit = Number.isInteger(rawLimit)
        ? Math.max(1, Math.min(100, rawLimit)) : 30;
      const rows = await sql`
        SELECT id, type, title, body, listing_id, order_id, is_read, created_at
        FROM notifications
        WHERE user_id = ${user.id}
        ORDER BY created_at DESC, id DESC
        LIMIT ${limit}`;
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
}

/* A push endpoint is an https URL issued by the browser's push
   service (FCM / Mozilla / Apple). Keys are base64url strings from
   PushSubscription.toJSON(). Cap lengths so junk can't bloat the DB. */
function validEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false;
  try {
    return new URL(endpoint).protocol === "https:";
  } catch (err) {
    return false;
  }
}
function validKey(key) {
  return typeof key === "string" && key.length >= 8 && key.length <= 500 &&
    /^[A-Za-z0-9\-_=]+$/.test(key);
}

async function handlePush(req, res) {
  res.setHeader("Cache-Control", "no-store"); /* personalized — never cached */
  const sql = getSql();
  if (!sql) return fail(res, 503, "Phone notifications open soon — the CodeMen database is being connected.");
  if (req.method !== "POST" && req.method !== "DELETE") {
    res.setHeader("Allow", "POST, DELETE");
    return fail(res, 405, "Method not allowed.");
  }
  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google to enable phone notifications.");

    const b = req.body || {};

    if (req.method === "DELETE") {
      if (!validEndpoint(b.endpoint))
        return fail(res, 400, "A valid subscription endpoint is required.");
      /* Only ever remove the caller's own subscription. */
      await sql`
        DELETE FROM push_subscriptions
        WHERE endpoint = ${b.endpoint} AND user_id = ${user.id}`;
      return res.status(200).json({ ok: true });
    }

    /* POST subscribe / re-sync this device */
    const sub = b.subscription || {};
    const keys = sub.keys || {};
    if (!validEndpoint(sub.endpoint))
      return fail(res, 400, "A valid push subscription endpoint is required.");
    if (!validKey(keys.p256dh) || !validKey(keys.auth))
      return fail(res, 400, "Push subscription keys are required.");

    /* One row per device: re-subscribing (or a different account
       signing in on the same phone) moves the endpoint to the
       current user with fresh keys. */
    await sql`
      INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
      VALUES (${user.id}, ${sub.endpoint}, ${keys.p256dh}, ${keys.auth})
      ON CONFLICT (endpoint) DO UPDATE
        SET user_id = EXCLUDED.user_id,
            p256dh = EXCLUDED.p256dh,
            auth = EXCLUDED.auth`;
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("/api/push failed:", err);
    return fail(res, 503, "Could not save phone notifications. Please try again.");
  }
}

module.exports = async (req, res) => {
  if (req.query && req.query.push) return handlePush(req, res);
  return handleNotifications(req, res);
};
