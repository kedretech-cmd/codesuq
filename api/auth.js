/* /api/auth — Continue with Google (Google Identity Services).
   POST   { credential }          -> verify Google ID token, upsert user,
                                     create session, return { token, user }
   GET    Authorization: Bearer   -> { user } or 401
   DELETE Authorization: Bearer   -> sign out (session deleted)

   The frontend client id lives in app.js (GOOGLE_CLIENT_ID const).
   Set the same value as Vercel env GOOGLE_CLIENT_ID for strict audience
   checking; until then tokens are accepted only if issued for a
   *.apps.googleusercontent.com client with a verified email.
   Without DATABASE_URL every method returns 503. */
const crypto = require("crypto");
const { getSql, ensureSchema, publicUser, hashToken, bearerToken, getSessionUser } = require("./_db");

const SESSION_DAYS = 30;

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

/* Verify a Google ID token via Google's tokeninfo endpoint.
   Returns the token payload, or null if invalid. Never logs the token. */
async function verifyGoogleCredential(credential) {
  let info;
  try {
    const r = await fetch(
      "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential)
    );
    if (!r.ok) return null;
    info = await r.json();
  } catch (err) {
    return null;
  }
  if (!info || !info.sub || !info.email) return null;
  if (info.email_verified !== true && info.email_verified !== "true") return null;
  if (info.exp && Number(info.exp) * 1000 < Date.now()) return null;

  const expectedAud = process.env.GOOGLE_CLIENT_ID;
  if (expectedAud) {
    if (info.aud !== expectedAud) return null;
  } else {
    const aud = String(info.aud || info.azp || "");
    if (!aud.endsWith(".apps.googleusercontent.com")) return null;
  }
  return info;
}

module.exports = async (req, res) => {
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
      const users = await sql`
        INSERT INTO users (google_sub, email, name, picture)
        VALUES (${info.sub}, ${info.email}, ${info.name || ""}, ${info.picture || null})
        ON CONFLICT (google_sub) DO UPDATE
          SET email = EXCLUDED.email, name = EXCLUDED.name, picture = EXCLUDED.picture
        RETURNING id, email, name, picture, is_verified_seller`;
      const user = publicUser(users[0]);

      const token = crypto.randomBytes(32).toString("hex");
      const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
      await sql`
        INSERT INTO sessions (token_hash, user_id, expires_at)
        VALUES (${hashToken(token)}, ${user.id}, ${expires})`;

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
    return fail(res, 500, "Sign-in failed. Please try again.");
  }
};
