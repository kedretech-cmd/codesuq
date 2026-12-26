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
   Without DATABASE_URL every method returns 503. */
const {
  getSql, ensureSchema, hashToken, bearerToken, getSessionUser,
  verifyGoogleCredential, upsertGoogleUser, createSession
} = require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

module.exports = async (req, res) => {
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
};
