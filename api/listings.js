/* GET    /api/listings            -> all listings, metadata only
                                      (NEVER html/css/js — code is released
                                      via /api/code after seller approval;
                                      live preview via /api/demo?id=)
   GET    /api/listings?q=coffee   -> search title/description/category/seller
   GET    /api/listings?category=Dashboards
   POST   /api/listings            -> publish (signed-in sellers only;
                                      seller sets price + own payment account)
   DELETE /api/listings?id=123     -> delete own listing (owner only)

   Without DATABASE_URL: GET returns the 6 seed listings so the site works
   immediately; POST/DELETE return 503 until the database is connected. */
const { getSql, ensureSchema, publicListing, getSessionUser, notify, CATEGORIES, PAYMENT_METHODS, SEED } = require("./_db");

const MAX_CODE = 60000;        // per file (html/css/js)
const MAX_TOTAL_CODE = 150000; // all three together

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

/* Validate the seller's chosen payment method/account. Returns
   { payment_method, payment_account, payment_name } or an error string. */
function validatePayment(b) {
  const method = String(b.payment_method || "").trim();
  if (!PAYMENT_METHODS.includes(method))
    return "Choose how buyers pay you: Telebirr, CBE or USDT.";
  let account = String(b.payment_account || "").trim();
  if (method === "USDT") {
    if (!/^[A-Za-z0-9]{26,64}$/.test(account))
      return "Enter a valid USDT wallet address (TRC20).";
  } else {
    account = account.replace(/[\s-]/g, "");
    if (!/^\d{9,16}$/.test(account))
      return "Enter your " + method + " account number (9–16 digits).";
  }
  const name = String(b.payment_name || "").trim();
  if (!name || name.length > 60)
    return "Enter the account holder name buyers will see.";
  return { payment_method: method, payment_account: account, payment_name: name };
}

function validateListing(b, user) {
  if (!b || typeof b !== "object") return "Invalid request body.";
  const title = String(b.title || "").trim();
  if (title.length < 3 || title.length > 100) return "Title must be 3–100 characters.";
  if (!CATEGORIES.includes(b.category)) return "Please choose a valid category.";
  const price = Number(b.price_usd);
  if (!Number.isFinite(price) || price < 1 || price > 9999) return "Price must be between $1 and $9,999.";
  const seller = String(b.seller_name || "").trim() || (user && user.name) || "";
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
  const pay = validatePayment(b);
  if (typeof pay === "string") return pay;
  const html = String(b.html || ""), css = String(b.css || ""), js = String(b.js || "");
  if (!html.trim()) return "HTML code is required — buyers need a demo to see.";
  if (html.length > MAX_CODE || css.length > MAX_CODE || js.length > MAX_CODE)
    return "Each code file must be under 60,000 characters.";
  if (html.length + css.length + js.length > MAX_TOTAL_CODE)
    return "Total code must be under 150,000 characters.";
  return {
    title, category: b.category, price_usd: Math.round(price * 100) / 100,
    seller_name: seller, seller_contact: contact, description: desc,
    stripe_link: stripe, html, css, js, ...pay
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
        SELECT id, user_id, title, category, price_usd, seller_name,
          seller_contact, description, stripe_link, payment_method,
          payment_account, payment_name, rating, sales, created_at
        FROM listings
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
    try {
      await ensureSchema(sql);
      const user = await getSessionUser(sql, req);
      if (!user) return fail(res, 401, "Continue with Google to sell on CodeMen.");
      const v = validateListing(req.body, user);
      if (typeof v === "string") return fail(res, 400, v);
      const rows = await sql`
        INSERT INTO listings (user_id, title, category, price_usd, seller_name,
          seller_contact, description, stripe_link, payment_method,
          payment_account, payment_name, html, css, js)
        VALUES (${user.id}, ${v.title}, ${v.category}, ${v.price_usd}, ${v.seller_name},
          ${v.seller_contact}, ${v.description}, ${v.stripe_link}, ${v.payment_method},
          ${v.payment_account}, ${v.payment_name}, ${v.html}, ${v.css}, ${v.js})
        RETURNING *`;
      await notify(sql, user.id, "listing_published", "🎉 Your listing is live",
        "\"" + v.title + "\" is now in the marketplace at $" + v.price_usd +
          ". Buyers pay your " + v.payment_method + " account; approve orders to unlock their download.",
        rows[0].id, null);
      return res.status(201).json({ listing: publicListing(rows[0]) });
    } catch (err) {
      console.error("POST /api/listings failed:", err);
      return fail(res, 500, "Could not publish your listing. Please try again.");
    }
  }

  if (req.method === "DELETE") {
    if (!sql) return fail(res, 503, "Publishing opens soon — the CodeMen database is being connected.");
    const id = Number(req.query && req.query.id);
    if (!Number.isInteger(id) || id <= 0) return fail(res, 400, "A valid listing id is required.");
    try {
      await ensureSchema(sql);
      const user = await getSessionUser(sql, req);
      if (!user) return fail(res, 401, "Continue with Google to manage your listings.");
      const found = await sql`SELECT id, user_id FROM listings WHERE id = ${id}`;
      if (!found.length) return fail(res, 404, "That listing no longer exists.");
      if (Number(found[0].user_id) !== user.id)
        return fail(res, 403, "You can only delete your own listings.");
      await sql`DELETE FROM listings WHERE id = ${id} AND user_id = ${user.id}`;
      return res.status(200).json({ ok: true, id });
    } catch (err) {
      console.error("DELETE /api/listings failed:", err);
      return fail(res, 500, "Could not delete the listing. Please try again.");
    }
  }

  res.setHeader("Allow", "GET, POST, DELETE");
  return fail(res, 405, "Method not allowed.");
};
