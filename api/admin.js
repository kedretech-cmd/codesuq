/* /api/admin — CodeMen admin dashboard API (codemen.cv/admin).
   Bearer session required; ONLY the KEDRE TECH admin
   (kedretech@gmail.com) gets in — 401 guest, 403 everyone else.

   GET  ?view=stats          counts, approved revenue, orders last
                             7 days, listings by category, recent
                             orders + users
   GET  ?view=verifications  seller ID review queue WITH private
                             ID/selfie images (admin-only, same as
                             GET /api/verify?admin=pending; decisions
                             still go through POST /api/verify)
   GET  ?view=orders         all orders, newest first (limit 100)
   GET  ?view=listings       all listings, newest first (limit 100)
   GET  ?view=users          all users + activity counts (limit 100)
   GET  ?view=reports        listing reports, newest first (limit 100)
   GET  ?view=boosts         boost (paid pin) requests
   GET  ?view=community      recent posts + comments + active stories
                             + groups for moderation
   POST { action:"approve_order"|"reject_order", order_id }
                             admin override on ANY order (sales +1
                             on pending -> approved, buyer notified)
   POST { action:"delete_listing", listing_id }
   POST { action:"pin"|"unpin", id }
                             paid promotion: pinned listings always
                             sort above everything, even new ones;
                             seller notified when pinned
   POST { action:"boost_approve"|"boost_reject", boost_id }
                             approve pins the listing + notifies seller
   POST { action:"set_verified", user_id, verified }
                             flip users.is_verified_seller (+ the
                             verification row status if one exists),
                             user notified
   POST { action:"delete_post", post_id }
   POST { action:"delete_comment", comment_id }
   POST { action:"delete_story", story_id }
   POST { action:"delete_group", group_id }
                             community moderation (hard delete;
                             likes/comments/votes/members cascade)

   All SQL parameterized. Without DATABASE_URL every route 503s. */
const db = require("./_db");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

function intId(v) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/* Payment method chosen by the buyer is stored as a "[Telebirr] ..."
   prefix on the order message (see api/orders.js); fall back to the
   seller's listing payment method. */
function orderPaymentMethod(r) {
  const m = /^\[([^\]]+)\]/.exec(String(r.message || ""));
  if (m) return m[1];
  return r.listing_payment_method || null;
}

function adminOrder(r) {
  return {
    id: Number(r.id),
    listing_id: r.listing_id == null ? null : Number(r.listing_id),
    listing_title: r.listing_title || null,
    price_usd: r.price_usd == null ? null : Number(r.price_usd),
    buyer_name: r.buyer_name || null,
    buyer_phone: r.buyer_phone || null,
    buyer_email: r.buyer_email || null,
    buyer_account_name: r.buyer_account_name || null,
    seller_name: r.seller_name || null,
    seller_email: r.seller_email || null,
    ref_user_id: r.ref_user_id == null ? null : Number(r.ref_user_id),
    ref_name: r.ref_name || null,
    ref_username: r.ref_username || null,
    ref_email: r.ref_email || null,
    commission_usd: r.commission_usd == null ? null : Number(r.commission_usd),
    payment_method: orderPaymentMethod(r),
    message: String(r.message || "").replace(/^\[[^\]]+\]\s*/, ""),
    status: r.status,
    created_at: r.created_at || null
  };
}

function adminUser(r) {
  return {
    id: Number(r.id),
    name: r.name || "",
    email: r.email,
    picture: r.picture || null,
    is_verified_seller: !!r.is_verified_seller,
    username: r.username || null,
    listings_count: r.listings_count == null ? null : Number(r.listings_count),
    orders_count: r.orders_count == null ? null : Number(r.orders_count),
    followers_count: r.followers_count == null ? null : Number(r.followers_count),
    following_count: r.following_count == null ? null : Number(r.following_count),
    posts_count: r.posts_count == null ? null : Number(r.posts_count),
    sales_count: r.sales_count == null ? null : Number(r.sales_count),
    created_at: r.created_at || null
  };
}

