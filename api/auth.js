/* /api/auth — Continue with Google (Google Identity Services), popup flow.
   POST   { credential }          -> verify Google ID token, upsert user,
                                     create session, return { token, user }
   GET    Authorization: Bearer   -> { user } or 401
   DELETE Authorization: Bearer   -> sign out (session deleted)

   The frontend client id lives in app.js (GOOGLE_CLIENT_ID const).
   Set the same value as Vercel env GOOGLE_CLIENT_ID for strict audience
   checking; until then tokens are accepted only if issued for a
   *.apps.googleusercontent.com client with a verified email.
   The GIS redirect flow (mobile) posts to /api/auth-google instead and
   shares the verification/session helpers in _db.js.
   Without DATABASE_URL every method returns 503.

   /api/profile is merged into this function (Vercel Hobby
   12-function limit) and rewritten here by vercel.json as
   /api/auth?profile=1 — public URL unchanged.
   GET (Bearer) -> { user, verification, counts } (never ID images)
   PUT (Bearer) { name, username, cover, contact, payment_method,
                  payment_account, payment_name } -> profile payload;
                  sell form
                  prefills from these defaults. */
const {
  getSql, ensureSchema, hashToken, bearerToken, getSessionUser,
  verifyGoogleCredential, upsertGoogleUser, createSession,
  publicUser, isAdmin, affiliateSummary, PAYMENT_METHODS,
  USERNAME_RE, RESERVED_USERNAMES, ensureUsername
} = require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

async function handleAuth(req, res) {
  res.setHeader("Cache-Control", "no-store"); /* personalized data — never cached */
  const sql = getSql();
  if (!sql) return fail(res, 503, "Sign-in opens soon — the CodeMen database is being connected.");

  try {
    if (req.method === "POST") {
      const credential = req.body && req.body.credential;
      if (!credential || typeof credential !== "string")
        return fail(res, 400, "Missing Google credential.");
      const info = await verifyGoogleCredential(credential);
      if (!info) return fail(res, 401, "Google sign-in could not be verified. Please try again.");

      await ensureSchema(sql);
      const user = await upsertGoogleUser(sql, info);
      const token = await createSession(sql, user.id);

      return res.status(200).json({ token, user });
    }

    if (req.method === "GET") {
      await ensureSchema(sql);
      const user = await getSessionUser(sql, req);
      if (!user) return fail(res, 401, "Not signed in.");
      return res.status(200).json({ user });
    }

    if (req.method === "DELETE") {
      const token = bearerToken(req);
      if (token) {
        await ensureSchema(sql);
        await sql`DELETE FROM sessions WHERE token_hash = ${hashToken(token)}`;
      }
      return res.status(200).json({ ok: true });
    }

    res.setHeader("Allow", "GET, POST, DELETE");
    return fail(res, 405, "Method not allowed.");
  } catch (err) {
    console.error("/api/auth failed:", err && err.message);
    return fail(res, 503, "Sign-in failed. Please try again.");
  }
}

const clean = (v, max) => String(v == null ? "" : v).trim().slice(0, max);

