/* /api/orders — orders with seller approval.
   POST   { listing_id, buyer_name, buyer_phone, message?, ref_user_id? }
          Create an order (signed-in buyers only). Status starts
          'pending'; the code stays locked until the seller approves.
          Affiliate: a valid ref_user_id (not buyer, not seller) on a
          listing with commission_pct > 0 snapshots commission_usd;
          approval notifies the referrer + seller (seller pays the
          referrer directly).
   POST   { action: "approve"|"reject", order_id }
          Seller decision. Only the listing's seller may act — or the
          KEDRE TECH admin for starter listings (seller_user_id NULL).
          Approving (pending -> approved) adds 1 to the listing's sales.
   GET    ?mine=buyer   -> my purchases with status
   GET    ?mine=seller  -> orders on my listings (admin also sees
                           starter-listing orders) awaiting decision
   All routes need Authorization: Bearer <session>.
   Without DATABASE_URL every route returns 503; the frontend then
   just shows payment accounts + contacts. */
const { getSql, ensureSchema, getSessionUser, isAdmin, notify, notifyAdmin } = require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

function publicOrder(r) {
  return {
    id: r.id,
    listing_id: r.listing_id,
    listing_title: r.listing_title || null,
    price_usd: r.price_usd == null ? null : Number(r.price_usd),
    seller_name: r.seller_name || null,
    seller_verified: r.seller_verified == null ? null : !!r.seller_verified,
    buyer_verified: r.buyer_verified == null ? null : !!r.buyer_verified,
    seller_user_id: r.seller_user_id == null ? null : Number(r.seller_user_id),
    ref_user_id: r.ref_user_id == null ? null : Number(r.ref_user_id),
    commission_usd: r.commission_usd == null ? null : Number(r.commission_usd),
    buyer_name: r.buyer_name || null,
    buyer_phone: r.buyer_phone || null,
    message: r.message || "",
    status: r.status,
    created_at: r.created_at || null
  };
}

async function createOrder(sql, req, res, user) {
  const b = req.body || {};
  const listingId = Number(b.listing_id);
  const name = String(b.buyer_name || "").trim();
  const phone = String(b.buyer_phone || "").trim();
  const message = String(b.message || "").trim();

  if (!Number.isInteger(listingId) || listingId <= 0) return fail(res, 400, "A valid listing is required.");
  if (name.length < 2 || name.length > 80) return fail(res, 400, "Please enter your name.");
  if (!/^[+0-9][0-9\s\-()]{6,19}$/.test(phone)) return fail(res, 400, "Please enter a valid phone number.");
  if (message.length > 500) return fail(res, 400, "Message must be 500 characters or less.");

  const found = await sql`
    SELECT id, user_id, title, price_usd, seller_name, status, commission_pct FROM listings WHERE id = ${listingId} AND deleted_at IS NULL`;
  if (!found.length) return fail(res, 404, "That listing no longer exists.");
  const listing = found[0];
  /* Draft/archived listings cannot be ordered (phase 3 stage A). */
  if ((listing.status || "live") !== "live")
    return fail(res, 400, "This listing is not available for orders right now.");
  if (listing.user_id != null && Number(listing.user_id) === user.id)
    return fail(res, 400, "This is your own listing — you already have the code.");

  /* Affiliate referral: only when the listing pays a commission and
     the referrer is a real user who is neither buyer nor seller.
     Anything else is ignored (never blocks the order). */
  let refUserId = null, commissionUsd = null;
  const rawRef = Number(b.ref_user_id != null ? b.ref_user_id : b.ref);
  const pct = Number(listing.commission_pct || 0);
  if (pct > 0 && Number.isInteger(rawRef) && rawRef > 0 &&
      rawRef !== user.id &&
      (listing.user_id == null || rawRef !== Number(listing.user_id))) {
    const refRows = await sql`
      SELECT id FROM users WHERE id = ${rawRef} LIMIT 1`;
    if (refRows.length) {
      refUserId = rawRef;
      commissionUsd = Math.round(Number(listing.price_usd) * pct) / 100;
    }
  }

  const rows = await sql`
    INSERT INTO orders (listing_id, buyer_user_id, seller_user_id,
      buyer_name, buyer_phone, message, status, ref_user_id, commission_usd)
    VALUES (${listingId}, ${user.id},
      ${listing.user_id == null ? null : Number(listing.user_id)},
      ${name}, ${phone}, ${message}, 'pending', ${refUserId}, ${commissionUsd})
    RETURNING id, listing_id, status, created_at, ref_user_id, commission_usd`;

  /* Notify the seller (or admin for starter listings). */
  const methodMatch = /^\[([^\]]+)\]/.exec(message);
  const amount = "$" + Number(listing.price_usd) +
    " (" + Math.round(Number(listing.price_usd) * 160).toLocaleString("en-US") + " ብር)";
  const notifBody = name + " ordered \"" + listing.title + "\" — " + amount +
    (methodMatch ? ", paying with " + methodMatch[1] : "") +
    ". Check the payment screenshot, then approve in Orders to approve.";
  if (listing.user_id != null)
    await notify(sql, Number(listing.user_id), "new_order", "🛒 New order",
      notifBody, listingId, rows[0].id);
  else
    await notifyAdmin(sql, "new_order", "🛒 New order", notifBody, listingId, rows[0].id);

  return res.status(201).json({
    order: Object.assign(publicOrder(rows[0]), {
      listing_title: listing.title,
      price_usd: Number(listing.price_usd),
      seller_name: listing.seller_name
    }),
    listing_title: listing.title
  });
}