async function viewStats(sql, res) {
  const [counts, revenue, days, categories, recentOrders, recentUsers, growth] =
    await Promise.all([
      sql`/*admin:counts*/
        SELECT
          (SELECT COUNT(*)::int FROM users) AS users,
          (SELECT COUNT(*)::int FROM users WHERE is_verified_seller) AS verified_sellers,
          (SELECT COUNT(*)::int FROM listings WHERE deleted_at IS NULL) AS listings,
          (SELECT COUNT(*)::int FROM listings WHERE deleted_at IS NULL AND status = 'live') AS listings_live,
          (SELECT COUNT(*)::int FROM listings WHERE deleted_at IS NULL AND status = 'draft') AS listings_draft,
          (SELECT COUNT(*)::int FROM listings WHERE deleted_at IS NULL AND status = 'archived') AS listings_archived,
          (SELECT COUNT(*)::int FROM listings WHERE deleted_at IS NULL AND pinned) AS listings_pinned,
          (SELECT COALESCE(SUM(views), 0)::int FROM listings WHERE deleted_at IS NULL) AS listing_views,
          (SELECT COUNT(*)::int FROM orders) AS orders_total,
          (SELECT COUNT(*)::int FROM orders WHERE status = 'pending') AS orders_pending,
          (SELECT COUNT(*)::int FROM orders WHERE status = 'approved') AS orders_approved,
          (SELECT COUNT(*)::int FROM orders WHERE status = 'rejected') AS orders_rejected,
          (SELECT COUNT(*)::int FROM seller_verifications WHERE status = 'pending') AS verifications_pending,
          (SELECT COUNT(*)::int FROM reports) AS reports,
          (SELECT COUNT(*)::int FROM boost_requests WHERE status = 'pending') AS boosts_pending,
          (SELECT COUNT(*)::int FROM posts) AS posts,
          (SELECT COUNT(*)::int FROM post_comments) AS post_comments,
          (SELECT COUNT(*)::int FROM post_likes) AS post_likes,
          (SELECT COALESCE(SUM(views), 0)::int FROM posts) AS post_views,
          (SELECT COUNT(*)::int FROM messages) AS messages,
          (SELECT COUNT(*)::int FROM stories WHERE expires_at > now()) AS stories_active,
          (SELECT COUNT(*)::int FROM groups) AS groups,
          (SELECT COUNT(*)::int FROM group_members) AS group_members,
          (SELECT COUNT(*)::int FROM follows) AS follows,
          (SELECT COUNT(*)::int FROM favorites) AS favorites,
          (SELECT COUNT(*)::int FROM reviews) AS reviews,
          (SELECT AVG(rating) FROM reviews) AS reviews_avg`,
      sql`/*admin:revenue*/
        SELECT COALESCE(SUM(l.price_usd), 0) AS revenue_usd
        FROM orders o JOIN listings l ON l.id = o.listing_id
        WHERE o.status = 'approved'`,
      sql`/*admin:days*/
        SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
               COUNT(o.id)::int AS orders
        FROM generate_series(
               date_trunc('day', now()) - interval '6 days',
               date_trunc('day', now()), interval '1 day') AS d(day)
        LEFT JOIN orders o
          ON date_trunc('day', o.created_at) = d.day
        GROUP BY d.day ORDER BY d.day`,
      sql`/*admin:categories*/
        SELECT category, COUNT(*)::int AS n
        FROM listings WHERE deleted_at IS NULL GROUP BY category ORDER BY n DESC, category`,
      sql`/*admin:recent_orders*/
        SELECT o.id, o.listing_id, o.buyer_name, o.buyer_phone, o.message,
               o.status, o.created_at, o.ref_user_id, o.commission_usd,
               l.title AS listing_title, l.price_usd, l.seller_name,
               l.payment_method AS listing_payment_method,
               bu.email AS buyer_email, bu.name AS buyer_account_name,
               su.email AS seller_email,
               ru.name AS ref_name, ru.username AS ref_username,
               ru.email AS ref_email
        FROM orders o
        LEFT JOIN listings l ON l.id = o.listing_id
        LEFT JOIN users bu ON bu.id = o.buyer_user_id
        LEFT JOIN users su ON su.id = o.seller_user_id
        LEFT JOIN users ru ON ru.id = o.ref_user_id
        ORDER BY o.created_at DESC, o.id DESC LIMIT 10`,
      sql`/*admin:recent_users*/
        SELECT u.id, u.name, u.username, u.email, u.picture,
               u.is_verified_seller, u.created_at,
               (SELECT COUNT(*)::int FROM follows f WHERE f.seller_id = u.id) AS followers_count,
               (SELECT COUNT(*)::int FROM listings l WHERE l.user_id = u.id AND l.deleted_at IS NULL) AS listings_count
        FROM users u ORDER BY u.created_at DESC, u.id DESC LIMIT 10`,
      sql`/*admin:growth_7_days*/
        SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
               (SELECT COUNT(*)::int FROM users u
                 WHERE date_trunc('day', u.created_at) = d.day) AS users,
               (SELECT COUNT(*)::int FROM listings l
                 WHERE date_trunc('day', l.created_at) = d.day
                   AND l.deleted_at IS NULL) AS listings,
               (SELECT COUNT(*)::int FROM posts p
                 WHERE date_trunc('day', p.created_at) = d.day) AS posts
        FROM generate_series(
               date_trunc('day', now()) - interval '6 days',
               date_trunc('day', now()), interval '1 day') AS d(day)
        ORDER BY d.day`
    ]);

  const c = counts[0] || {};
  return res.status(200).json({
    stats: {
      users: Number(c.users || 0),
      verified_sellers: Number(c.verified_sellers || 0),
      listings: Number(c.listings || 0),
      listings_live: Number(c.listings_live || 0),
      listings_draft: Number(c.listings_draft || 0),
      listings_archived: Number(c.listings_archived || 0),
      listings_pinned: Number(c.listings_pinned || 0),
      listing_views: Number(c.listing_views || 0),
      orders_total: Number(c.orders_total || 0),
      orders_pending: Number(c.orders_pending || 0),
      orders_approved: Number(c.orders_approved || 0),
      orders_rejected: Number(c.orders_rejected || 0),
      verifications_pending: Number(c.verifications_pending || 0),
      reports: Number(c.reports || 0),
      boosts_pending: Number(c.boosts_pending || 0),
      posts: Number(c.posts || 0),
      post_comments: Number(c.post_comments || 0),
      post_likes: Number(c.post_likes || 0),
      post_views: Number(c.post_views || 0),
      messages: Number(c.messages || 0),
      stories_active: Number(c.stories_active || 0),
      groups: Number(c.groups || 0),
      group_members: Number(c.group_members || 0),
      follows: Number(c.follows || 0),
      favorites: Number(c.favorites || 0),
      reviews: Number(c.reviews || 0),
      reviews_avg: c.reviews_avg == null ? null
        : Math.round(Number(c.reviews_avg) * 10) / 10,
      revenue_usd: Number((revenue[0] || {}).revenue_usd || 0)
    },
    orders_7_days: days.map((r) => ({ day: r.day, orders: Number(r.orders || 0) })),
    growth_7_days: growth.map((r) => ({
      day: r.day,
      users: Number(r.users || 0),
      listings: Number(r.listings || 0),
      posts: Number(r.posts || 0)
    })),
    listings_by_category: categories.map((r) => ({
      category: r.category, count: Number(r.n || 0)
    })),
    recent_orders: recentOrders.map(adminOrder),
    recent_users: recentUsers.map(adminUser)
  });
}

