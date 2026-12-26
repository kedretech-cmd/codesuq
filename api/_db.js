/* CodeMen database layer — Neon Postgres via @neondatabase/serverless.
   Set DATABASE_URL in Vercel project env vars (Neon integration does this
   automatically). Without it the API serves seed listings read-only. */
const { neon } = require("@neondatabase/serverless");
const SEED = require("../seed.json");

const CATEGORIES = ["Landing Pages", "Dashboards", "E-commerce", "Portfolios", "Forms & UI"];

function getSql() {
  if (!process.env.DATABASE_URL) return null;
  return neon(process.env.DATABASE_URL);
}

let schemaReady = null;

/* Create tables on first use and seed the 6 starter listings if empty. */
function ensureSchema(sql) {
  if (!schemaReady) {
    schemaReady = (async () => {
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
          status      TEXT NOT NULL DEFAULT 'new',
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`CREATE INDEX IF NOT EXISTS listings_category_idx ON listings (category)`;
      await sql`CREATE INDEX IF NOT EXISTS orders_listing_idx ON orders (listing_id)`;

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

/* Normalise a DB row / seed object into the public API shape. */
function publicListing(r) {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    price_usd: Number(r.price_usd),
    seller_name: r.seller_name,
    seller_contact: r.seller_contact,
    description: r.description || "",
    stripe_link: r.stripe_link || null,
    html: r.html || "",
    css: r.css || "",
    js: r.js || "",
    rating: r.rating == null ? null : Number(r.rating),
    sales: r.sales == null ? 0 : Number(r.sales),
    tags: r.tags || [],
    created_at: r.created_at || null
  };
}

module.exports = { getSql, ensureSchema, publicListing, CATEGORIES, SEED };
