/* CodeMen database layer — Neon Postgres via @neondatabase/serverless.
   Set DATABASE_URL in Vercel project env vars (Neon integration does this
   automatically). Without it the API serves seed listings read-only and
   auth/publishing return 503. */
const crypto = require("crypto");
const { neon } = require("@neondatabase/serverless");
const SEED = require("../seed.json");

const CATEGORIES = ["Landing Pages", "Dashboards", "E-commerce", "Portfolios", "Forms & UI"];
const PAYMENT_METHODS = ["Telebirr", "CBE", "USDT"];
/* KEDRE TECH admin: approves orders for starter (seed) listings, which
   have no seller account (seller_user_id NULL). */
const ADMIN_EMAIL = "kedretech@gmail.com";
const isAdmin = (user) => !!(user && String(user.email || "").toLowerCase() === ADMIN_EMAIL);

function getSql() {
  if (!process.env.DATABASE_URL) return null;
  return neon(process.env.DATABASE_URL);
}

let schemaReady = null;

/* Create tables on first use, migrate older schemas, seed starter listings. */
function ensureSchema(sql) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS users (
          id         SERIAL PRIMARY KEY,
          google_sub TEXT UNIQUE NOT NULL,
          email      TEXT NOT NULL,
          name       TEXT NOT NULL DEFAULT '',
          picture    TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS listings (
          id             SERIAL PRIMARY KEY,
          title          TEXT NOT NULL,
          category       TEXT NOT NULL,
          price_usd      NUMERIC(10,2) NOT NULL CHECK (price_usd > 0),
          seller_name    TEXT NOT NULL,
          seller_contact TEXT NOT NULL,
          description    TEXT NOT NULL DEFAULT '',
          stripe_link    TEXT,
          html           TEXT NOT NULL DEFAULT '',
          css            TEXT NOT NULL DEFAULT '',
          js             TEXT NOT NULL DEFAULT '',
          rating         NUMERIC(2,1),
          sales          INTEGER NOT NULL DEFAULT 0,
          created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS orders (
          id          SERIAL PRIMARY KEY,
          listing_id  INTEGER REFERENCES listings(id) ON DELETE SET NULL,
          buyer_name  TEXT NOT NULL,
          buyer_phone TEXT NOT NULL,
          message     TEXT NOT NULL DEFAULT '',
          status      TEXT NOT NULL DEFAULT 'pending',
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      /* Multi-seller migration (no-ops once applied). Seed listings keep
         user_id/payment_* NULL — frontend falls back to KEDRE TECH accounts. */
      await sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE SET NULL`;
      await sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS payment_method TEXT`;
      await sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS payment_account TEXT`;
      await sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS payment_name TEXT`;
      await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL`;
      /* Seller-approval migration: orders start 'pending'; the seller
         (or admin for seed listings) approves before code is released. */
      await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS seller_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL`;
      await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'`;
      await sql`UPDATE orders SET status = 'pending' WHERE status = 'new'`;
      /* Screenshot listings: sellers upload 1–5 screenshots (data URLs in
         JSONB; first = cover) instead of writing demo code, plus an
         optional code file (ZIP etc.) delivered after approval. The file
         lives in its own table so list queries never carry it. Seed
         listings keep images '[]' and fall back to the live demo. */
      await sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb`;
      await sql`
        CREATE TABLE IF NOT EXISTS listing_files (
          listing_id  INTEGER PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
          file_name   TEXT NOT NULL,
          mime        TEXT NOT NULL DEFAULT 'application/octet-stream',
          data_base64 TEXT NOT NULL,
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`CREATE INDEX IF NOT EXISTS listings_category_idx ON listings (category)`;
      await sql`CREATE INDEX IF NOT EXISTS listings_user_idx ON listings (user_id)`;
      await sql`CREATE INDEX IF NOT EXISTS orders_listing_idx ON orders (listing_id)`;
      await sql`CREATE INDEX IF NOT EXISTS orders_buyer_idx ON orders (buyer_user_id)`;
      await sql`CREATE INDEX IF NOT EXISTS orders_seller_idx ON orders (seller_user_id)`;
      await sql`CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id)`;
      await sql`
        CREATE TABLE IF NOT EXISTS notifications (
          id         SERIAL PRIMARY KEY,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          type       TEXT NOT NULL,
          title      TEXT NOT NULL,
          body       TEXT NOT NULL DEFAULT '',
          listing_id INTEGER,
          order_id   INTEGER,
          is_read    BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, is_read)`;
      /* Seller ID verification: to sell, a user uploads an ID card photo
         + a selfie; the admin reviews and approves, which flips
         users.is_verified_seller and earns the Verified Seller badge.
         This protects buyers' money — sellers are known people, not
         anonymous accounts. ID/selfie images are PRIVATE: only the
         applicant (own status, no images) and the admin review queue
         ever see them; no public endpoint returns them. */
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified_seller BOOLEAN NOT NULL DEFAULT false`;
      await sql`
        CREATE TABLE IF NOT EXISTS seller_verifications (
          user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          id_image     TEXT,
          selfie_image TEXT,
          status       TEXT NOT NULL DEFAULT 'pending',
          note         TEXT NOT NULL DEFAULT '',
          created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
          reviewed_at  TIMESTAMPTZ
        )`;

      const rows = await sql`SELECT COUNT(*)::int AS n FROM listings`;
      if (rows[0].n === 0) {
        for (const l of SEED) {
          await sql`
            INSERT INTO listings (id, title, category, price_usd, seller_name,
              seller_contact, description, stripe_link, html, css, js, rating, sales)
            VALUES (${l.id}, ${l.title}, ${l.category}, ${l.price_usd}, ${l.seller_name},
              ${l.seller_contact}, ${l.description}, ${l.stripe_link},
              ${l.html}, ${l.css}, ${l.js}, ${l.rating}, ${l.sales})
            ON CONFLICT (id) DO NOTHING`;
        }
        await sql`SELECT setval('listings_id_seq', (SELECT MAX(id) FROM listings))`;
      }
    })().catch((err) => { schemaReady = null; throw err; });
  }
  return schemaReady;
}

/* Normalise a DB row / seed object into the public API shape.
   NEVER includes html/css/js or the code file — those are released only
   via GET /api/code after the seller approves the buyer's order.
   Screenshots: list shape carries cover_image + image_count only; the
   full images array is added by GET /api/listings?id= (detail). */
function publicListing(r) {
  const imgs = Array.isArray(r.images) ? r.images : null;
  return {
    id: r.id,
    user_id: r.user_id == null ? null : Number(r.user_id),
    title: r.title,
    category: r.category,
    price_usd: Number(r.price_usd),
    seller_name: r.seller_name,
    seller_contact: r.seller_contact,
    description: r.description || "",
    stripe_link: r.stripe_link || null,
    payment_method: r.payment_method || null,
    payment_account: r.payment_account || null,
    payment_name: r.payment_name || null,
    cover_image: imgs ? (imgs[0] || null) : (r.cover_image || null),
    image_count: imgs ? imgs.length : Number(r.image_count || 0),
    /* Verified Seller badge: seed/KEDRE TECH listings (no seller
       account) count as verified; seller listings carry the flag
       from the users join in the listings queries. */
    seller_verified: r.seller_verified == null
      ? r.user_id == null
      : !!r.seller_verified,
    rating: r.rating == null ? null : Number(r.rating),
    sales: r.sales == null ? 0 : Number(r.sales),
    tags: r.tags || [],
    created_at: r.created_at || null
  };
}

/* Full standalone demo document for /api/demo — listing code inlined
   with a fixed watermark badge. Served with a CSP sandbox header so
   seller JS can never touch codemen.cv storage, even on direct visit. */
function buildDemoDoc(l) {
  const css = String(l.css || "").replace(/<\/style/gi, "<\\/style");
  const js = String(l.js || "").replace(/<\/script/gi, "<\\/script");
  const watermark =
    '<div style="position:fixed;right:10px;bottom:10px;z-index:2147483647;' +
    'background:rgba(10,12,14,.85);color:#b6f34a;font:600 11px/1 Arial,sans-serif;' +
    'letter-spacing:.08em;padding:6px 10px;border-radius:999px;pointer-events:none;' +
    'border:1px solid rgba(182,243,74,.5)">DEMO · codemen.cv</div>';
  return "<!doctype html><html><head><meta charset='utf-8'>" +
    "<meta name='viewport' content='width=device-width,initial-scale=1'><style>" +
    css + "</style></head><body>" + (l.html || "") + watermark +
    "<script>" + js + "<\/script></body></html>";
}

function publicUser(r) {
  return {
    id: Number(r.id), name: r.name || "", email: r.email,
    picture: r.picture || null,
    is_verified_seller: !!r.is_verified_seller
  };
}

/* ---------- sessions ---------- */
function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function bearerToken(req) {
  const h = (req.headers && (req.headers.authorization || req.headers.Authorization)) || "";
  const m = /^Bearer\s+(.+)$/i.exec(String(h).trim());
  return m ? m[1].trim() : null;
}

/* Resolve the signed-in user from the Bearer session token, or null. */
async function getSessionUser(sql, req) {
  const token = bearerToken(req);
  if (!token) return null;
  const rows = await sql`
    SELECT u.id, u.email, u.name, u.picture, u.is_verified_seller
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${hashToken(token)} AND s.expires_at > now()
    LIMIT 1`;
  return rows.length ? publicUser(rows[0]) : null;
}

/* ---------- notifications ---------- */
/* Best-effort: a failed notification must never break the main action. */
async function notify(sql, userId, type, title, body, listingId, orderId) {
  if (!userId) return;
  try {
    await sql`
      INSERT INTO notifications (user_id, type, title, body, listing_id, order_id)
      VALUES (${userId}, ${type}, ${title}, ${body || ""},
        ${listingId == null ? null : listingId},
        ${orderId == null ? null : orderId})`;
  } catch (err) {
    console.error("notify failed:", err && err.message);
  }
}

/* Notify the KEDRE TECH admin (seed-listing orders). Skips silently
   until the admin has signed in once and exists in users. */
async function notifyAdmin(sql, type, title, body, listingId, orderId) {
  try {
    const rows = await sql`
      SELECT id FROM users WHERE lower(email) = ${ADMIN_EMAIL} LIMIT 1`;
    if (rows.length) await notify(sql, rows[0].id, type, title, body, listingId, orderId);
  } catch (err) {
    console.error("notifyAdmin failed:", err && err.message);
  }
}

module.exports = {
  getSql, ensureSchema, publicListing, publicUser, buildDemoDoc,
  hashToken, bearerToken, getSessionUser, notify, notifyAdmin,
  CATEGORIES, PAYMENT_METHODS, SEED, ADMIN_EMAIL, isAdmin
};