async function viewVerifications(sql, res) {
  const rows = await sql`/*admin:verifications*/
    SELECT v.user_id, v.id_image, v.id_back_image, v.selfie_image,
           v.status, v.note,
           v.created_at, v.reviewed_at,
           u.name AS user_name, u.email AS user_email, u.picture AS user_picture
    FROM seller_verifications v
    JOIN users u ON u.id = v.user_id
    ORDER BY (v.status = 'pending') DESC,
             COALESCE(v.reviewed_at, v.created_at) DESC
    LIMIT 100`;
  return res.status(200).json({
    applications: rows.map((r) => ({
      user_id: Number(r.user_id),
      name: r.user_name || "", email: r.user_email,
      picture: r.user_picture || null,
      id_image: r.id_image, id_back_image: r.id_back_image || null,
      selfie_image: r.selfie_image,
      status: r.status, note: r.note || "",
      created_at: r.created_at, reviewed_at: r.reviewed_at || null
    }))
  });
}

async function viewOrders(sql, res) {
  const rows = await sql`/*admin:orders*/
    SELECT o.id, o.listing_id, o.buyer_name, o.buyer_phone, o.message,
           o.status, o.created_at, o.ref_user_id, o.commission_usd,
           l.title AS listing_title, l.price_usd, l.seller_name,
           l.payment_method AS listing_payment_method,
           bu.email AS buyer_email, bu.name AS buyer_account_name,
           su.email AS seller_email,
           ru.name AS ref_name, ru.username AS ref_username,
           ru.email AS ref_email
    FROM orders o
    LEFT JOIN listings l ON l.id = o.listing_id
    LEFT JOIN users bu ON bu.id = o.buyer_user_id
    LEFT JOIN users su ON su.id = o.seller_user_id
    LEFT JOIN users ru ON ru.id = o.ref_user_id
    ORDER BY o.created_at DESC, o.id DESC LIMIT 100`;
  return res.status(200).json({ orders: rows.map(adminOrder) });
}