async function profilePayload(sql, user) {
  const rows = await sql`
    SELECT id, email, name, username, picture, cover, is_verified_seller, bio,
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
      (SELECT COUNT(*)::int FROM listings WHERE user_id = ${user.id} AND deleted_at IS NULL) AS listings,
      (SELECT COUNT(*)::int FROM orders
        WHERE status = 'pending'
          AND (seller_user_id = ${user.id}
               OR (${admin} AND seller_user_id IS NULL))) AS orders_pending,
      (SELECT COUNT(*)::int FROM orders
        WHERE buyer_user_id = ${user.id}) AS purchases,
      (SELECT COUNT(*)::int FROM orders
        WHERE status = 'approved'
          AND (seller_user_id = ${user.id}
               OR (${admin} AND seller_user_id IS NULL))) AS sales_approved,
      (SELECT COUNT(*)::int FROM follows WHERE seller_id = ${user.id}) AS followers,
      (SELECT COUNT(*)::int FROM follows WHERE follower_id = ${user.id}) AS following,
      (SELECT COUNT(*)::int FROM favorites WHERE user_id = ${user.id}) AS favorites,
      /* Seller dashboard (phase 2): earnings from approved orders
         (listing price at read time; admin includes seed orders),
         pending order value, total product views, unread inbox. */
      (SELECT COALESCE(SUM(l.price_usd), 0)::float FROM orders o
         JOIN listings l ON l.id = o.listing_id
        WHERE o.status = 'approved'
          AND (o.seller_user_id = ${user.id}
               OR (${admin} AND o.seller_user_id IS NULL))) AS earnings_usd,
      (SELECT COALESCE(SUM(l.price_usd), 0)::float FROM orders o
         JOIN listings l ON l.id = o.listing_id
        WHERE o.status = 'pending'
          AND (o.seller_user_id = ${user.id}
               OR (${admin} AND o.seller_user_id IS NULL))) AS pending_value_usd,
      (SELECT COALESCE(SUM(views), 0)::int FROM listings
        WHERE deleted_at IS NULL
          AND (user_id = ${user.id} OR (${admin} AND user_id IS NULL))) AS total_views,
      (SELECT COUNT(*)::int FROM messages
        WHERE receiver_id = ${user.id} AND read_at IS NULL) AS unread_messages`;
  const c = crows[0] || {};
  const counts = {
    listings: Number(c.listings || 0),
    orders_pending: Number(c.orders_pending || 0),
    purchases: Number(c.purchases || 0),
    sales_approved: Number(c.sales_approved || 0),
    followers: Number(c.followers || 0),
    following: Number(c.following || 0),
    favorites: Number(c.favorites || 0),
    earnings_usd: Number(c.earnings_usd || 0),
    pending_value_usd: Number(c.pending_value_usd || 0),
    total_views: Number(c.total_views || 0),
    unread_messages: Number(c.unread_messages || 0)
  };

  /* Affiliate earnings (phase 3 stage B): display only — sellers
     pay promoters directly, CodeMen holds no balance. */
  const affiliate = await affiliateSummary(sql, user.id);
  counts.affiliate_approved_usd = affiliate.affiliate_usd;
  counts.affiliate_pending_usd = affiliate.affiliate_pending_usd;

  return { user: me, verification, counts,
    affiliate: { approved_usd: affiliate.affiliate_usd,
      pending_usd: affiliate.affiliate_pending_usd } };
}

async function handleProfile(req, res) {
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
    /* Bio shown on the public seller page (/seller?id=). */
    if (String(b.bio || "").trim().length > 300)
      return fail(res, 400, "Bio is too long (max 300 characters).");
    const bio = clean(b.bio, 300) || null;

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

    /* @username (phase 3): absent = keep current (auto-assign if the
       account somehow has none); present = validate + unique. */
    let username = user.username || null;
    if (b.username !== undefined && b.username !== null &&
        String(b.username).trim() !== "") {
      username = String(b.username).trim().replace(/^@/, "").toLowerCase();
      if (!USERNAME_RE.test(username))
        return fail(res, 400, "Username must be 3-20 characters: lowercase letters, numbers or _ only.");
      if (RESERVED_USERNAMES.has(username))
        return fail(res, 409, "That username is taken — try another one.");
      const taken = await sql`
        SELECT id FROM users
        WHERE username = ${username} AND id <> ${user.id} LIMIT 1`;
      if (taken.length)
        return fail(res, 409, "That username is taken — try another one.");
    } else if (!username) {
      username = await ensureUsername(sql, user);
    }

    /* Cover photo (phase 3): absent = keep, ""/null = remove, else a
       compressed data URL (browser sends <=1200px JPEG). */
    let cover = user.cover || null;
    if (b.cover !== undefined) {
      if (b.cover === null || String(b.cover).trim() === "") cover = null;
      else if (typeof b.cover !== "string" ||
          !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.cover))
        return fail(res, 400, "Cover must be a JPEG, PNG or WebP image.");
      else if (b.cover.length > 900 * 1024)
        return fail(res, 400, "Cover image is too large — try a smaller photo.");
      else cover = b.cover;
    }

    try {
      await sql`
        UPDATE users
        SET name = ${name}, username = ${username}, cover = ${cover},
            contact = ${contact}, bio = ${bio},
            payment_method = ${method}, payment_account = ${account},
            payment_name = ${payName}
        WHERE id = ${user.id}`;
    } catch (err) {
      if (/unique|duplicate/i.test(String(err && err.message)))
        return fail(res, 409, "That username is taken — try another one.");
      throw err;
    }

    return res.status(200).json(await profilePayload(sql, user));
  } catch (err) {
    console.error("/api/profile failed:", err && err.message);
    return fail(res, 503, "Profile failed. Please try again.");
  }
}

module.exports = async (req, res) => {
  if (req.query && req.query.profile) return handleProfile(req, res);
  return handleAuth(req, res);
};
