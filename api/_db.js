/* CodeMen database layer — Neon Postgres via @neondatabase/serverless.
   Set DATABASE_URL in Vercel project env vars (Neon integration does this
   automatically). Without it the API serves seed listings read-only and
   auth/publishing return 503. */
const crypto = require("crypto");
const { neon } = require("@neondatabase/serverless");
const SEED = require("../seed.json");
/* Web Push (phone pop-up + sound, even when the site is closed).
   Optional at runtime: if the module or the VAPID env vars are missing,
   notify() still writes the in-app notification and simply skips push. */
let webpush = null;
try { webpush = require("web-push"); } catch (err) { webpush = null; }

const CATEGORIES = ["Website Code", "Mobile Apps", "Plugins",
  "Software & Tools", "Scripts & Bots", "UI Kits & Templates"];
const PAYMENT_METHODS = ["Telebirr", "CBE", "USDT"];
/* KEDRE TECH admin: approves orders for starter (seed) listings, which
   have no seller account (seller_user_id NULL). */
const ADMIN_EMAIL = "kedretech@gmail.com";
const isAdmin = (user) => !!(user && String(user.email || "").toLowerCase() === ADMIN_EMAIL);

function getSql() {
  if (!process.env.DATABASE_URL) return null;
  /* keepalive reuses the HTTPS connection to Neon between queries in a
     warm function instance instead of a fresh TLS handshake each time.
     Supported by @neondatabase/serverless ^0.10 (package.json). */
  return neon(process.env.DATABASE_URL, { fetchOptions: { keepalive: true } });
}

let schemaReady = null;

/* Create tables on first use, migrate older schemas, seed starter listings.
   All DDL is batched into ONE sql.transaction() HTTP request (the Neon
   HTTP driver sends the array as a single batch, executed in order
   server-side) instead of ~30 sequential round-trips on cold start.
   Queries are lazy in this driver — building the array runs nothing
   until transaction()/await. Falls back to sequential awaits if a
   driver without transaction() is ever used. Result is cached in
   schemaReady, so warm instances skip this entirely. */