async function viewListings(sql, res) {
  const rows = await sql`/*admin:listings*/
    SELECT l.id, l.title, l.category, l.price_usd, l.seller_name,
           l.pinned, l.sales, l.views, l.zip_name, l.zip_size, l.created_at, l.user_id,
           l.tags, l.compare_at_usd, l.commission_pct, l.status,
           u.email AS seller_email, u.username AS seller_username,
           u.is_verified_seller AS seller_verified,
           rv.avg_rating, rv.review_count
    FROM listings l
    LEFT JOIN users u ON u.id = l.user_id
    LEFT JOIN (
      SELECT listing_id, AVG(rating) AS avg_rating,
             COUNT(*)::int AS review_count
      FROM reviews GROUP BY listing_id
    ) rv ON rv.listing_id = l.id
    WHERE l.deleted_at IS NULL
    ORDER BY l.pinned DESC, l.created_at DESC, l.id DESC LIMIT 100`;
  return res.status(200).json({
    listings: rows.map((r) => ({
      id: Number(r.id),
      title: r.title,
      category: r.category,
      price_usd: Number(r.price_usd),
      seller_name: r.seller_name || null,
      seller_email: r.seller_email || null,
      seller_verified: r.user_id == null ? true : !!r.seller_verified,
      seller_username: r.seller_username || null,
      tags: String(r.tags || "").split(",").map((x) => x.trim()).filter(Boolean),
      compare_at_usd: r.compare_at_usd == null ? null : Number(r.compare_at_usd),
      commission_pct: r.commission_pct == null ? 0 : Number(r.commission_pct),
      status: r.status || "live",
      pinned: !!r.pinned,
      sales: Number(r.sales || 0),
      views: Number(r.views || 0),
      avg_rating: r.avg_rating == null ? null
        : Math.round(Number(r.avg_rating) * 10) / 10,
      review_count: Number(r.review_count || 0),
      zip_name: r.zip_name || null,
      zip_size: r.zip_size == null ? null : Number(r.zip_size),
      created_at: r.created_at || null
    }))
  });
}

async function viewUsers(sql, res) {
  const rows = await sql`/*admin:users*/
    SELECT u.id, u.name, u.username, u.email, u.picture, u.is_verified_seller,
           u.created_at,
           (SELECT COUNT(*)::int FROM listings l WHERE l.user_id = u.id AND l.deleted_at IS NULL) AS listings_count,
           (SELECT COUNT(*)::int FROM orders o WHERE o.buyer_user_id = u.id) AS orders_count,
           (SELECT COUNT(*)::int FROM follows f WHERE f.seller_id = u.id) AS followers_count,
           (SELECT COUNT(*)::int FROM follows f WHERE f.follower_id = u.id) AS following_count,
           (SELECT COUNT(*)::int FROM posts p WHERE p.user_id = u.id) AS posts_count,
           (SELECT COUNT(*)::int FROM orders o WHERE o.seller_user_id = u.id AND o.status = 'approved') AS sales_count
    FROM users u
    ORDER BY u.created_at DESC, u.id DESC LIMIT 100`;
  return res.status(200).json({ users: rows.map(adminUser) });
}

/* Listing reports (phase 3 stage A: API + table; dashboard UI later). */
async function viewReports(sql, res) {
  const rows = await sql`/*admin:reports*/
    SELECT r.id, r.listing_id, r.reporter_id, r.reason, r.created_at,
           l.title AS listing_title, l.status AS listing_status,
           l.seller_name, su.username AS seller_username,
           ru.name AS reporter_name, ru.username AS reporter_username,
           ru.email AS reporter_email
    FROM reports r
    LEFT JOIN listings l ON l.id = r.listing_id
    LEFT JOIN users su ON su.id = l.user_id
    LEFT JOIN users ru ON ru.id = r.reporter_id
    ORDER BY r.created_at DESC, r.id DESC LIMIT 100`;
  return res.status(200).json({
    reports: rows.map((r) => ({
      id: Number(r.id),
      listing_id: Number(r.listing_id),
      listing_title: r.listing_title || null,
      listing_status: r.listing_status || null,
      seller_name: r.seller_name || null,
      seller_username: r.seller_username || null,
      reporter_id: Number(r.reporter_id),
      reporter_name: r.reporter_name || null,
      reporter_username: r.reporter_username || null,
      reporter_email: r.reporter_email || null,
      reason: r.reason || "",
      created_at: r.created_at || null
    }))
  });
}

