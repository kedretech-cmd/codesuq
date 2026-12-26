/* /api/push — Web Push subscriptions (phone pop-up + sound alerts).
   POST   (Bearer auth) { subscription: { endpoint, keys: { p256dh, auth } } }
          -> upsert this device for the signed-in user.
   DELETE (Bearer auth) { endpoint }
          -> remove this device (sign-out, so a shared phone never
             alerts the wrong account).
   Sending happens in notify()/sendPush (api/_db.js): every in-app
   notification also pushes to all of the user's subscribed devices.
   Without DATABASE_URL returns 503. */
const { getSql, ensureSchema, getSessionUser } = require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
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

module.exports = async (req, res) => {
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
};
