/* /api/auth-google — Continue with Google, GIS redirect flow.
   Google POSTs application/x-www-form-urlencoded { credential,
   g_csrf_token } here (login_uri in app.js) after the user picks an
   account on accounts.google.com. This is the mobile-safe flow: the
   popup flow can strand Android Chrome on a blank Google page, while
   redirect mode is a plain full-page round trip.

   Always answers with a 303 redirect back to the site — never a JSON
   or HTML error page, since a browser (not fetch) is waiting:
     success -> /#auth=<sessionToken>   (app.js stores it, cleans hash)
     failure -> /#auth-error=<reason>   (app.js toasts, cleans hash)
   Reasons: csrf | missing | invalid | unavailable | server.
   GET (or anything non-POST) -> 303 to /.

   CSRF: GIS sets a g_csrf_token cookie on our origin and repeats the
   value in the form body; both must match (Google's documented check).
   Token verification + session creation are shared with the popup
   flow via _db.js (aud checked against env GOOGLE_CLIENT_ID). */
const crypto = require("crypto");
const {
  getSql, ensureSchema,
  verifyGoogleCredential, upsertGoogleUser, createSession
} = require("./_db");

function redirect(res, location) {
  res.setHeader("Cache-Control", "no-store"); /* carries a session token */
  res.setHeader("Location", location);
  res.status(303);
  return res.end();
}
const fail = (res, reason) => redirect(res, "/#auth-error=" + reason);

/* Vercel parses urlencoded bodies into an object; stay robust if the
   raw string/Buffer arrives instead. */
function formFields(req) {
  const body = req.body;
  if (!body) return {};
  if (typeof body === "string" || Buffer.isBuffer(body)) {
    const out = {};
    for (const [k, v] of new URLSearchParams(body.toString())) out[k] = v;
    return out;
  }
  return body;
}

function cookieValue(req, name) {
  const header = (req.headers && (req.headers.cookie || req.headers.Cookie)) || "";
  for (const part of String(header).split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      const raw = part.slice(eq + 1).trim();
      try { return decodeURIComponent(raw); } catch (e) { return raw; }
    }
  }
  return null;
}

function csrfOk(req, fields) {
  const fromCookie = cookieValue(req, "g_csrf_token");
  const fromBody = fields.g_csrf_token;
  if (!fromCookie || !fromBody || typeof fromBody !== "string") return false;
  const a = Buffer.from(fromCookie), b = Buffer.from(fromBody);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return redirect(res, "/");

  const sql = getSql();
  if (!sql) return fail(res, "unavailable");

  try {
    const fields = formFields(req);
    if (!csrfOk(req, fields)) return fail(res, "csrf");

    const credential = fields.credential;
    if (!credential || typeof credential !== "string") return fail(res, "missing");

    const info = await verifyGoogleCredential(credential);
    if (!info) return fail(res, "invalid");

    await ensureSchema(sql);
    const user = await upsertGoogleUser(sql, info);
    const token = await createSession(sql, user.id);

    return redirect(res, "/#auth=" + token);
  } catch (err) {
    console.error("/api/auth-google failed:", err && err.message);
    return fail(res, "server");
  }
};