/* Community moderation: recent posts/comments, active stories and
   groups. Locked post bodies are shown to admin in full here (admin
   must be able to moderate them); this payload is admin-only. */
async function viewCommunity(sql, res) {
  const [posts, comments, stories, groups] = await Promise.all([
    sql`/*admin:community_posts*/
      SELECT p.id, p.user_id, p.body, p.image, p.poll_options, p.locked,
             p.price_usd, p.views, p.created_at, p.listing_id, p.group_id,
             u.name AS author_name, u.username AS author_username,
             u.picture AS author_picture,
             u.is_verified_seller AS author_verified,
             l.title AS listing_title, g.name AS group_name,
             (SELECT COUNT(*)::int FROM post_likes pl WHERE pl.post_id = p.id) AS likes_count,
             (SELECT COUNT(*)::int FROM post_comments pc WHERE pc.post_id = p.id) AS comments_count
      FROM posts p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN listings l ON l.id = p.listing_id
      LEFT JOIN groups g ON g.id = p.group_id
      ORDER BY p.created_at DESC, p.id DESC LIMIT 100`,
    sql`/*admin:community_comments*/
      SELECT pc.id, pc.post_id, pc.user_id, pc.body, pc.created_at,
             u.name AS author_name, u.username AS author_username,
             u.picture AS author_picture
      FROM post_comments pc
      JOIN users u ON u.id = pc.user_id
      ORDER BY pc.created_at DESC, pc.id DESC LIMIT 100`,
    sql`/*admin:community_stories*/
      SELECT s.id, s.user_id, s.text, s.image, s.created_at, s.expires_at,
             u.name AS author_name, u.username AS author_username,
             u.picture AS author_picture,
             (SELECT COUNT(*)::int FROM story_views sv WHERE sv.story_id = s.id) AS views_count
      FROM stories s
      JOIN users u ON u.id = s.user_id
      WHERE s.expires_at > now()
      ORDER BY s.created_at DESC, s.id DESC LIMIT 100`,
    sql`/*admin:community_groups*/
      SELECT g.id, g.name, g.description, g.emoji, g.color,
             g.creator_id, g.created_at,
             u.name AS creator_name, u.username AS creator_username,
             (SELECT COUNT(*)::int FROM group_members gm WHERE gm.group_id = g.id) AS members_count,
             (SELECT COUNT(*)::int FROM posts p WHERE p.group_id = g.id) AS posts_count
      FROM groups g
      JOIN users u ON u.id = g.creator_id
      ORDER BY members_count DESC, g.created_at DESC, g.id DESC LIMIT 100`
  ]);
  return res.status(200).json({
    posts: posts.map((r) => ({
      id: Number(r.id), user_id: Number(r.user_id),
      body: r.body || "", has_image: !!r.image,
      has_poll: !!r.poll_options, locked: !!r.locked,
      price_usd: r.price_usd == null ? null : Number(r.price_usd),
      views: Number(r.views || 0),
      likes_count: Number(r.likes_count || 0),
      comments_count: Number(r.comments_count || 0),
      listing_id: r.listing_id == null ? null : Number(r.listing_id),
      listing_title: r.listing_title || null,
      group_id: r.group_id == null ? null : Number(r.group_id),
      group_name: r.group_name || null,
      author_name: r.author_name || null,
      author_username: r.author_username || null,
      author_picture: r.author_picture || null,
      author_verified: !!r.author_verified,
      created_at: r.created_at || null
    })),
    comments: comments.map((r) => ({
      id: Number(r.id), post_id: Number(r.post_id),
      user_id: Number(r.user_id), body: r.body || "",
      author_name: r.author_name || null,
      author_username: r.author_username || null,
      author_picture: r.author_picture || null,
      created_at: r.created_at || null
    })),
    stories: stories.map((r) => ({
      id: Number(r.id), user_id: Number(r.user_id),
      text: r.text || "", has_image: !!r.image,
      views_count: Number(r.views_count || 0),
      author_name: r.author_name || null,
      author_username: r.author_username || null,
      author_picture: r.author_picture || null,
      created_at: r.created_at || null,
      expires_at: r.expires_at || null
    })),
    groups: groups.map((r) => ({
      id: Number(r.id), name: r.name,
      description: r.description || "",
      emoji: r.emoji || "🌍", color: r.color || null,
      creator_id: Number(r.creator_id),
      creator_name: r.creator_name || null,
      creator_username: r.creator_username || null,
      members_count: Number(r.members_count || 0),
      posts_count: Number(r.posts_count || 0),
      created_at: r.created_at || null
    }))
  });
}

