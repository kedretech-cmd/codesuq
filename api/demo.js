/* GET /api/demo?id=<listing_id> -> full HTML demo document (text/html).
   Card thumbnails and the detail preview iframe point here instead of
   receiving the source code in the listings JSON. The document carries
   a "DEMO · codemen.cv" watermark and is served with a CSP sandbox so
   seller JavaScript runs in an opaque origin — it can never read
   codemen.cv localStorage/cookies, even if visited directly.
   Without DATABASE_URL the demo is served from seed.json. */
const { getSql, ensureSchema, buildDemoDoc, SEED } = require("./_db");

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const id = Number(req.query && req.query.id);
  if (!Number.isInteger(id) || id <= 0)
    return res.status(400).json({ error: "A valid listing id is required." });

  try {
    let listing = null;
    const sql = getSql();
    if (sql) {
      await ensureSchema(sql);
      const rows = await sql`
        SELECT id, title, html, css, js FROM listings WHERE id = ${id}`;
      listing = rows[0] || null;
    } else {
      listing = SEED.find((l) => Number(l.id) === id) || null;
    }
    if (!listing)
      return res.status(404).json({ error: "That listing no longer exists." });

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Content-Security-Policy", "sandbox allow-scripts");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).end(buildDemoDoc(listing));
  } catch (err) {
    console.error("GET /api/demo failed:", err);
    return res.status(503).json({ error: "Could not load the demo. Please try again." });
  }
};
