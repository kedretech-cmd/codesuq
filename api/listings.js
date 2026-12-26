/* GET  /api/listings            -> all listings (newest first)
   GET  /api/listings?q=coffee   -> search title/description/category/seller
   GET  /api/listings?category=Dashboards
   POST /api/listings            -> publish a listing (seller sets the price)

   Without DATABASE_URL: GET returns the 6 seed listings so the site works
   immediately; POST returns 503 until the database is connected. */
const { getSql, ensureSchema, publicListing, CATEGORIES, SEED } = require("./_db");

const MAX_CODE = 60000;        // per file (html/css/js)
const MAX_TOTAL_CODE = 150000; // all three together

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

function validateListing(b) {
  if (!b || typeof b !== "object") return "Invalid request body.";
  const title = String(b.title || "").trim();
  if (title.length < 3 || title.length > 100) return "Title must be 3–100 characters.";
  if (!CATEGORIES.includes(b.category)) return "Please choose a valid category.";
  const price = Number(b.price_usd);
  if (!Number.isFinite(price) || price < 1 || price > 9999) return "Price must be between $1 and $9,999.";
  const seller = String(b.seller_name || "").trim();
  if (!seller || seller.length > 60) return "Seller name is required (max 60 characters).";
  const contact = String(b.seller_contact || "").trim();
  if (!contact || contact.length > 80) return "Seller contact (Telegram/WhatsApp/email) is required.";
  const desc = String(b.description || "").trim();
  if (desc.length > 500) return "Description must be 500 characters or less.";
  let stripe = String(b.stripe_link || "").trim();
  if (stripe) {
    let u;
    try { u = new URL(stripe); } catch { return "Stripe Payment Link is not a valid URL."; }
    if (u.protocol !== "https:" || !/(^|\.)stripe\.com$/.test(u.hostname))
      return "Stripe link must be an https://buy.stripe.com/… payment link.";
  } else stripe = null;
  const html = String(b.html || ""), css = String(b.css || ""), js = String(b.js || "");
  if (!html.trim()) return "HTML code is required — buyers need a demo to see.";
  if (html.length > MAX_CODE || css.length > MAX_CODE || js.length > MAX_CODE)
    return "Each code file must be under 60,000 characters.";
  if (html.length + css.length + js.length > MAX_TOTAL_CODE)
    return "Total code must be under 150,000 characters.";
  return {
    title, category: b.category, price_usd: Math.round(price * 100) / 100,
    seller_name: seller, seller_contact: contact, description: desc,
    stripe_link: stripe, html, css, js
  };
}

module.exports = async (req, res) => {
  const sql = getSql();

  if (req.method === "GET") {
    const q = String((req.query && req.query.q) || "").trim().toLowerCase();
    const category = String((req.query && req.query.category) || "").trim();
    try {
      if (!sql) {
        let list = SEED.map(publicListing);
        if (category && category !== "all") list = list.filter(l => l.category === category);
        if (q) list = list.filter(l =>
          (l.title + " " + l.description + " " + l.category + " " + l.seller_name)
            .toLowerCase().includes(q));
        return res.status(200).json({ listings: list, source: "seed" });
      }
      await ensureSchema(sql);
      const like = "%" + q + "%";
      const rows = await sql`
        SELECT * FROM listings
        WHERE (${category} = '' OR ${category} = 'all' OR category = ${category})
          AND (${q} = '' OR title ILIKE ${like} OR description ILIKE ${like}
               OR category ILIKE ${like} OR seller_name ILIKE ${like})
        ORDER BY created_at DESC, id DESC
        LIMIT 200`;
      return res.status(200).json({ listings: rows.map(publicListing), source: "database" });
    } catch (err) {
      console.error("GET /api/listings failed:", err);
      return fail(res, 500, "Could not load listings. Please try again.");
    }
  }

  if (req.method === "POST") {
    if (!sql) return fail(res, 503, "Publishing opens soon — the CodeMen database is being connected.");
    const v = validateListing(req.body);
    if (typeof v === "string") return fail(res, 400, v);
    try {
      await ensureSchema(sql);
      const rows = await sql`
        INSERT INTO listings (title, category, price_usd, seller_name, seller_contact,
          description, stripe_link, html, css, js)
        VALUES (${v.title}, ${v.category}, ${v.price_usd}, ${v.seller_name},
          ${v.seller_contact}, ${v.description}, ${v.stripe_link},
          ${v.html}, ${v.css}, ${v.js})
        RETURNING *`;
      return res.status(201).json({ listing: publicListing(rows[0]) });
    } catch (err) {
      console.error("POST /api/listings failed:", err);
      return fail(res, 500, "Could not publish your listing. Please try again.");
    }
  }

  res.setHeader("Allow", "GET, POST");
  return fail(res, 405, "Method not allowed.");
};