/* Community moderation deletes. Hard delete is correct here: FK
   cascades remove likes/comments/votes/story views/members, and
   group posts survive with group_id set NULL (schema ON DELETE). */
const MODERATION_DELETES = {
  delete_post: { key: "post_id", label: "post" },
  delete_comment: { key: "comment_id", label: "comment" },
  delete_story: { key: "story_id", label: "story" },
  delete_group: { key: "group_id", label: "group" }
};
async function deleteCommunityItem(sql, res, body) {
  const cfg = MODERATION_DELETES[body.action];
  const id = intId(body[cfg.key] != null ? body[cfg.key] : body.id);
  if (!id) return fail(res, 400, "A valid " + cfg.key + " is required.");
  let deleted;
  if (body.action === "delete_post")
    deleted = await sql`/*admin:delete_post*/
      DELETE FROM posts WHERE id = ${id} RETURNING id`;
  else if (body.action === "delete_comment")
    deleted = await sql`/*admin:delete_comment*/
      DELETE FROM post_comments WHERE id = ${id} RETURNING id`;
  else if (body.action === "delete_story")
    deleted = await sql`/*admin:delete_story*/
      DELETE FROM stories WHERE id = ${id} RETURNING id`;
  else
    deleted = await sql`/*admin:delete_group*/
      DELETE FROM groups WHERE id = ${id} RETURNING id`;
  if (!deleted.length)
    return fail(res, 404, "That " + cfg.label + " no longer exists.");
  return res.status(200).json({ ok: true, id, deleted: cfg.label });
}

/* Admin override: decide ANY order, whoever the seller is. Only a
   pending order can change state; approving adds 1 sale. Idempotent
   when the order already has the target status. */
async function decideOrder(sql, res, body) {
  const orderId = intId(body.order_id);
  const target = body.action === "approve_order" ? "approved" : "rejected";
  if (!orderId) return fail(res, 400, "A valid order_id is required.");

  const found = await sql`/*admin:order_fetch*/
    SELECT id, listing_id, buyer_user_id, seller_user_id, status, ref_user_id, commission_usd FROM orders WHERE id = ${orderId}`;
  if (!found.length) return fail(res, 404, "That order no longer exists.");
  const order = found[0];

  if (order.status === target)
    return res.status(200).json({ ok: true, order_id: orderId, status: target });
  if (order.status !== "pending")
    return fail(res, 409, "This order was already " + order.status + ".");

  const updated = await sql`/*admin:order_update*/
    UPDATE orders SET status = ${target}
    WHERE id = ${orderId} AND status = 'pending'
    RETURNING id, status`;
  if (!updated.length)
    return fail(res, 409, "This order was already decided.");

  if (target === "approved" && order.listing_id != null)
    await sql`/*admin:sales*/
      UPDATE listings SET sales = sales + 1 WHERE id = ${order.listing_id}`;

  if (order.buyer_user_id != null) {
    let listingTitle = "your order";
    if (order.listing_id != null) {
      const lrows = await sql`/*admin:order_listing*/
        SELECT title FROM listings WHERE id = ${order.listing_id}`;
      if (lrows.length) listingTitle = "\"" + lrows[0].title + "\"";
    }
    if (target === "approved") {
      await db.notify(sql, Number(order.buyer_user_id), "order_approved",
        "✅ Order approved",
        "Your order for " + listingTitle +
          " was approved — download your code from My purchases.",
        order.listing_id, orderId);
    } else {
      await db.notify(sql, Number(order.buyer_user_id), "order_rejected",
        "❌ Order rejected",
        "Your order for " + listingTitle +
          " was rejected. If you already paid, contact @kedres with your screenshot.",
        order.listing_id, orderId);
    }
  }
  /* Affiliate commission earned (admin approval path): notify the
     referrer + seller — seller pays the referrer directly. */
  if (target === "approved" && order.ref_user_id != null &&
      Number(order.commission_usd) > 0) {
    let title = "a listing";
    if (order.listing_id != null) {
      const lrows = await sql`/*admin:order_listing2*/
        SELECT title FROM listings WHERE id = ${order.listing_id}`;
      if (lrows.length) title = "\"" + lrows[0].title + "\"";
    }
    const amt = "$" + Number(order.commission_usd).toFixed(2) + " (" +
      Math.round(Number(order.commission_usd) * 160).toLocaleString("en-US") +
      " ብር)";
    await db.notify(sql, Number(order.ref_user_id), "affiliate_commission",
      "💸 Affiliate commission earned",
      "Your referral bought " + title + " — you earned " + amt +
        ". The seller pays you directly.",
      order.listing_id, orderId);
    if (order.seller_user_id != null)
      await db.notify(sql, Number(order.seller_user_id), "affiliate_due",
        "💸 Affiliate commission due",
        "This sale came from a promoter — please pay them " + amt +
          " for " + title + " directly (Telebirr / CBE / USDT).",
        order.listing_id, orderId);
  }
  return res.status(200).json({ ok: true, order_id: orderId, status: target });
}