function ensureSchema(sql) {
  if (!schemaReady) {
    schemaReady = (async () => {
      const ddl = [
        sql`
        CREATE TABLE IF NOT EXISTS users (
          id         SERIAL PRIMARY KEY,
          google_sub TEXT UNIQUE NOT NULL,
          email      TEXT NOT NULL,
          name       TEXT NOT NULL DEFAULT '',
          picture    TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
        sql`
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
        sql`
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
        )`,
        sql`
        CREATE TABLE IF NOT EXISTS orders (
          id          SERIAL PRIMARY KEY,
          listing_id  INTEGER REFERENCES listings(id) ON DELETE SET NULL,
          buyer_name  TEXT NOT NULL,
          buyer_phone TEXT NOT NULL,
          message     TEXT NOT NULL DEFAULT '',
          status      TEXT NOT NULL DEFAULT 'pending',
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
        /* Multi-seller migration (no-ops once applied). Seed listings keep
           user_id/payment_* NULL — frontend falls back to KEDRE TECH accounts. */
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE SET NULL`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS payment_method TEXT`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS payment_account TEXT`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS payment_name TEXT`,
        sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL`,
        /* Seller-approval migration: orders start 'pending'; the seller
           (or admin for seed listings) approves before code is released. */
        sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS seller_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL`,
        sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'`,
        sql`UPDATE orders SET status = 'pending' WHERE status = 'new'`,
        /* Screenshot listings: sellers upload 1-5 screenshots (data URLs in
           JSONB; first = cover) instead of writing demo code, plus an
           optional code file (ZIP etc.) delivered after approval. The file
           lives in its own table so list queries never carry it. Seed
           listings keep images '[]' and fall back to the live demo.
           cover_thumb is a small 640px JPEG of the first screenshot so
           the marketplace grid payload stays light as listings grow;
           the full screenshots are only fetched on the detail view. */
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS cover_thumb TEXT`,
        /* Any-code ZIP delivery: sellers deliver ONE ZIP (website code,
           mobile app code, plugins, software, scripts — max 30MB)
           uploaded straight to Vercel Blob from the browser, so the
           function payload limit never applies. zip_url is PRIVATE:
           never in public listing responses, released only by
           GET /api/code after the seller approves the buyer's order.
           zip_name/zip_size are public so buyers see what they get.
           Legacy listing_files (base64, ≤8MB) + seed html/css/js keep
           working for older listings. */
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS zip_url TEXT`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS zip_name TEXT`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS zip_size BIGINT`,
        /* Blob store is PRIVATE: zip_url alone cannot download.
           zip_pathname is the blob pathname used to mint a short-lived
           signed download URL in GET /api/code after approval.
           Never exposed publicly, same as zip_url. */
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS zip_pathname TEXT`,
        /* Pinned listings (paid promotion): admin pins a listing after
           payment; pinned listings always sort above everything else,
           even newer products (owner direction 2026-12-27). */
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT false`,
        /* Soft delete (seller/admin): deleted listings vanish from the
           marketplace but the row + ZIP stay, so existing approved
           buyers keep their download and order history keeps its
           title (owner direction 2026-12-27). */
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`,
        /* Category expansion (HTML/CSS/JS-only -> any code/software):
           remap pre-expansion rows onto the new category set.
           Idempotent — after the first run no old names remain. */
        sql`UPDATE listings SET category = 'Website Code' WHERE category IN ('Landing Pages', 'E-commerce', 'Portfolios')`,
        sql`UPDATE listings SET category = 'UI Kits & Templates' WHERE category IN ('Dashboards', 'Forms & UI')`,
        sql`
        CREATE TABLE IF NOT EXISTS listing_files (
          listing_id  INTEGER PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
          file_name   TEXT NOT NULL,
          mime        TEXT NOT NULL DEFAULT 'application/octet-stream',
          data_base64 TEXT NOT NULL,
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
        sql`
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
        )`,
        /* Seller ID verification: to sell, a user uploads an ID card photo
           + a selfie; the admin reviews and approves, which flips
           users.is_verified_seller and earns the Verified Seller badge.
           This protects buyers' money — sellers are known people, not
           anonymous accounts. ID/selfie images are PRIVATE: only the
           applicant (own status, no images) and the admin review queue
           ever see them; no public endpoint returns them. */
        sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified_seller BOOLEAN NOT NULL DEFAULT false`,
        /* Profile edit defaults: contact + how buyers pay this seller.
           Edited in the Profile section (PUT /api/profile) and used to
           prefill the sell form. All nullable — set when the user saves. */
        sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS contact TEXT`,
        sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS payment_method TEXT`,
        sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS payment_account TEXT`,
        sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS payment_name TEXT`,
        sql`
        CREATE TABLE IF NOT EXISTS seller_verifications (
          user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          id_image      TEXT,
          id_back_image TEXT,
          selfie_image  TEXT,
          status        TEXT NOT NULL DEFAULT 'pending',
          note          TEXT NOT NULL DEFAULT '',
          created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
          reviewed_at   TIMESTAMPTZ
        )`,
        /* ID front AND back required (added 2026-12-27); older pending
           rows have NULL back — admin UI shows "—" for those. */
        sql`ALTER TABLE seller_verifications ADD COLUMN IF NOT EXISTS id_back_image TEXT`,
        /* Indexes for the hot query paths (marketplace grid, my orders,
           notifications bell, admin verification queue). */
        sql`CREATE INDEX IF NOT EXISTS listings_category_created_idx ON listings (category, created_at DESC)`,
        sql`CREATE INDEX IF NOT EXISTS listings_created_idx ON listings (created_at DESC)`,
        sql`CREATE INDEX IF NOT EXISTS listings_pinned_created_idx ON listings (pinned DESC, created_at DESC)`,
        sql`CREATE INDEX IF NOT EXISTS listings_user_idx ON listings (user_id)`,
        sql`CREATE INDEX IF NOT EXISTS orders_listing_idx ON orders (listing_id)`,
        sql`CREATE INDEX IF NOT EXISTS orders_buyer_idx ON orders (buyer_user_id)`,
        sql`CREATE INDEX IF NOT EXISTS orders_seller_status_idx ON orders (seller_user_id, status)`,
        sql`CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id)`,
        sql`CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, is_read)`,
        sql`CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications (user_id, created_at DESC)`,
        sql`CREATE INDEX IF NOT EXISTS seller_verifications_status_idx ON seller_verifications (status)`,
        /* Web Push subscriptions: one row per device/browser the user
           enabled phone notifications on (POST /api/push). endpoint is
           the push-service URL (unique per device); p256dh/auth are the
           subscription keys web-push encrypts the payload with.
           Dead endpoints (404/410 from the push service) are deleted
           in sendPush below. */
        sql`
        CREATE TABLE IF NOT EXISTS push_subscriptions (
          id         SERIAL PRIMARY KEY,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          endpoint   TEXT UNIQUE NOT NULL,
          p256dh     TEXT NOT NULL,
          auth       TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
        sql`CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions (user_id)`,
        /* Product reviews: signed-in users rate OTHER people's listings
           1-5 stars + optional comment (owner direction 2026-12-27).
           One review per user per listing — re-posting updates it.
           Served via /api/reviews (rewrite into api/listings.js, no
           new serverless function — Hobby 10-function budget). */
        sql`
        CREATE TABLE IF NOT EXISTS reviews (
          id         SERIAL PRIMARY KEY,
          listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          rating     INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
          comment    TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (listing_id, user_id)
        )`,
        sql`CREATE INDEX IF NOT EXISTS reviews_listing_idx ON reviews (listing_id, created_at DESC)`,
        /* Fulbek-style marketplace phase 1 (owner direction 2026-12-28,
           own style/content): public seller profiles with bio,
           follows, favorites and product view counts. Served via
           /api/seller, /api/follow, /api/favorites, /api/view —
           all rewritten into api/listings.js, no new functions. */
        sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS views INTEGER NOT NULL DEFAULT 0`,
        sql`
        CREATE TABLE IF NOT EXISTS follows (
          follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          seller_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (follower_id, seller_id),
          CHECK (follower_id <> seller_id)
        )`,
        sql`CREATE INDEX IF NOT EXISTS follows_seller_idx ON follows (seller_id)`,
        sql`
        CREATE TABLE IF NOT EXISTS favorites (
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (user_id, listing_id)
        )`,
        sql`CREATE INDEX IF NOT EXISTS favorites_user_idx ON favorites (user_id, created_at DESC)`,
        sql`CREATE INDEX IF NOT EXISTS favorites_listing_idx ON favorites (listing_id)`,
        /* Fulbek-style phase 2 (owner direction 2026-12-28, own
           style/content): community feed with product-embedded
           posts + likes/comments/views, and buyer-seller inbox
           chat with listing context. Served via /api/posts and
           /api/messages — rewritten into api/listings.js, no new
           serverless functions (Hobby budget). */
        sql`
        CREATE TABLE IF NOT EXISTS posts (
          id         SERIAL PRIMARY KEY,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          body       TEXT NOT NULL DEFAULT '',
          listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL,
          views      INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
        sql`CREATE INDEX IF NOT EXISTS posts_created_idx ON posts (created_at DESC, id DESC)`,
        sql`CREATE INDEX IF NOT EXISTS posts_user_idx ON posts (user_id, created_at DESC)`,
        sql`
        CREATE TABLE IF NOT EXISTS post_likes (
          post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (post_id, user_id)
        )`,
        sql`
        CREATE TABLE IF NOT EXISTS post_comments (
          id         SERIAL PRIMARY KEY,
          post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          body       TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
        sql`CREATE INDEX IF NOT EXISTS post_comments_post_idx ON post_comments (post_id, created_at)`,
        sql`
        CREATE TABLE IF NOT EXISTS messages (
          id          SERIAL PRIMARY KEY,
          sender_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          listing_id  INTEGER REFERENCES listings(id) ON DELETE SET NULL,
          body        TEXT NOT NULL,
          read_at     TIMESTAMPTZ,
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
          CHECK (sender_id <> receiver_id)
        )`,
        sql`CREATE INDEX IF NOT EXISTS messages_receiver_idx ON messages (receiver_id, read_at, created_at DESC)`,
        sql`CREATE INDEX IF NOT EXISTS messages_pair_idx ON messages (sender_id, receiver_id, created_at)`,
        /* Phase 3 stage A: @username handles + cover photo, listing
           tags / compare-at price / draft-live-archived status, and
           listing reports (admin list only this stage). */
        sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT`,
        sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS cover TEXT`,
        sql`CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique_idx ON users (username) WHERE username IS NOT NULL`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS tags TEXT NOT NULL DEFAULT ''`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS compare_at_usd NUMERIC(10,2)`,
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'live'`,
        sql`CREATE INDEX IF NOT EXISTS listings_status_created_idx ON listings (status, created_at DESC)`,
        sql`
        CREATE TABLE IF NOT EXISTS reports (
          id          SERIAL PRIMARY KEY,
          listing_id  INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
          reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          reason      TEXT NOT NULL DEFAULT '',
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
        sql`CREATE INDEX IF NOT EXISTS reports_created_idx ON reports (created_at DESC, id DESC)`,
        sql`CREATE INDEX IF NOT EXISTS reports_listing_idx ON reports (listing_id)`,
        /* Phase 3 stage B: affiliate commission on listings, referral
           snapshot on orders, boost requests. All served from
           existing functions (listings/orders/auth/admin) — no new
           serverless files. Money goes directly to sellers and
           promoters; CodeMen holds no balance. */
        sql`ALTER TABLE listings ADD COLUMN IF NOT EXISTS commission_pct INTEGER NOT NULL DEFAULT 0`,
        sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS ref_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL`,
        sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission_usd NUMERIC(10,2)`,
        sql`CREATE INDEX IF NOT EXISTS orders_ref_status_idx ON orders (ref_user_id, status)`,
        sql`
        CREATE TABLE IF NOT EXISTS boost_requests (
          id         SERIAL PRIMARY KEY,
          listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          status     TEXT NOT NULL DEFAULT 'pending',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          reviewed_at TIMESTAMPTZ
        )`,
        sql`CREATE INDEX IF NOT EXISTS boost_requests_status_idx ON boost_requests (status, created_at DESC)`,
        sql`CREATE UNIQUE INDEX IF NOT EXISTS boost_requests_one_pending_idx ON boost_requests (listing_id) WHERE status = 'pending'`,
        /* Phase 3 stage C (final): community extras — photo / poll /
           locked teaser posts, groups, 24h stories. Served via
           /api/posts + /api/groups + /api/stories, all rewritten
           into api/listings.js — no new serverless functions.
           Locked post body stays in posts.body; the API only ever
           sends a teaser to non-author non-admin viewers. */
        sql`
        CREATE TABLE IF NOT EXISTS groups (
          id          SERIAL PRIMARY KEY,
          name        TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          emoji       TEXT NOT NULL DEFAULT '🌍',
          color       TEXT NOT NULL DEFAULT '#b6f34a',
          creator_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
        sql`CREATE UNIQUE INDEX IF NOT EXISTS groups_name_lower_idx ON groups (lower(name))`,
        sql`
        CREATE TABLE IF NOT EXISTS group_members (
          group_id   INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (group_id, user_id)
        )`,
        sql`CREATE INDEX IF NOT EXISTS group_members_user_idx ON group_members (user_id, created_at DESC)`,
        sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS image TEXT`,
        sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS poll_options JSONB`,
        sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS locked BOOLEAN NOT NULL DEFAULT false`,
        sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS price_usd NUMERIC(10,2)`,
        sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL`,
        sql`CREATE INDEX IF NOT EXISTS posts_group_idx ON posts (group_id, created_at DESC, id DESC)`,
        sql`
        CREATE TABLE IF NOT EXISTS post_votes (
          post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          option_idx INTEGER NOT NULL CHECK (option_idx >= 0 AND option_idx < 4),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (post_id, user_id)
        )`,
        sql`CREATE INDEX IF NOT EXISTS post_votes_post_idx ON post_votes (post_id, option_idx)`,
        sql`
        CREATE TABLE IF NOT EXISTS stories (
          id         SERIAL PRIMARY KEY,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          text       TEXT NOT NULL DEFAULT '',
          image      TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours')
        )`,
        sql`CREATE INDEX IF NOT EXISTS stories_active_idx ON stories (expires_at DESC, created_at DESC)`,
        sql`CREATE INDEX IF NOT EXISTS stories_user_idx ON stories (user_id, created_at DESC)`,
        sql`
        CREATE TABLE IF NOT EXISTS story_views (
          story_id   INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
          user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (story_id, user_id)
        )`
      ];
      if (typeof sql.transaction === "function") {
        await sql.transaction(ddl);
      } else {
        for (const q of ddl) await q;
      }

      await backfillUsernames(sql);
      const rows = await sql`SELECT COUNT(*)::int AS n FROM listings`;
      if (rows[0].n === 0) {
        const inserts = SEED.map((l) => sql`
            INSERT INTO listings (id, title, category, price_usd, seller_name,
              seller_contact, description, stripe_link, html, css, js, rating, sales)
            VALUES (${l.id}, ${l.title}, ${l.category}, ${l.price_usd}, ${l.seller_name},
              ${l.seller_contact}, ${l.description}, ${l.stripe_link},
              ${l.html}, ${l.css}, ${l.js}, ${l.rating}, ${l.sales})
            ON CONFLICT (id) DO NOTHING`);
        inserts.push(sql`SELECT setval('listings_id_seq', (SELECT MAX(id) FROM listings))`);
        if (typeof sql.transaction === "function") {
          await sql.transaction(inserts);
        } else {
          for (const q of inserts) await q;
        }
      }
    })().catch((err) => { schemaReady = null; throw err; });
  }
  return schemaReady;
}

/* Normalise a DB row / seed object into the public API shape.
   NEVER includes html/css/js, the code file, or zip_url — those are
   released only via GET /api/code after the seller approves the
   buyer's order. zip_name/zip_size are public (buyers see the ZIP
   they will download; the URL itself stays locked).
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
    /* Grid cover: small cover_thumb when the seller's browser made one,
       else the first full screenshot (older listings). */
    cover_image: r.cover_thumb || (imgs ? (imgs[0] || null) : (r.cover_image || null)),
    image_count: imgs ? imgs.length : Number(r.image_count || 0),
    /* Public ZIP info so buyers see the download before paying.
       zip_url is deliberately NEVER included here — it is released
       only by GET /api/code after seller approval. */
    zip_name: r.zip_name || null,
    zip_size: r.zip_size == null ? null : Number(r.zip_size),
    /* Verified Seller badge: seed/KEDRE TECH listings (no seller
       account) count as verified; seller listings carry the flag
       from the users join in the listings queries. */
    seller_verified: r.seller_verified == null
      ? r.user_id == null
      : !!r.seller_verified,
    /* Paid pin: admin-pinned listings stay on top of the marketplace. */
    pinned: !!r.pinned,
    /* User reviews aggregate (LEFT JOIN in listings queries):
       avg_rating 1-decimal or null, review_count 0 when none. */
    avg_rating: r.avg_rating == null ? null
      : Math.round(Number(r.avg_rating) * 10) / 10,
    review_count: r.review_count == null ? 0 : Number(r.review_count),
    rating: r.rating == null ? null : Number(r.rating),
    sales: r.sales == null ? 0 : Number(r.sales),
    /* Product page views (detail-open counter, session-throttled
       client-side; POST /api/view increments). */
    views: r.views == null ? 0 : Number(r.views),
    /* Tags stored as comma text; seed rows carry an array. */
    tags: Array.isArray(r.tags) ? r.tags
      : String(r.tags || "").split(",").map((x) => x.trim()).filter(Boolean),
    compare_at_usd: r.compare_at_usd == null ? null : Number(r.compare_at_usd),
    /* Affiliate commission % (0-50) a promoter earns on a sale. */
    commission_pct: r.commission_pct == null ? 0 : Number(r.commission_pct),
    status: r.status || "live",
    seller_username: r.seller_username || null,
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
    username: r.username || null,
    picture: r.picture || null,
    cover: r.cover || null,
    is_verified_seller: !!r.is_verified_seller,
    /* Public seller-page bio (null until the user writes one). */
    bio: r.bio || null,
    /* Profile-edit defaults (null until the user saves them). */
    contact: r.contact || null,
    payment_method: r.payment_method || null,
    payment_account: r.payment_account || null,
    payment_name: r.payment_name || null,
    created_at: r.created_at || null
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
    SELECT u.id, u.email, u.name, u.username, u.picture, u.cover, u.is_verified_seller, u.bio,
           u.contact, u.payment_method, u.payment_account, u.payment_name,
           u.created_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${hashToken(token)} AND s.expires_at > now()
    LIMIT 1`;
  return rows.length ? publicUser(rows[0]) : null;
}

/* ---------- Google sign-in (shared by /api/auth popup flow and
   /api/auth-google redirect flow) ---------- */
const SESSION_DAYS = 30;

/* Verify a Google ID token via Google's tokeninfo endpoint.
   Returns the token payload, or null if invalid. Never logs the token.
   Strict audience check when Vercel env GOOGLE_CLIENT_ID is set;
   until then tokens are accepted only if issued for a
   *.apps.googleusercontent.com client with a verified email. */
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

/* ---------- @username handles (phase 3 stage A) ----------
   Auto-generated from display name, else email local part:
   lowercase slug, [a-z0-9_], 3-20 chars, numeric suffix when taken.
   Editable later via PUT /api/profile (same validation). */
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const RESERVED_USERNAMES = new Set(["admin", "codemen", "kedretech",
  "kedre", "support", "help", "market", "sell", "explore", "community",
  "messages", "profile", "orders", "seller", "api"]);
function slugifyUsername(name, email) {
  const slug = (v) => String(v || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_").replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "").slice(0, 20).replace(/_+$/g, "");
  let base = slug(name);
  if (base.length < 3) base = slug(String(email || "").split("@")[0]);
  if (base.length < 3) base = (base + "user").slice(0, 20);
  if (RESERVED_USERNAMES.has(base)) base = (base + "_shop").slice(0, 20);
  return base;
}
/* Assign a unique username to a user who has none yet. The UPDATE is
   guarded by username IS NULL; a unique-index clash retries with the
   next numeric suffix. Returns the username (existing or new). */
async function ensureUsername(sql, user) {
  if (!user || user.username) return user ? user.username : null;
  const base = slugifyUsername(user.name, user.email);
  for (let n = 1; n <= 999; n++) {
    const suffix = n === 1 ? "" : String(n);
    const candidate = base.slice(0, 20 - suffix.length) + suffix;
    try {
      const rows = await sql`
        UPDATE users SET username = ${candidate}
        WHERE id = ${user.id} AND username IS NULL
        RETURNING username`;
      if (rows.length) return rows[0].username;
      const cur = await sql`
        SELECT username FROM users WHERE id = ${user.id} LIMIT 1`;
      if (cur.length && cur[0].username) return cur[0].username;
    } catch (err) {
      if (!/unique|duplicate/i.test(String(err && err.message))) throw err;
    }
  }
  return null;
}
async function backfillUsernames(sql) {
  const rows = await sql`
    SELECT id, name, email, username FROM users
    WHERE username IS NULL ORDER BY id ASC LIMIT 500`;
  for (const r of rows) await ensureUsername(sql, r);
}

/* Upsert the user row from a verified Google token payload.
   Returns the public user shape. Caller runs ensureSchema first. */
async function upsertGoogleUser(sql, info) {
  const users = await sql`
    INSERT INTO users (google_sub, email, name, picture)
    VALUES (${info.sub}, ${info.email}, ${info.name || ""}, ${info.picture || null})
    ON CONFLICT (google_sub) DO UPDATE
      SET email = EXCLUDED.email, picture = EXCLUDED.picture,
          /* Keep a display name the user edited in their profile —
             Google sign-in must not overwrite it on every login. */
          name = CASE WHEN users.name = '' THEN EXCLUDED.name ELSE users.name END
    RETURNING id, email, name, username, picture, cover, is_verified_seller, bio,
              contact, payment_method, payment_account, payment_name, created_at`;
  const row = users[0];
  if (!row.username) row.username = await ensureUsername(sql, row);
  return publicUser(row);
}

/* Create a 30-day session for a user; returns the raw bearer token
   (only its SHA-256 hash is stored). */
async function createSession(sql, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await sql`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    VALUES (${hashToken(token)}, ${userId}, ${expires})`;
  return token;
}

/* ---------- notifications ---------- */
/* Send a real Web Push (phone pop-up + sound + vibration, works with
   the site closed) to every device the user subscribed via
   POST /api/push. Best-effort like notify(): missing module, missing
   VAPID env (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT),
   or a push-service error must NEVER break the main request.
   Subscriptions the push service reports as gone (404/410) are
   deleted so the table stays clean. */
async function sendPush(sql, userId, type, title, body) {
  try {
    if (!webpush || !userId) return;
    const pub = process.env.VAPID_PUBLIC_KEY;
    const priv = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT;
    if (!pub || !priv || !subject) return; /* push not configured yet */
    webpush.setVapidDetails(subject, pub, priv);

    const subs = await sql`
      SELECT endpoint, p256dh, auth FROM push_subscriptions
      WHERE user_id = ${userId}`;
    if (!subs.length) return;

    const payload = JSON.stringify({
      title: "CodeMen",
      body: body ? title + " — " + body : title,
      url: "/",
      tag: type || "codemen"
    });
    const results = await Promise.allSettled(subs.map((s) =>
      webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
        { TTL: 24 * 60 * 60, urgency: "high" }
      )));
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (r.status === "rejected") {
        const code = r.reason && (r.reason.statusCode || r.reason.status);
        if (code === 404 || code === 410) {
          try {
            await sql`DELETE FROM push_subscriptions WHERE endpoint = ${subs[i].endpoint}`;
          } catch (err) { /* cleanup is best-effort too */ }
        } else {
          console.error("web push failed:", code || (r.reason && r.reason.message));
        }
      }
    }
  } catch (err) {
    console.error("sendPush failed:", err && err.message);
  }
}

/* Best-effort: a failed notification must never break the main action.
   Writes the in-app row (bell panel) AND fires Web Push to the user's
   phone, so order/approval/verification alerts pop up with sound even
   when codemen.cv is closed. */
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
  await sendPush(sql, userId, type, title, body);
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

/* Affiliate commission totals (phase 3 stage B), shown on the
   profile: approved = owed/paid by sellers directly to the
   promoter; pending = from orders not yet approved. CodeMen
   holds no balance — sellers pay promoters directly. */
const round2 = (v) => Math.round(Number(v || 0) * 100) / 100;
async function affiliateSummary(sql, userId) {
  const rows = await sql`
    SELECT
      (SELECT COALESCE(SUM(commission_usd), 0)::float FROM orders
        WHERE ref_user_id = ${userId} AND status = 'approved') AS affiliate_usd,
      (SELECT COALESCE(SUM(commission_usd), 0)::float FROM orders
        WHERE ref_user_id = ${userId} AND status = 'pending') AS affiliate_pending_usd`;
  const r = rows[0] || {};
  return {
    affiliate_usd: round2(r.affiliate_usd),
    affiliate_pending_usd: round2(r.affiliate_pending_usd)
  };
}

module.exports = {
  getSql, ensureSchema, publicListing, publicUser, buildDemoDoc,
  hashToken, bearerToken, getSessionUser, notify, notifyAdmin, sendPush,
  verifyGoogleCredential, upsertGoogleUser, createSession,
  slugifyUsername, ensureUsername, USERNAME_RE, RESERVED_USERNAMES,
  CATEGORIES, PAYMENT_METHODS, SEED, ADMIN_EMAIL, isAdmin, affiliateSummary
};