async function decideOrder(sql, req, res, user) {
  const orderId = Number(req.body && req.body.order_id);
  const action = String((req.body && req.body.action) || "");
  if (!Number.isInteger(orderId) || orderId <= 0) return fail(res, 400, "A valid order is required.");
  if (action !== "approve" && action !== "reject") return fail(res, 400, "Action must be approve or reject.");
  const target = action === "approve" ? "approved" : "rejected";

  const found = await sql`
    SELECT id, listing_id, seller_user_id, buyer_user_id, status, ref_user_id, commission_usd FROM orders WHERE id = ${orderId}`;
  if (!found.length) return fail(res, 404, "That order no longer exists.");
  const order = found[0];

  const mine = order.seller_user_id != null && Number(order.seller_user_id) === user.id;
  const adminSeed = order.seller_user_id == null && isAdmin(user);
  if (!mine && !adminSeed)
    return fail(res, 403, "Only the seller can approve or reject this order.");

  if (order.status === target)
    return res.status(200).json({ ok: true, order: publicOrder(order) }); /* idempotent */
  if (order.status !== "pending")
    return fail(res, 409, "This order was already " + order.status + ".");

  const updated = await sql`
    UPDATE orders SET status = ${target}
    WHERE id = ${orderId} AND status = 'pending'
    RETURNING id, listing_id, seller_user_id, status, created_at, ref_user_id, commission_usd`;
  if (!updated.length) /* lost a race — someone else decided first */
    return fail(res, 409, "This order was already decided.");

  if (target === "approved" && order.listing_id != null)
    await sql`UPDATE listings SET sales = sales + 1 WHERE id = ${order.listing_id}`;

  /* Notify the buyer of the decision. */
  if (order.buyer_user_id != null) {
    let listingTitle = "your order", sellerContact = "";
    if (order.listing_id != null) {
      const lrows = await sql`
        SELECT title, seller_contact FROM listings WHERE id = ${order.listing_id}`;
      if (lrows.length) {
        listingTitle = "\"" + lrows[0].title + "\"";
        sellerContact = lrows[0].seller_contact || "";
      }
    }
    if (target === "approved") {
      await notify(sql, Number(order.buyer_user_id), "order_approved",
        "✅ Order approved",
        "The seller approved " + listingTitle + " — download your code from My purchases.",
        order.listing_id, orderId);
    } else {
      await notify(sql, Number(order.buyer_user_id), "order_rejected",
        "❌ Order rejected",
        "The seller rejected " + listingTitle + ". If you already paid, contact the seller" +
          (sellerContact ? " (" + sellerContact + ")" : "") + " or @kedres with your screenshot.",
        order.listing_id, orderId);
    }
  }

  /* Affiliate commission earned: tell the referrer (seller pays them
     directly) and remind the seller what they owe. Only on the
     pending -> approved transition (idempotent path returned above). */
  if (target === "approved" && order.ref_user_id != null &&
      Number(order.commission_usd) > 0) {
    let title = "a listing";
    if (order.listing_id != null) {
      const lrows = await sql`
        SELECT title FROM listings WHERE id = ${order.listing_id}`;
      if (lrows.length) title = "\"" + lrows[0].title + "\"";
    }
    const amt = "$" + Number(order.commission_usd).toFixed(2) + " (" +
      Math.round(Number(order.commission_usd) * 160).toLocaleString("en-US") +
      " ብር)";
    await notify(sql, Number(order.ref_user_id), "affiliate_commission",
      "💸 Affiliate commission earned",
      "Your referral bought " + title + " — you earned " + amt +
        ". The seller pays you directly — see Affiliate earnings in your profile.",
      order.listing_id, orderId);
    if (order.seller_user_id != null)
      await notify(sql, Number(order.seller_user_id), "affiliate_due",
        "💸 Affiliate commission due",
        "This sale came from a promoter — please pay them " + amt +
          " for " + title + " directly (Telebirr / CBE / USDT).",
        order.listing_id, orderId);
    else
      await notifyAdmin(sql, "affiliate_due",
        "💸 Affiliate commission due",
        "This sale came from a promoter — please pay them " + amt +
          " for " + title + " directly (Telebirr / CBE / USDT).",
        order.listing_id, orderId);
  }

  return res.status(200).json({ ok: true, order: publicOrder(updated[0]) });
}