async function deleteListing(sql, res, body) {
  const listingId = intId(body.listing_id);
  if (!listingId) return fail(res, 400, "A valid listing_id is required.");
  /* Soft delete: row + ZIP stay so approved buyers keep downloads. */
  const deleted = await sql`/*admin:delete_listing*/
    UPDATE listings SET deleted_at = now()
    WHERE id = ${listingId} AND deleted_at IS NULL RETURNING id`;
  if (!deleted.length) return fail(res, 404, "That listing no longer exists.");
  return res.status(200).json({ ok: true, listing_id: listingId });
}

/* Paid pin: admin pins a listing after the seller pays for promotion.
   Pinned listings always appear above everything else in the
   marketplace and on the home page, even newer products. */
async function setPinned(sql, res, body) {
  const listingId = intId(body.id != null ? body.id : body.listing_id);
  if (!listingId) return fail(res, 400, "A valid listing id is required.");
  const pinned = body.action === "pin";
  const updated = await sql`/*admin:set_pinned*/
    UPDATE listings SET pinned = ${pinned}
    WHERE id = ${listingId} AND deleted_at IS NULL
    RETURNING id, title, user_id, pinned`;
  if (!updated.length) return fail(res, 404, "That listing no longer exists.");
  const row = updated[0];
  if (pinned && row.user_id != null) {
    await db.notify(sql, Number(row.user_id), "listing_pinned",
      "📌 Your listing is pinned on top",
      "\"" + row.title + "\" is now pinned above all other listings on CodeMen. Thank you!",
      listingId, null);
  }
  return res.status(200).json({ ok: true, id: listingId, pinned: !!row.pinned });
}

async function setVerified(sql, res, body) {
  const userId = intId(body.user_id);
  if (!userId) return fail(res, 400, "A valid user_id is required.");
  if (typeof body.verified !== "boolean")
    return fail(res, 400, "verified must be true or false.");
  const verified = body.verified;

  const found = await sql`/*admin:user_fetch*/
    SELECT id, email FROM users WHERE id = ${userId}`;
  if (!found.length) return fail(res, 404, "That user no longer exists.");

  await sql`/*admin:set_verified_user*/
    UPDATE users SET is_verified_seller = ${verified} WHERE id = ${userId}`;
  /* Keep the verification application row in sync when one exists. */
  await sql`/*admin:set_verified_row*/
    UPDATE seller_verifications
    SET status = ${verified ? "approved" : "rejected"}, reviewed_at = now()
    WHERE user_id = ${userId}`;

  if (verified) {
    await db.notify(sql, userId, "verification_approved",
      "✅ You're a Verified Seller",
      "KEDRE TECH verified your seller account — you can now publish listings with the ✓ Verified badge.",
      null, null);
  } else {
    await db.notify(sql, userId, "verification_rejected",
      "Seller verification removed",
      "Your Verified Seller status was removed by KEDRE TECH. Contact @kedres if you think this is a mistake.",
      null, null);
  }
  return res.status(200).json({ ok: true, user_id: userId, verified });
}

/* Boost requests: approve = pin the listing on top + notify seller;
   reject = notify seller. Price is confirmed in chat beforehand. */
async function viewBoosts(sql, res) {
  const rows = await sql`/*admin:boosts*/
    SELECT b.id, b.listing_id, b.user_id, b.status, b.created_at,
           b.reviewed_at, l.title AS listing_title, l.price_usd,
           l.pinned, l.status AS listing_status,
           u.name AS user_name, u.username, u.email AS user_email
    FROM boost_requests b
    LEFT JOIN listings l ON l.id = b.listing_id
    JOIN users u ON u.id = b.user_id
    ORDER BY (b.status = 'pending') DESC, b.created_at DESC, b.id DESC
    LIMIT 100`;
  return res.status(200).json({
    boost_requests: rows.map((r) => ({
      id: Number(r.id), listing_id: Number(r.listing_id),
      listing_title: r.listing_title || null,
      price_usd: r.price_usd == null ? null : Number(r.price_usd),
      pinned: !!r.pinned, listing_status: r.listing_status || null,
      user_id: Number(r.user_id), user_name: r.user_name || null,
      username: r.username || null, user_email: r.user_email || null,
      status: r.status, created_at: r.created_at || null,
      reviewed_at: r.reviewed_at || null
    }))
  });
}

