/* CodeMen Admin dashboard (codemen.cv/admin).
   Sign-in: Continue with Google (popup) -> POST /api/auth, session
   token shared with the main site via localStorage "codemen_session",
   so signing in on codemen.cv also opens this dashboard.
   Only kedretech@gmail.com is admin; everyone else sees Access denied.
   Data: GET /api/admin?view=... · verification decisions POST /api/verify. */
(function () {
  "use strict";

  var GOOGLE_CLIENT_ID =
    "1019173623124-u5dd66nrr0o420q5aso1unn2diq8aav9.apps.googleusercontent.com";
  var ADMIN_EMAIL = "kedretech@gmail.com";

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var token = null, me = null;
  try {
    token = localStorage.getItem("codemen_session") || null;
    me = JSON.parse(localStorage.getItem("codemen_user") || "null");
  } catch (e) {}

  var state = {
    view: "overview",
    stats: null, verifications: null, orders: null,
    listings: null, users: null,
    reports: null, boosts: null, community: null,
    filters: {
      verifications: { q: "", f: "pending" },
      orders: { q: "", f: "all" },
      listings: { q: "", f: "all" },
      users: { q: "", f: "all" },
      community: { q: "", f: "posts" }
    }
  };

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function money(usd) {
    if (usd == null) return "—";
    var n = Number(usd);
    return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 }) +
      " · " + Math.round(n * 160).toLocaleString("en-US") + " ብር";
  }
  function fmtSize(bytes) {
    if (bytes == null) return "—";
    var mb = Number(bytes) / (1024 * 1024);
    return mb >= 1 ? mb.toFixed(1) + " MB"
      : Math.max(1, Math.round(Number(bytes) / 1024)) + " KB";
  }
  function when(iso) {
    if (!iso) return "—";
    var d = new Date(iso), diff = Date.now() - d.getTime();
    var mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + "m ago";
    var hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + "h ago";
    var days = Math.floor(hrs / 24);
    if (days < 30) return days + "d ago";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function pill(status) {
    var icon = status === "approved" || status === "live" ? "✓ "
      : status === "pending" ? "⏳ "
      : status === "draft" ? "📝 "
      : status === "archived" ? "🗄 " : "✕ ";
    return '<span class="pill ' + esc(status) + '">' + icon + esc(status) + "</span>";
  }
  function avatar(user, cls) {
    if (user && user.picture)
      return '<img class="' + (cls || "avatar") + '" src="' + esc(user.picture) +
        '" alt="" referrerpolicy="no-referrer" loading="lazy">';
    return '<span class="' + (cls || "avatar") +
      '" style="display:grid;place-items:center;font-size:16px">👤</span>';
  }
  function emptyState(icon, text) {
    return '<div class="empty"><span class="empty-ico">' + icon + "</span>" +
      esc(text) + "</div>";
  }
  function skeletons(kind) {
    if (kind === "stats")
      return '<div class="skel-grid">' +
        '<div class="skel"></div><div class="skel"></div><div class="skel"></div>' +
        '<div class="skel"></div></div>';
    return '<div class="skel-rows"><div class="skel"></div><div class="skel"></div>' +
      '<div class="skel"></div></div>';
  }
  function toast(msg, kind) {
    var el = document.createElement("div");
    el.className = "toast" + (kind ? " " + kind : "");
    el.textContent = msg;
    $("#toasts").appendChild(el);
    setTimeout(function () { el.remove(); }, 4200);
  }

  /* Promise-based confirm dialog; optional note input (reject reason). */
  var confirmResolve = null;
  function confirmDialog(opts) {
    $("#confirmTitle").textContent = opts.title || "Are you sure?";
    $("#confirmBody").textContent = opts.body || "";
    $("#confirmOk").textContent = opts.okLabel || "Confirm";
    $("#confirmOk").className = "btn " + (opts.danger ? "btn-danger" : "btn-accent");
    var noteWrap = $("#confirmNoteWrap");
    if (opts.note) {
      noteWrap.classList.remove("hidden");
      $("#confirmNoteLabel").textContent = opts.noteLabel || "Note (optional)";
      $("#confirmNote").value = "";
    } else noteWrap.classList.add("hidden");
    $("#confirmModal").classList.remove("hidden");
    return new Promise(function (resolve) { confirmResolve = resolve; });
  }
  function closeConfirm(result) {
    $("#confirmModal").classList.add("hidden");
    if (confirmResolve) {
      confirmResolve(result ? { note: $("#confirmNote").value.trim() } : null);
      confirmResolve = null;
    }
  }
  $("#confirmOk").addEventListener("click", function () { closeConfirm(true); });
  $("#confirmCancel").addEventListener("click", function () { closeConfirm(false); });
  $("#confirmModal").addEventListener("click", function (e) {
    if (e.target === this) closeConfirm(false);
  });

  /* ---------- API ---------- */
  function api(path, opts) {
    opts = opts || {};
    var headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    return fetch(path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var err = new Error(data.error || ("Request failed (" + r.status + ")"));
          err.status = r.status;
          throw err;
        }
        return data;
      });
    });
  }
  function handleApiError(err, what) {
    if (err.status === 401) { showGate("login"); toast("Session expired — sign in again.", "err"); }
    else if (err.status === 403) showGate("denied");
    else toast((what || "Something went wrong") + ": " + err.message, "err");
  }

  /* ---------- gate / auth ---------- */
  function showGate(which) {
    $("#gate").classList.remove("hidden");
    $("#shell").classList.add("hidden");
    $("#gateLoading").classList.toggle("hidden", which !== "loading");
    $("#gateLogin").classList.toggle("hidden", which !== "login");
    $("#gateDenied").classList.toggle("hidden", which !== "denied");
    if (which === "denied" && me) $("#deniedEmail").textContent = me.email || "";
    if (which === "login") initGoogle();
  }
  function saveSession(t, user) {
    token = t; me = user;
    try {
      localStorage.setItem("codemen_session", t);
      localStorage.setItem("codemen_user", JSON.stringify(user));
    } catch (e) {}
  }
  function clearSession() {
    token = null; me = null;
    try {
      localStorage.removeItem("codemen_session");
      localStorage.removeItem("codemen_user");
    } catch (e) {}
  }
  function signOut() {
    var done = function () { clearSession(); showGate("login"); };
    if (!token) return done();
    api("/api/auth", { method: "DELETE" }).then(done, done);
  }
  $("#signOutBtn").addEventListener("click", signOut);
  $("#deniedSignOut").addEventListener("click", signOut);

  function enterDashboard() {
    $("#gate").classList.add("hidden");
    $("#shell").classList.remove("hidden");
    $("#adminName").textContent = me.name || "Admin";
    $("#adminEmail").textContent = me.email || "";
    var img = $("#adminAvatar");
    if (me.picture) { img.src = me.picture; img.style.display = ""; }
    else img.style.display = "none";
    loadView(state.view, true);
  }

  function checkSession() {
    if (!token) { showGate("login"); return; }
    showGate("loading");
    api("/api/auth").then(function (data) {
      me = data.user;
      try { localStorage.setItem("codemen_user", JSON.stringify(me)); } catch (e) {}
      if (String(me.email || "").toLowerCase() === ADMIN_EMAIL) enterDashboard();
      else showGate("denied");
    }).catch(function (err) {
      if (err.status === 401) { clearSession(); showGate("login"); }
      else { showGate("login"); toast(err.message, "err"); }
    });
  }

  var googleReady = false;
  function initGoogle() {
    if (googleReady) return;
    var tries = 0;
    var wait = setInterval(function () {
      tries++;
      if (window.google && google.accounts && google.accounts.id) {
        clearInterval(wait);
        googleReady = true;
        /* Popup flow here: the redirect flow returns to the home page,
           the dashboard needs the credential in-page. */
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: onGoogleCredential
        });
        google.accounts.id.renderButton($("#googleBtn"), {
          theme: "filled_black", text: "continue_with",
          shape: "pill", size: "large", width: 300
        });
      } else if (tries > 60) {
        clearInterval(wait);
        $("#gateHint").innerHTML =
          "Google sign-in could not load. Check your connection, or " +
          '<a href="/" target="_blank" rel="noopener">sign in on codemen.cv</a> ' +
          "and come back — the same session opens this dashboard.";
      }
    }, 200);
  }
  function onGoogleCredential(resp) {
    if (!resp || !resp.credential) {
      toast("Google sign-in was cancelled or blocked — please try again.", "err");
      return;
    }
    showGate("loading");
    api("/api/auth", { method: "POST", body: { credential: resp.credential } })
      .then(function (data) {
        saveSession(data.token, data.user);
        if (String(me.email || "").toLowerCase() === ADMIN_EMAIL) {
          toast("Welcome back, " + (me.name || "Admin") + " 👋", "ok");
          enterDashboard();
        } else showGate("denied");
      })
      .catch(function (err) {
        showGate("login");
        toast("Sign-in failed: " + err.message + " — please try again.", "err");
      });
  }

  /* ---------- navigation ---------- */
  var TITLES = {
    overview: "Overview", verifications: "Seller verifications",
    orders: "Orders", listings: "Listings", users: "Users",
    community: "💬 Community moderation",
    reports: "🚩 Reports",
    boosts: "🚀 Boost requests"
  };
  $$("#sideNav .nav-item").forEach(function (btn) {
    btn.addEventListener("click", function () { switchView(btn.dataset.view); });
  });
  function switchView(view) {
    state.view = view;
    $$("#sideNav .nav-item").forEach(function (b) {
      b.classList.toggle("active", b.dataset.view === view);
    });
    Object.keys(TITLES).forEach(function (v) {
      $("#view-" + v).classList.toggle("hidden", v !== view);
    });
    $("#viewTitle").textContent = TITLES[view];
    window.scrollTo({ top: 0 });
    loadView(view, false);
  }
  $("#refreshBtn").addEventListener("click", function () {
    state.stats = state.verifications = state.orders =
      state.listings = state.users = state.reports =
      state.boosts = state.community = null;
    loadView(state.view, true);
    toast("Refreshing…");
  });

  function loadView(view, force) {
    if (view === "overview") {
      if (state.stats && !force) return renderOverview();
      $("#statGrid").innerHTML = skeletons("stats");
      api("/api/admin?view=stats").then(function (data) {
        state.stats = data;
        renderOverview();
        updateBadges();
      }).catch(function (e) { handleApiError(e, "Could not load stats"); });
    } else if (view === "verifications") {
      if (state.verifications && !force) return renderVerifications();
      $("#verifyGrid").innerHTML = skeletons();
      api("/api/admin?view=verifications").then(function (data) {
        state.verifications = data.applications || [];
        renderVerifications();
      }).catch(function (e) { handleApiError(e, "Could not load verifications"); });
    } else if (view === "orders") {
      if (state.orders && !force) return renderOrders();
      $("#ordersWrap").innerHTML = skeletons();
      api("/api/admin?view=orders").then(function (data) {
        state.orders = data.orders || [];
        renderOrders();
      }).catch(function (e) { handleApiError(e, "Could not load orders"); });
    } else if (view === "listings") {
      if (state.listings && !force) return renderListings();
      $("#listingsWrap").innerHTML = skeletons();
      api("/api/admin?view=listings").then(function (data) {
        state.listings = data.listings || [];
        renderListings();
      }).catch(function (e) { handleApiError(e, "Could not load listings"); });
    } else if (view === "users") {
      if (state.users && !force) return renderUsers();
      $("#usersWrap").innerHTML = skeletons();
      api("/api/admin?view=users").then(function (data) {
        state.users = data.users || [];
        renderUsers();
      }).catch(function (e) { handleApiError(e, "Could not load users"); });
    } else if (view === "reports") {
      if (state.reports && !force) return renderReports();
      $("#reportsWrap").innerHTML = skeletons();
      api("/api/admin?view=reports").then(function (data) {
        state.reports = data.reports || [];
        renderReports();
      }).catch(function (e) { handleApiError(e, "Could not load reports"); });
    } else if (view === "community") {
      if (state.community && !force) return renderCommunity();
      $("#communityWrap").innerHTML = skeletons();
      api("/api/admin?view=community").then(function (data) {
        state.community = data;
        renderCommunity();
      }).catch(function (e) { handleApiError(e, "Could not load community"); });
    } else if (view === "boosts") {
      if (state.boosts && !force) return renderBoosts();
      $("#boostsWrap").innerHTML = skeletons();
      api("/api/admin?view=boosts").then(function (data) {
        state.boosts = data.boost_requests || [];
        renderBoosts();
      }).catch(function (e) { handleApiError(e, "Could not load boost requests"); });
    }
  }
  function updateBadges() {
    if (!state.stats) return;
    var v = state.stats.stats.verifications_pending;
    var o = state.stats.stats.orders_pending;
    var vb = $("#verifyBadge"), ob = $("#ordersBadge");
    vb.textContent = v; vb.classList.toggle("hidden", !v);
    ob.textContent = o; ob.classList.toggle("hidden", !o);
    [["#reportsBadge", state.stats.stats.reports],
     ["#boostsBadge", state.stats.stats.boosts_pending]
    ].forEach(function (cfg) {
      var el = $(cfg[0]);
      if (el) {
        el.textContent = cfg[1] || 0;
        el.classList.toggle("hidden", !cfg[1]);
      }
    });
  }
  function refreshStatsQuiet() {
    api("/api/admin?view=stats").then(function (data) {
      state.stats = data; updateBadges();
      if (state.view === "overview") renderOverview();
    }).catch(function () {});
  }

  /* ---------- overview ---------- */
  function statCard(icon, num, label, sub, warn) {
    return '<div class="stat-card' + (warn ? " warn" : "") + '">' +
      '<div class="stat-ico">' + icon + "</div>" +
      '<div class="stat-num">' + num + "</div>" +
      '<div class="stat-label">' + esc(label) + "</div>" +
      (sub ? '<div class="stat-sub">' + esc(sub) + "</div>" : "") + "</div>";
  }
  function renderOverview() {
    var d = state.stats, s = d.stats;
    $("#statGrid").innerHTML =
      statCard("💰", "$" + Number(s.revenue_usd).toLocaleString("en-US",
        { maximumFractionDigits: 2 }),
        "Approved revenue",
        Math.round(s.revenue_usd * 160).toLocaleString("en-US") + " ብር · " +
          s.orders_approved + " approved orders") +
      statCard("🛒", s.orders_total, "Orders",
        s.orders_pending + " pending · " + s.orders_rejected + " rejected",
        s.orders_pending > 0) +
      statCard("📦", s.listings, "Listings",
        (s.listings_live || 0) + " live · " + (s.listings_draft || 0) +
          " draft · " + (s.listings_archived || 0) + " archived") +
      statCard("👥", s.users, "Users",
        s.verified_sellers + " verified sellers · " + (s.follows || 0) + " follows") +
      statCard("💬", s.posts || 0, "Community posts",
        (s.post_comments || 0) + " comments · " + (s.post_likes || 0) + " likes") +
      statCard("📩", s.messages || 0, "Messages", "buyer ↔ seller chats") +
      statCard("👁", (s.listing_views || 0).toLocaleString("en-US"),
        "Product views", (s.favorites || 0) + " favorites saved") +
      statCard("⭐", s.reviews_avg == null ? "—" : s.reviews_avg,
        "Average rating", (s.reviews || 0) + " product reviews") +
      statCard("🪪", s.verifications_pending, "Pending verifications",
        s.verifications_pending ? "sellers waiting for review" : "all caught up ✓",
        s.verifications_pending > 0) +
      statCard("✓", s.verified_sellers, "Verified sellers", "ID checked by you");

    var days = d.orders_7_days || [];
    var max = Math.max.apply(null, days.map(function (x) { return x.orders; }).concat([1]));
    $("#ordersChart").innerHTML = days.map(function (x) {
      var dt = new Date(x.day + "T00:00:00");
      var label = dt.toLocaleDateString("en-GB", { weekday: "short" });
      var h = Math.max(3, Math.round((x.orders / max) * 118));
      return '<div class="chart-col" title="' + esc(x.day) + ": " + x.orders + ' orders">' +
        '<span class="chart-val">' + x.orders + "</span>" +
        '<div class="chart-bar" style="height:' + h + 'px"></div>' +
        '<span class="chart-day">' + esc(label) + "</span></div>";
    }).join("") || emptyState("📊", "No order data yet.");

    var cats = d.listings_by_category || [];
    var cmax = Math.max.apply(null, cats.map(function (x) { return x.count; }).concat([1]));
    $("#categoryBars").innerHTML = cats.length ? cats.map(function (x) {
      return '<div class="cat-row"><span class="cat-name" title="' + esc(x.category) + '">' +
        esc(x.category) + '</span><div class="cat-track"><div class="cat-fill" style="width:' +
        Math.round((x.count / cmax) * 100) + '%"></div></div>' +
        '<span class="cat-n">' + x.count + "</span></div>";
    }).join("") : emptyState("📦", "No listings yet.");

    var growth = d.growth_7_days || [];
    var gmax = Math.max.apply(null, growth.map(function (x) {
      return Math.max(x.users, x.listings, x.posts);
    }).concat([1]));
    $("#growthChart").innerHTML = growth.map(function (x) {
      var dt = new Date(x.day + "T00:00:00");
      var label = dt.toLocaleDateString("en-GB", { weekday: "short" });
      function bar(cls, n, what) {
        return '<div class="growth-bar ' + cls + '" title="' + esc(x.day) +
          ": " + n + " " + what + '" style="height:' +
          Math.max(3, Math.round((n / gmax) * 118)) + 'px"></div>';
      }
      return '<div class="chart-col"><span class="chart-val">' +
        (x.users + x.listings + x.posts) + "</span>" +
        '<div class="growth-bars">' + bar("bar-users", x.users, "new users") +
        bar("bar-listings", x.listings, "new listings") +
        bar("bar-posts", x.posts, "new posts") + "</div>" +
        '<span class="chart-day">' + esc(label) + "</span></div>";
    }).join("") || emptyState("📈", "No growth data yet.");

    function snap(icon, num, label) {
      return '<div class="snapshot-item"><span class="snapshot-ico">' + icon +
        '</span><div><b>' + num + "</b><small>" + esc(label) +
        "</small></div></div>";
    }
    $("#platformSnapshot").innerHTML =
      snap("🟢", s.listings_live || 0, "Live listings") +
      snap("📝", s.listings_draft || 0, "Drafts") +
      snap("🗄", s.listings_archived || 0, "Archived") +
      snap("📌", s.listings_pinned || 0, "Pinned / boosted") +
      snap("⭕", s.stories_active || 0, "Active stories") +
      snap("👥", s.groups || 0, "Groups · " + (s.group_members || 0) + " members") +
      snap("👁", (s.post_views || 0).toLocaleString("en-US"), "Post views") +
      snap("♥", s.favorites || 0, "Favorites") +
      snap("🚩", s.reports || 0, "Listing reports") +
      snap("🚀", s.boosts_pending || 0, "Pending boosts");

    $("#recentOrders").innerHTML = (d.recent_orders || []).length
      ? d.recent_orders.map(function (o) {
          return '<div class="mini-row"><div class="mini-main"><b>' +
            esc(o.listing_title || "Deleted listing") + "</b><small>" +
            esc(o.buyer_name || o.buyer_email || "Buyer") + " · " + when(o.created_at) +
            '</small></div><div class="mini-side"><b>' + money(o.price_usd) +
            "</b><br>" + pill(o.status) + "</div></div>";
        }).join("")
      : emptyState("🛒", "No orders yet — share codemen.cv to get the first sale.");

    $("#recentUsers").innerHTML = (d.recent_users || []).length
      ? d.recent_users.map(function (u) {
          return '<div class="mini-row">' + avatar(u) +
            '<div class="mini-main"><b>' + esc(u.name || "Unnamed") +
            (u.is_verified_seller ? ' <span class="pill verified">✓ Verified</span>' : "") +
            "</b><small>" + (u.username ? "@" + esc(u.username) + " · " : "") +
            esc(u.email) +
            (u.followers_count != null ? " · " + u.followers_count + " followers" : "") +
            '</small></div>' +
            '<div class="mini-side"><small style="color:var(--faint)">' +
            when(u.created_at) + "</small></div></div>";
        }).join("")
      : emptyState("👥", "No users yet.");
  }

  /* ---------- verifications ---------- */
  function renderVerifications() {
    var f = state.filters.verifications;
    var rows = (state.verifications || []).filter(function (a) {
      if (f.f !== "all" && a.status !== f.f) return false;
      var q = f.q.toLowerCase();
      return !q || (a.name + " " + a.email).toLowerCase().indexOf(q) !== -1;
    });
    $("#verifyGrid").innerHTML = rows.length ? rows.map(function (a) {
      var actions = a.status === "pending"
        ? '<div class="verify-actions">' +
          '<button class="btn btn-accent" data-verify-approve="' + a.user_id + '">✓ Approve seller</button>' +
          '<button class="btn btn-ghost" data-verify-reject="' + a.user_id + '">✕ Reject</button></div>'
        : "";
      return '<article class="verify-card">' +
        '<div class="verify-head">' + avatar(a) +
        '<div class="mini-main"><b>' + esc(a.name || "Unnamed") + "</b><small>" +
        esc(a.email) + " · " + when(a.created_at) + "</small></div>" +
        pill(a.status) + "</div>" +
        '<div class="verify-photos">' +
        '<figure><img src="' + esc(a.id_image || "") + '" alt="ID card front" loading="lazy" ' +
        'data-lightbox="' + esc(a.name || a.email) + ' — ID front"><figcaption>🪪 ID front</figcaption></figure>' +
        (a.id_back_image
          ? '<figure><img src="' + esc(a.id_back_image) + '" alt="ID card back" loading="lazy" ' +
            'data-lightbox="' + esc(a.name || a.email) + ' — ID back"><figcaption>🪪 ID back</figcaption></figure>'
          : '<figure class="verify-missing"><div>—</div><figcaption>🪪 ID back</figcaption></figure>') +
        '<figure><img src="' + esc(a.selfie_image || "") + '" alt="Selfie" loading="lazy" ' +
        'data-lightbox="' + esc(a.name || a.email) + ' — selfie"><figcaption>🤳 Selfie / face</figcaption></figure>' +
        "</div>" +
        (a.note ? '<p class="verify-note">Note: ' + esc(a.note) + "</p>" : "") +
        actions + "</article>";
    }).join("")
      : emptyState("🪪", f.f === "pending"
          ? "No pending verification requests. All caught up ✓"
          : "No verification requests match.");
    bindVerifyActions();
    bindLightbox();
  }
  function findApplication(id) {
    return (state.verifications || []).filter(function (a) {
      return a.user_id === id;
    })[0];
  }
  function bindVerifyActions() {
    $$("[data-verify-approve]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = Number(btn.dataset.verifyApprove), a = findApplication(id);
        confirmDialog({
          title: "Approve this seller?",
          body: (a ? a.name + " (" + a.email + ")" : "This seller") +
            " will get the ✓ Verified Seller badge and can publish listings.",
          okLabel: "✓ Approve"
        }).then(function (r) {
          if (!r) return;
          btn.disabled = true;
          api("/api/verify", { method: "POST", body: { action: "approve", user_id: id } })
            .then(function () {
              toast("Seller approved ✓ Verified badge granted.", "ok");
              state.verifications = null; state.users = null;
              loadView("verifications", true); refreshStatsQuiet();
            })
            .catch(function (e) { btn.disabled = false; handleApiError(e, "Approve failed"); });
        });
      });
    });
    $$("[data-verify-reject]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = Number(btn.dataset.verifyReject), a = findApplication(id);
        confirmDialog({
          title: "Reject this verification?",
          body: (a ? a.name + " (" + a.email + ")" : "This seller") +
            " will be notified and can apply again with clearer photos.",
          okLabel: "Reject", danger: true, note: true,
          noteLabel: "Reason shown to the seller (optional)"
        }).then(function (r) {
          if (!r) return;
          btn.disabled = true;
          api("/api/verify", {
            method: "POST",
            body: { action: "reject", user_id: id, note: r.note }
          }).then(function () {
            toast("Verification rejected.", "ok");
            state.verifications = null; state.users = null;
            loadView("verifications", true); refreshStatsQuiet();
          }).catch(function (e) { btn.disabled = false; handleApiError(e, "Reject failed"); });
        });
      });
    });
  }
  function bindLightbox() {
    $$("[data-lightbox]").forEach(function (img) {
      img.addEventListener("click", function () {
        $("#lightboxImg").src = img.src;
        $("#lightboxCap").textContent = img.dataset.lightbox;
        $("#lightbox").classList.remove("hidden");
      });
    });
  }
  $("#lightboxX").addEventListener("click", function () {
    $("#lightbox").classList.add("hidden");
  });
  $("#lightbox").addEventListener("click", function (e) {
    if (e.target === this) this.classList.add("hidden");
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      $("#lightbox").classList.add("hidden");
      closeConfirm(false);
    }
  });

  /* ---------- orders ---------- */
  function renderOrders() {
    var f = state.filters.orders;
    var rows = (state.orders || []).filter(function (o) {
      if (f.f !== "all" && o.status !== f.f) return false;
      var q = f.q.toLowerCase();
      if (!q) return true;
      return [o.listing_title, o.buyer_name, o.buyer_email, o.buyer_phone,
        o.seller_name, o.seller_email, o.payment_method,
        o.ref_name, o.ref_username, o.ref_email]
        .join(" ").toLowerCase().indexOf(q) !== -1;
    });
    if (!rows.length) {
      $("#ordersWrap").innerHTML = emptyState("🛒", "No orders match.");
      return;
    }
    $("#ordersWrap").innerHTML =
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>Listing</th><th>Buyer</th><th>Seller</th><th>Payment</th>" +
      "<th>Affiliate</th><th>Price</th><th>Status</th><th>When</th><th>Actions</th>" +
      "</tr></thead><tbody>" +
      rows.map(function (o) {
        var actions = o.status === "pending"
          ? '<div class="row-actions">' +
            '<button class="act ok" data-order-approve="' + o.id + '">✓ Approve</button>' +
            '<button class="act no" data-order-reject="' + o.id + '">Reject</button></div>'
          : '<span style="color:var(--faint)">—</span>';
        return "<tr>" +
          '<td data-label="Listing"><div class="cell-main"><b>' +
            esc(o.listing_title || "Deleted listing") + "</b>" +
            (o.message ? "<small>“" + esc(o.message) + "”</small>" : "") + "</div></td>" +
          '<td data-label="Buyer"><div class="cell-main"><b>' +
            esc(o.buyer_name || o.buyer_account_name || "—") + "</b><small>" +
            esc(o.buyer_phone || "") + (o.buyer_email ? " · " + esc(o.buyer_email) : "") +
            "</small></div></td>" +
          '<td data-label="Seller"><div class="cell-main"><b>' +
            esc(o.seller_name || "KEDRE TECH") + "</b>" +
            (o.seller_email ? "<small>" + esc(o.seller_email) + "</small>" : "") +
            "</div></td>" +
          '<td data-label="Payment">' + (o.payment_method
            ? '<span class="pill">' + esc(o.payment_method) + "</span>" : "—") + "</td>" +
          '<td data-label="Affiliate">' + (o.ref_user_id
            ? '<div class="cell-main"><b>💸 ' +
              esc(o.ref_name || o.ref_email || ("User #" + o.ref_user_id)) +
              "</b><small>" +
              (o.ref_username ? "@" + esc(o.ref_username) + " · " : "") +
              (o.commission_usd != null
                ? money(o.commission_usd) + " commission" : "") +
              "</small></div>"
            : '<span style="color:var(--faint)">—</span>') + "</td>" +
          '<td data-label="Price"><b>' + money(o.price_usd) + "</b></td>" +
          '<td data-label="Status">' + pill(o.status) + "</td>" +
          '<td data-label="When">' + when(o.created_at) + "</td>" +
          '<td data-label="Actions">' + actions + "</td></tr>";
      }).join("") +
      "</tbody></table></div>";
    bindOrderActions();
  }
  function bindOrderActions() {
    [["data-order-approve", "approve_order", "Approve this order?",
      "The buyer will be notified and can download the code. Sales +1.", "✓ Approve", false],
     ["data-order-reject", "reject_order", "Reject this order?",
      "The buyer will be notified. Only reject if payment did not arrive.",
      "Reject order", true]
    ].forEach(function (cfg) {
      $$("[" + cfg[0] + "]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = Number(btn.getAttribute(cfg[0]));
          confirmDialog({
            title: cfg[2], body: cfg[3], okLabel: cfg[4], danger: cfg[5]
          }).then(function (r) {
            if (!r) return;
            btn.disabled = true;
            api("/api/admin", { method: "POST", body: { action: cfg[1], order_id: id } })
              .then(function () {
                toast(cfg[1] === "approve_order" ? "Order approved ✓" : "Order rejected.", "ok");
                state.orders = null;
                loadView("orders", true); refreshStatsQuiet();
              })
              .catch(function (e) { btn.disabled = false; handleApiError(e, "Order update failed"); });
          });
        });
      });
    });
  }

  /* ---------- listings ---------- */
  function renderListings() {
    var f = state.filters.listings;
    var q = f.q.toLowerCase();
    var rows = (state.listings || []).filter(function (l) {
      if (f.f === "pinned" && !l.pinned) return false;
      if (f.f !== "all" && f.f !== "pinned" &&
          (l.status || "live") !== f.f) return false;
      return !q || [l.title, l.category, l.seller_name, l.seller_email,
        l.seller_username, l.status, (l.tags || []).join(" ")]
        .join(" ").toLowerCase().indexOf(q) !== -1;
    });
    if (!rows.length) {
      $("#listingsWrap").innerHTML = emptyState("📦", "No listings match.");
      return;
    }
    $("#listingsWrap").innerHTML =
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>Listing</th><th>Seller</th><th>Status</th><th>Price</th>" +
      "<th>Views</th><th>Rating</th><th>Sales</th>" +
      "<th>ZIP</th><th>Published</th><th>Actions</th>" +
      "</tr></thead><tbody>" +
      rows.map(function (l) {
        return "<tr>" +
          '<td data-label="Listing"><div class="cell-main"><b>' + esc(l.title) +
            (l.pinned ? ' <span class="pill pinned">📌 Pinned</span>' : "") +
            "</b><small>" + esc(l.category) +
            ((l.tags || []).length
              ? " · " + l.tags.map(function (t) { return "#" + esc(t); }).join(" ")
              : "") +
            (l.commission_pct ? " · 💸 " + l.commission_pct + "% affiliate" : "") +
            "</small></div></td>" +
          '<td data-label="Seller"><div class="cell-main"><b>' +
            esc(l.seller_name || "KEDRE TECH") +
            (l.seller_verified ? ' <span class="pill verified">✓ Verified</span>' : "") +
            "</b><small>" +
            (l.seller_username ? "@" + esc(l.seller_username) + " · " : "") +
            esc(l.seller_email || "") + "</small></div></td>" +
          '<td data-label="Status">' + pill(l.status || "live") + "</td>" +
          '<td data-label="Price"><b>' + money(l.price_usd) + "</b>" +
            (l.compare_at_usd && l.compare_at_usd > l.price_usd
              ? '<br><small style="color:var(--faint)"><s>' +
                money(l.compare_at_usd) + "</s></small>" : "") + "</td>" +
          '<td data-label="Views">👁 ' + (l.views || 0) + "</td>" +
          '<td data-label="Rating">' + (l.review_count
            ? "⭐ " + l.avg_rating + " (" + l.review_count + ")"
            : '<span style="color:var(--faint)">—</span>') + "</td>" +
          '<td data-label="Sales">' + l.sales + "</td>" +
          '<td data-label="ZIP">' + (l.zip_name
            ? '<span class="mono">' + esc(l.zip_name) + "</span><br>" +
              '<small style="color:var(--faint)">' + fmtSize(l.zip_size) + "</small>"
            : '<span style="color:var(--faint)">demo / legacy</span>') + "</td>" +
          '<td data-label="Published">' + when(l.created_at) + "</td>" +
          '<td data-label="Actions"><div class="row-actions">' +
            (l.pinned
              ? '<button class="act pin-on" data-listing-pin="' + l.id + '" data-pin="0">📌 Unpin</button>'
              : '<button class="act pin" data-listing-pin="' + l.id + '" data-pin="1">📌 Pin</button>') +
            '<button class="act no" data-listing-delete="' + l.id + '">🗑 Delete</button>' +
            "</div></td></tr>";
      }).join("") +
      "</tbody></table></div>";

    $$("[data-listing-pin]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = Number(btn.dataset.listingPin);
        var pin = btn.dataset.pin === "1";
        btn.disabled = true;
        api("/api/admin", { method: "POST",
            body: { action: pin ? "pin" : "unpin", id: id } })
          .then(function () {
            toast(pin ? "📌 Listing pinned on top." : "Listing unpinned.", "ok");
            state.listings = null;
            loadView("listings", true);
          })
          .catch(function (e) { btn.disabled = false; handleApiError(e, "Pin failed"); });
      });
    });
    $$("[data-listing-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = Number(btn.dataset.listingDelete);
        var l = (state.listings || []).filter(function (x) { return x.id === id; })[0];
        confirmDialog({
          title: "Delete this listing?",
          body: "“" + (l ? l.title : "#" + id) +
            "” will be removed from the marketplace permanently. Orders keep their history.",
          okLabel: "🗑 Delete listing", danger: true
        }).then(function (r) {
          if (!r) return;
          btn.disabled = true;
          api("/api/admin", { method: "POST", body: { action: "delete_listing", listing_id: id } })
            .then(function () {
              toast("Listing deleted.", "ok");
              state.listings = null;
              loadView("listings", true); refreshStatsQuiet();
            })
            .catch(function (e) { btn.disabled = false; handleApiError(e, "Delete failed"); });
        });
      });
    });
  }

  /* ---------- users ---------- */
  function renderUsers() {
    var f = state.filters.users;
    var rows = (state.users || []).filter(function (u) {
      if (f.f === "verified" && !u.is_verified_seller) return false;
      if (f.f === "unverified" && u.is_verified_seller) return false;
      var q = f.q.toLowerCase();
      return !q || [u.name, u.username, u.email].join(" ")
        .toLowerCase().indexOf(q) !== -1;
    });
    if (!rows.length) {
      $("#usersWrap").innerHTML = emptyState("👥", "No users match.");
      return;
    }
    $("#usersWrap").innerHTML =
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>User</th><th>Seller status</th><th>Followers</th><th>Listings</th>" +
      "<th>Posts</th><th>Sales</th><th>Orders</th>" +
      "<th>Joined</th><th>Actions</th>" +
      "</tr></thead><tbody>" +
      rows.map(function (u) {
        var isMe = String(u.email || "").toLowerCase() === ADMIN_EMAIL;
        var sellerHref = isMe ? "/seller?id=0"
          : u.username ? "/seller?u=" + encodeURIComponent(u.username)
          : "/seller?id=" + u.id;
        var action = '<div class="row-actions">' +
          '<a class="act" href="' + sellerHref +
            '" target="_blank" rel="noopener">🏪 Seller page</a>' +
          (isMe
            ? '<span class="pill verified">ADMIN</span>'
            : u.is_verified_seller
              ? '<button class="act no" data-user-unverify="' + u.id + '">Remove verified</button>'
              : '<button class="act ok" data-user-verify="' + u.id + '">✓ Make verified</button>') +
          "</div>";
        return "<tr>" +
          '<td data-label="User"><div style="display:flex;gap:11px;align-items:center;justify-content:flex-end">' +
            avatar(u) + '<div class="cell-main"><b>' + esc(u.name || "Unnamed") +
            "</b><small>" + (u.username ? "@" + esc(u.username) + " · " : "") +
            esc(u.email) + "</small></div></div></td>" +
          '<td data-label="Seller status">' + (u.is_verified_seller
            ? '<span class="pill verified">✓ Verified Seller</span>'
            : '<span class="pill">Not verified</span>') + "</td>" +
          '<td data-label="Followers">' +
            (u.followers_count == null ? "—" : u.followers_count) +
            (u.following_count != null
              ? '<br><small style="color:var(--faint)">following ' +
                u.following_count + "</small>" : "") + "</td>" +
          '<td data-label="Listings">' + (u.listings_count == null ? "—" : u.listings_count) + "</td>" +
          '<td data-label="Posts">' + (u.posts_count == null ? "—" : u.posts_count) + "</td>" +
          '<td data-label="Sales">' + (u.sales_count == null ? "—" : u.sales_count) + "</td>" +
          '<td data-label="Orders">' + (u.orders_count == null ? "—" : u.orders_count) + "</td>" +
          '<td data-label="Joined">' + when(u.created_at) + "</td>" +
          '<td data-label="Actions">' + action + "</td></tr>";
      }).join("") +
      "</tbody></table></div>";

    [["data-user-verify", true, "Make this user a Verified Seller?",
      "They get the ✓ Verified badge and can publish listings without ID review.",
      "✓ Make verified", false],
     ["data-user-unverify", false, "Remove Verified Seller status?",
      "They lose the ✓ badge and can no longer publish new listings.",
      "Remove verified", true]
    ].forEach(function (cfg) {
      $$("[" + cfg[0] + "]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = Number(btn.getAttribute(cfg[0]));
          var u = (state.users || []).filter(function (x) { return x.id === id; })[0];
          confirmDialog({
            title: cfg[2],
            body: (u ? u.name + " (" + u.email + "). " : "") + cfg[3],
            okLabel: cfg[4], danger: cfg[5]
          }).then(function (r) {
            if (!r) return;
            btn.disabled = true;
            api("/api/admin", {
              method: "POST",
              body: { action: "set_verified", user_id: id, verified: cfg[1] }
            }).then(function () {
              toast(cfg[1] ? "User is now a ✓ Verified Seller." : "Verified status removed.", "ok");
              state.users = null; state.verifications = null;
              loadView("users", true); refreshStatsQuiet();
            }).catch(function (e) { btn.disabled = false; handleApiError(e, "Update failed"); });
          });
        });
      });
    });
  }



  /* ---------- community moderation ---------- */
  function excerpt(text, n) {
    var t = String(text || "").replace(/\s+/g, " ").trim();
    return t.length > n ? t.slice(0, n - 1) + "…" : t;
  }
  function authorCell(name, username, picture, verified) {
    return '<div style="display:flex;gap:11px;align-items:center;justify-content:flex-end">' +
      avatar({ picture: picture }) +
      '<div class="cell-main"><b>' + esc(name || "Unnamed") +
      (verified ? ' <span class="pill verified">✓ Verified</span>' : "") +
      "</b><small>" + (username ? "@" + esc(username) : "") +
      "</small></div></div>";
  }
  function renderCommunity() {
    var d = state.community || {};
    var f = state.filters.community;
    var q = f.q.toLowerCase();
    function match(parts) {
      return !q || parts.join(" ").toLowerCase().indexOf(q) !== -1;
    }
    var html = "";
    if (f.f === "posts") {
      var posts = (d.posts || []).filter(function (x) {
        return match([x.body, x.author_name, x.author_username,
          x.listing_title, x.group_name]);
      });
      html = posts.length
        ? '<div class="table-wrap"><table><thead><tr>' +
          "<th>Post</th><th>Author</th><th>Engagement</th><th>When</th><th>Actions</th>" +
          "</tr></thead><tbody>" + posts.map(function (x) {
            var tags = (x.has_image ? ' <span class="pill">🖼 Photo</span>' : "") +
              (x.has_poll ? ' <span class="pill">📊 Poll</span>' : "") +
              (x.locked ? ' <span class="pill pending">🔒 Locked' +
                (x.price_usd != null ? " " + money(x.price_usd) : "") + "</span>" : "") +
              (x.group_name ? ' <span class="pill">👥 ' + esc(x.group_name) + "</span>" : "");
            return "<tr>" +
              '<td data-label="Post"><div class="cell-main"><b>' +
                esc(excerpt(x.body, 140) || "(no text)") + "</b><small>" +
                (x.listing_title ? "📦 " + esc(x.listing_title) + " · " : "") +
                tags + "</small></div></td>" +
              '<td data-label="Author">' +
                authorCell(x.author_name, x.author_username, x.author_picture, x.author_verified) + "</td>" +
              '<td data-label="Engagement">♥ ' + x.likes_count +
                " · 💬 " + x.comments_count + " · 👁 " + x.views + "</td>" +
              '<td data-label="When">' + when(x.created_at) + "</td>" +
              '<td data-label="Actions"><div class="row-actions">' +
                '<a class="act" href="/community?post=' + x.id +
                  '" target="_blank" rel="noopener">👁 View</a>' +
                '<button class="act no" data-community-delete="delete_post" data-id="' +
                  x.id + '">🗑 Delete</button></div></td></tr>';
          }).join("") + "</tbody></table></div>"
        : emptyState("💬", "No community posts match.");
    } else if (f.f === "comments") {
      var comments = (d.comments || []).filter(function (x) {
        return match([x.body, x.author_name, x.author_username]);
      });
      html = comments.length
        ? '<div class="table-wrap"><table><thead><tr>' +
          "<th>Comment</th><th>Author</th><th>When</th><th>Actions</th>" +
          "</tr></thead><tbody>" + comments.map(function (x) {
            return "<tr>" +
              '<td data-label="Comment"><div class="cell-main"><b>' +
                esc(excerpt(x.body, 160)) + "</b><small>on post #" +
                x.post_id + "</small></div></td>" +
              '<td data-label="Author">' +
                authorCell(x.author_name, x.author_username, x.author_picture, false) + "</td>" +
              '<td data-label="When">' + when(x.created_at) + "</td>" +
              '<td data-label="Actions"><div class="row-actions">' +
                '<a class="act" href="/community?post=' + x.post_id +
                  '" target="_blank" rel="noopener">👁 View post</a>' +
                '<button class="act no" data-community-delete="delete_comment" data-id="' +
                  x.id + '">🗑 Delete</button></div></td></tr>';
          }).join("") + "</tbody></table></div>"
        : emptyState("🗨", "No comments match.");
    } else if (f.f === "stories") {
      var stories = (d.stories || []).filter(function (x) {
        return match([x.text, x.author_name, x.author_username]);
      });
      html = stories.length
        ? '<div class="table-wrap"><table><thead><tr>' +
          "<th>Story</th><th>Author</th><th>Views</th><th>Expires</th><th>Actions</th>" +
          "</tr></thead><tbody>" + stories.map(function (x) {
            return "<tr>" +
              '<td data-label="Story"><div class="cell-main"><b>' +
                esc(excerpt(x.text, 120) || "(photo story)") + "</b>" +
                (x.has_image ? "<small>🖼 Photo</small>" : "") + "</div></td>" +
              '<td data-label="Author">' +
                authorCell(x.author_name, x.author_username, x.author_picture, false) + "</td>" +
              '<td data-label="Views">👁 ' + x.views_count + "</td>" +
              '<td data-label="Expires">' + when(x.expires_at) + "</td>" +
              '<td data-label="Actions">' +
                '<button class="act no" data-community-delete="delete_story" data-id="' +
                  x.id + '">🗑 Delete</button></td></tr>';
          }).join("") + "</tbody></table></div>"
        : emptyState("⭕", "No active stories.");
    } else {
      var groups = (d.groups || []).filter(function (x) {
        return match([x.name, x.description, x.creator_name, x.creator_username]);
      });
      html = groups.length
        ? '<div class="table-wrap"><table><thead><tr>' +
          "<th>Group</th><th>Creator</th><th>Members</th><th>Posts</th><th>Actions</th>" +
          "</tr></thead><tbody>" + groups.map(function (x) {
            return "<tr>" +
              '<td data-label="Group"><div class="cell-main"><b>' +
                esc(x.emoji || "🌍") + " " + esc(x.name) + "</b><small>" +
                esc(excerpt(x.description, 120)) + "</small></div></td>" +
              '<td data-label="Creator"><div class="cell-main"><b>' +
                esc(x.creator_name || "—") + "</b><small>" +
                (x.creator_username ? "@" + esc(x.creator_username) : "") +
                "</small></div></td>" +
              '<td data-label="Members">' + x.members_count + "</td>" +
              '<td data-label="Posts">' + x.posts_count + "</td>" +
              '<td data-label="Actions">' +
                '<button class="act no" data-community-delete="delete_group" data-id="' +
                  x.id + '">🗑 Delete group</button></td></tr>';
          }).join("") + "</tbody></table></div>"
        : emptyState("👥", "No groups match.");
    }
    $("#communityWrap").innerHTML = html;
    bindCommunityActions();
  }
  function bindCommunityActions() {
    var labels = {
      delete_post: ["Delete this post?",
        "The post, its likes and comments will be removed permanently.", "post"],
      delete_comment: ["Delete this comment?",
        "The comment will be removed permanently.", "comment"],
      delete_story: ["Delete this story?",
        "The story will be removed right away.", "story"],
      delete_group: ["Delete this group?",
        "The group and its members list will be removed. Posts stay in the community feed.", "group"]
    };
    $$("[data-community-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var action = btn.dataset.communityDelete;
        var id = Number(btn.dataset.id);
        var cfg = labels[action];
        var body = { action: action };
        body[action.replace("delete_", "") + "_id"] = id;
        confirmDialog({
          title: cfg[0], body: cfg[1],
          okLabel: "🗑 Delete " + cfg[2], danger: true
        }).then(function (r) {
          if (!r) return;
          btn.disabled = true;
          api("/api/admin", { method: "POST", body: body })
            .then(function () {
              toast(cfg[2].charAt(0).toUpperCase() + cfg[2].slice(1) + " deleted.", "ok");
              state.community = null;
              loadView("community", true); refreshStatsQuiet();
            })
            .catch(function (e) { btn.disabled = false; handleApiError(e, "Delete failed"); });
        });
      });
    });
  }

  /* ---------- reports / boosts (phase 3 stage B) ---------- */
  function renderReports() {
    var rows = state.reports || [];
    if (!rows.length) {
      $("#reportsWrap").innerHTML = emptyState("🚩", "No listing reports — all clean ✓");
      return;
    }
    $("#reportsWrap").innerHTML =
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>Listing</th><th>Reporter</th><th>Reason</th><th>When</th><th>Actions</th>" +
      "</tr></thead><tbody>" +
      rows.map(function (r) {
        return "<tr>" +
          '<td data-label="Listing"><div class="cell-main"><b>' +
            esc(r.listing_title || ("Listing #" + r.listing_id)) + "</b><small>" +
            esc(r.seller_name || "KEDRE TECH") +
            (r.seller_username ? " · @" + esc(r.seller_username) : "") +
            (r.listing_status ? " · " + esc(r.listing_status) : "") +
            "</small></div></td>" +
          '<td data-label="Reporter"><div class="cell-main"><b>' +
            esc(r.reporter_name || "—") + "</b><small>" +
            (r.reporter_username ? "@" + esc(r.reporter_username) + " · " : "") +
            esc(r.reporter_email || "") + "</small></div></td>" +
          '<td data-label="Reason">' + esc(r.reason || "—") + "</td>" +
          '<td data-label="When">' + when(r.created_at) + "</td>" +
          '<td data-label="Actions"><div class="row-actions">' +
            '<a class="act" href="/market?listing=' + r.listing_id +
              '" target="_blank" rel="noopener">👁 View</a>' +
            '<button class="act no" data-report-delete="' + r.listing_id +
              '">🗑 Delete listing</button>' +
          "</div></td></tr>";
      }).join("") +
      "</tbody></table></div>";
    $$("[data-report-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = Number(btn.dataset.reportDelete);
        confirmDialog({
          title: "Delete this reported listing?",
          body: "The listing will be removed from the marketplace. Orders keep their history.",
          okLabel: "🗑 Delete listing", danger: true
        }).then(function (r) {
          if (!r) return;
          btn.disabled = true;
          api("/api/admin", { method: "POST",
              body: { action: "delete_listing", listing_id: id } })
            .then(function () {
              toast("Listing deleted.", "ok");
              state.reports = null; state.listings = null;
              loadView("reports", true); refreshStatsQuiet();
            })
            .catch(function (e) { btn.disabled = false; handleApiError(e, "Delete failed"); });
        });
      });
    });
  }

  function renderBoosts() {
    var rows = state.boosts || [];
    if (!rows.length) {
      $("#boostsWrap").innerHTML = emptyState("🚀", "No boost requests yet.");
      return;
    }
    $("#boostsWrap").innerHTML =
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>Listing</th><th>Seller</th><th>Price</th><th>Status</th><th>When</th><th>Actions</th>" +
      "</tr></thead><tbody>" +
      rows.map(function (b) {
        var actions = b.status === "pending"
          ? '<div class="row-actions">' +
            '<button class="act ok" data-boost-approve="' + b.id + '">🚀 Approve = pin</button>' +
            '<button class="act no" data-boost-reject="' + b.id + '">Reject</button></div>'
          : '<span style="color:var(--faint)">—</span>';
        return "<tr>" +
          '<td data-label="Listing"><div class="cell-main"><b>' +
            esc(b.listing_title || ("Listing #" + b.listing_id)) + "</b>" +
            (b.pinned ? ' <span class="pill pinned">📌 Pinned</span>' : "") +
            "<small>" + esc(b.listing_status || "") + "</small></div></td>" +
          '<td data-label="Seller"><div class="cell-main"><b>' +
            esc(b.user_name || "—") + "</b><small>" +
            (b.username ? "@" + esc(b.username) + " · " : "") +
            esc(b.user_email || "") + "</small></div></td>" +
          '<td data-label="Price"><b>' + money(b.price_usd) + "</b></td>" +
          '<td data-label="Status">' + pill(b.status) + "</td>" +
          '<td data-label="When">' + when(b.created_at) + "</td>" +
          '<td data-label="Actions">' + actions + "</td></tr>";
      }).join("") +
      "</tbody></table></div>";
    [["data-boost-approve", "boost_approve", "Approve this boost?",
      "Confirm the boost price was paid first. Approving pins the listing on top and notifies the seller.",
      "🚀 Approve = pin", false, "Boost approved — listing pinned 📌"],
     ["data-boost-reject", "boost_reject", "Reject this boost request?",
      "The seller will be notified. They can message you to arrange a boost.",
      "Reject boost", true, "Boost request rejected."]
    ].forEach(function (cfg) {
      $$("[" + cfg[0] + "]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = Number(btn.getAttribute(cfg[0]));
          confirmDialog({
            title: cfg[2], body: cfg[3], okLabel: cfg[4], danger: cfg[5]
          }).then(function (r) {
            if (!r) return;
            btn.disabled = true;
            api("/api/admin", { method: "POST",
                body: { action: cfg[1], boost_id: id } })
              .then(function () {
                toast(cfg[6], "ok");
                state.boosts = null; state.listings = null;
                loadView("boosts", true); refreshStatsQuiet();
              })
              .catch(function (e) { btn.disabled = false; handleApiError(e, "Boost update failed"); });
          });
        });
      });
    });
  }

  /* ---------- search + filter wiring ---------- */
  function wireSearch(inputId, key, render) {
    $(inputId).addEventListener("input", function () {
      state.filters[key].q = this.value.trim();
      render();
    });
  }
  function wireChips(rowId, key, render) {
    $$("#" + rowId + " .chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        $$("#" + rowId + " .chip").forEach(function (c) {
          c.classList.toggle("active", c === chip);
        });
        state.filters[key].f = chip.dataset.filter;
        render();
      });
    });
  }
  wireSearch("#verifySearch", "verifications", renderVerifications);
  wireChips("verifyChips", "verifications", renderVerifications);
  wireSearch("#ordersSearch", "orders", renderOrders);
  wireChips("ordersChips", "orders", renderOrders);
  wireSearch("#listingsSearch", "listings", renderListings);
  wireChips("listingsChips", "listings", renderListings);
  wireSearch("#communitySearch", "community", renderCommunity);
  wireChips("communityChips", "community", renderCommunity);
  wireSearch("#usersSearch", "users", renderUsers);
  wireChips("usersChips", "users", renderUsers);

  checkSession();
})();