async function listOrders(sql, req, res, user) {
  const mine = String((req.query && req.query.mine) || "");
  if (mine === "buyer") {
    const rows = await sql`
      SELECT o.id, o.listing_id, o.seller_user_id, o.ref_user_id, o.commission_usd, o.buyer_name, o.buyer_phone,
        o.message, o.status, o.created_at,
        l.title AS listing_title, l.price_usd, l.seller_name,
        (o.seller_user_id IS NULL OR COALESCE(su.is_verified_seller, false)) AS seller_verified,
        COALESCE(bu.is_verified_seller, false) AS buyer_verified
      FROM orders o LEFT JOIN listings l ON l.id = o.listing_id
      LEFT JOIN users su ON su.id = o.seller_user_id
      LEFT JOIN users bu ON bu.id = o.buyer_user_id
      WHERE o.buyer_user_id = ${user.id}
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT 100`;
    return res.status(200).json({ orders: rows.map(publicOrder) });
  }
  if (mine === "seller") {
    const admin = isAdmin(user);
    const rows = await sql`
      SELECT o.id, o.listing_id, o.seller_user_id, o.ref_user_id, o.commission_usd, o.buyer_name, o.buyer_phone,
        o.message, o.status, o.created_at,
        l.title AS listing_title, l.price_usd, l.seller_name,
        (o.seller_user_id IS NULL OR COALESCE(su.is_verified_seller, false)) AS seller_verified,
        COALESCE(bu.is_verified_seller, false) AS buyer_verified
      FROM orders o LEFT JOIN listings l ON l.id = o.listing_id
      LEFT JOIN users su ON su.id = o.seller_user_id
      LEFT JOIN users bu ON bu.id = o.buyer_user_id
      WHERE o.seller_user_id = ${user.id}
         OR (${admin} AND o.seller_user_id IS NULL)
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT 100`;
    return res.status(200).json({ orders: rows.map(publicOrder) });
  }
  return fail(res, 400, "Use ?mine=buyer or ?mine=seller.");
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store"); /* personalized data — never cached */
  const sql = getSql();
  if (!sql) return fail(res, 503, "Ordering opens soon — the CodeMen database is being connected.");
  if (req.method !== "POST" && req.method !== "GET") {
    res.setHeader("Allow", "GET, POST");
    return fail(res, 405, "Method not allowed.");
  }
  try {
    await ensureSchema(sql);
    const user = await getSessionUser(sql, req);
    if (!user)
      return fail(res, 401, req.method === "POST" && !(req.body && req.body.action)
        ? "Continue with Google to buy on CodeMen."
        : "Continue with Google to continue.");
    if (req.method === "GET") return await listOrders(sql, req, res, user);
    if (req.body && req.body.action) return await decideOrder(sql, req, res, user);
    return await createOrder(sql, req, res, user);
  } catch (err) {
    console.error("/api/orders failed:", err);
    return fail(res, 503, "Something went wrong. Please try again or contact us on Telegram @kedres.");
  }
};