async function decideBoost(sql, res, body) {
  const id = intId(body.boost_id != null ? body.boost_id : body.id);
  const target = body.action === "boost_approve" ? "approved" : "rejected";
  if (!id) return fail(res, 400, "A valid boost_id is required.");
  const found = await sql`/*admin:boost_fetch*/
    SELECT b.id, b.listing_id, b.user_id, b.status, l.title AS listing_title
    FROM boost_requests b
    LEFT JOIN listings l ON l.id = b.listing_id
    WHERE b.id = ${id}`;
  if (!found.length) return fail(res, 404, "That boost request no longer exists.");
  const boost = found[0];
  if (boost.status === target)
    return res.status(200).json({ ok: true, boost_id: id, status: target });
  if (boost.status !== "pending")
    return fail(res, 409, "This boost request was already " + boost.status + ".");
  const updated = await sql`/*admin:boost_update*/
    UPDATE boost_requests SET status = ${target}, reviewed_at = now()
    WHERE id = ${id} AND status = 'pending'
    RETURNING id, status`;
  if (!updated.length)
    return fail(res, 409, "This boost request was already decided.");
  const title = boost.listing_title ? "\"" + boost.listing_title + "\"" : "your listing";
  if (target === "approved") {
    await sql`/*admin:boost_pin*/
      UPDATE listings SET pinned = true
      WHERE id = ${boost.listing_id} AND deleted_at IS NULL`;
    await db.notify(sql, Number(boost.user_id), "boost_approved",
      "🚀 Boost approved — pinned on top",
      title + " is now pinned above all other listings on CodeMen. Thank you!",
      Number(boost.listing_id), null);
  } else {
    await db.notify(sql, Number(boost.user_id), "boost_rejected",
      "Boost request not approved",
      "Your boost request for " + title +
        " was not approved. Message @kedres / Support to arrange a boost.",
      Number(boost.listing_id), null);
  }
  return res.status(200).json({
    ok: true, boost_id: id, status: target,
    listing_id: Number(boost.listing_id),
    pinned: target === "approved"
  });
}


module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store"); /* admin data — never cached */
  const sql = db.getSql();
  if (!sql) return fail(res, 503, "Admin opens soon — the CodeMen database is being connected.");
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return fail(res, 405, "Method not allowed.");
  }

  try {
    await db.ensureSchema(sql);
    const user = await db.getSessionUser(sql, req);
    if (!user) return fail(res, 401, "Continue with Google first.");
    if (!db.isAdmin(user)) return fail(res, 403, "Admin only — this dashboard is for KEDRE TECH.");

    if (req.method === "GET") {
      const view = String((req.query && req.query.view) || "stats");
      if (view === "stats") return await viewStats(sql, res);
      if (view === "verifications") return await viewVerifications(sql, res);
      if (view === "orders") return await viewOrders(sql, res);
      if (view === "listings") return await viewListings(sql, res);
      if (view === "users") return await viewUsers(sql, res);
      if (view === "reports") return await viewReports(sql, res);
      if (view === "boosts") return await viewBoosts(sql, res);
      if (view === "community") return await viewCommunity(sql, res);
      return fail(res, 400, "Unknown view. Use stats, verifications, orders, listings, users, reports, boosts or community.");
    }

    const body = req.body || {};
    if (body.action === "approve_order" || body.action === "reject_order")
      return await decideOrder(sql, res, body);
    if (body.action === "delete_listing")
      return await deleteListing(sql, res, body);
    if (body.action === "pin" || body.action === "unpin")
      return await setPinned(sql, res, body);
    if (body.action === "boost_approve" || body.action === "boost_reject")
      return await decideBoost(sql, res, body);
    if (body.action === "set_verified")
      return await setVerified(sql, res, body);
    if (MODERATION_DELETES[body.action])
      return await deleteCommunityItem(sql, res, body);
    return fail(res, 400, "Unknown action.");
  } catch (err) {
    console.error("/api/admin failed:", err && err.message);
    return fail(res, 503, "Admin request failed. Please try again.");
  }
};
