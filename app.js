/* CodeMen — multi-user marketplace frontend.
   Sign-in: Continue with Google (Google Identity Services), redirect
   mode -> POST /api/auth-google -> back to /#auth=<sessionToken>
   (popup callback -> POST /api/auth kept as fallback). Redirect mode
   avoids mobile Chrome stranding on a blank accounts.google.com page.
   Listings are screenshot-based: sellers upload 1–5 screenshots (first =
   cover) + ONE delivery ZIP ≤30MB — any code, software, plugin or
   mobile app code — uploaded straight to Vercel Blob from the browser
   (POST /api/upload issues the token; progress bar in the sell form).
   GET /api/listings
   returns metadata + cover only; full screenshots via ?id= detail fetch.
   Starter/seed listings have no screenshots and keep the live demo
   iframe from GET /api/demo?id= (watermarked, sandboxed).
   🔒 The ZIP / source is released by GET /api/code only after the
   seller approves the buyer's order (My purchases / Orders to approve).
   🪪 Selling requires ID verification: ID card + selfie reviewed by the
   KEDRE TECH admin (api/verify) -> ✓ Verified Seller badge. ID/selfie
   images are private (admin queue only). Admin: kedretech@gmail.com.
   Fallbacks so the page never breaks:
   - GOOGLE_CLIENT_ID empty / DB not connected -> "sign-in opens soon" note,
     seed listings + order form keep working.
   - API unreachable (e.g. local static preview) -> seed.json (has code,
     so demos render via srcdoc in that mode only)
   - Publish while DB is down (503) -> listing saved to localStorage. */
(function () {
  "use strict";

  /* ================================================================
     GOOGLE SIGN-IN CONFIG
     Parent: paste the OAuth Web client ID here after creating it in
     Google Cloud Console (…apps.googleusercontent.com), and set the
     SAME value as Vercel env var GOOGLE_CLIENT_ID for strict checks.
     ================================================================ */
  const GOOGLE_CLIENT_ID = "1019173623124-u5dd66nrr0o420q5aso1unn2diq8aav9.apps.googleusercontent.com";

  /* Web Push VAPID public key — phone pop-up + sound alerts via
     /sw.js + POST /api/push. The matching private key lives ONLY in
     Vercel env (VAPID_PRIVATE_KEY / VAPID_SUBJECT / VAPID_PUBLIC_KEY);
     this public half is safe to ship in the page. */
  const VAPID_PUBLIC_KEY = "BMWM_1QKFkB8B6IhtvDWECLxwc7nrnMQeI2aLzR5vBWVl5uCdyZKJg401bcMz-V4hjl_C29toIu9iu4oLAXnat4";

  /* KEDRE TECH payment accounts — used for starter/seed listings that
     have no seller payment account of their own. */
  const KEDRE_PAYMENTS = [
    { method: "Telebirr", account: "0982923434", name: "Kedre" },
    { method: "CBE", account: "1000189574804", name: "Kedre Seman" },
    { method: "USDT", account: "TLwB2hgehcmrNLysWUgdoF6J8om9xeEkUG", name: "TRC20 · Binance" }
  ];
  const PAY_ICON = { Telebirr: "📱 Telebirr", CBE: "🏦 CBE", USDT: "💵 USDT" };


  /* ---------- language (English / አማርኛ) ----------
     Main UI strings only — listing titles/descriptions and other
     user content are never translated. Elements carry data-i18n
     (textContent) or data-i18n-html (innerHTML, for the hero H1);
     dynamic strings go through t(). Choice persists in
     localStorage codemen_lang; switching is instant, no reload. */
  const I18N = window.CODEMEN_I18N; /* dictionary lives in lang.js */
  let lang = "en";
  try { lang = localStorage.getItem("codemen_lang") === "am" ? "am" : "en"; } catch (e) {}
  const t = (key) => (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
  function applyLang() {
    document.documentElement.lang = lang === "am" ? "am" : "en";
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      el.innerHTML = t(el.dataset.i18nHtml);
    });
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => {
      el.placeholder = t(el.dataset.i18nPh);
    });
    const sel = document.querySelector("#langSelect");
    if (sel) sel.value = lang;
    const dsel = document.querySelector("#drawerLang");
    if (dsel) dsel.value = lang;
    if (typeof renderProfile === "function") renderProfile();
    if (typeof renderMyListings === "function") renderMyListings();
    if (typeof render === "function") render();
    if (typeof renderSeller === "function") renderSeller();
    if (typeof renderFavorites === "function") renderFavorites();
    if (typeof phase2 !== "undefined") phase2.onAuth();
    if (typeof phase3 !== "undefined") phase3.renderExplore();
    if (typeof phase3b !== "undefined") phase3b.onLang();
    if (typeof phase3c !== "undefined") phase3c.onLang();
  }
  /* Theme: head inline script already applied stored/OS choice
     before paint; here we sync the Settings select + theme-color. */
  let theme = document.documentElement.dataset.theme === "light" ? "light" : "dark";
  function applyTheme(next, persist) {
    theme = next === "light" ? "light" : "dark";
    if (theme === "light") document.documentElement.dataset.theme = "light";
    else delete document.documentElement.dataset.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "light" ? "#f6f7f4" : "#0a0c0e";
    const sel = document.querySelector("#themeSelect");
    if (sel) sel.value = theme;
    const dsel = document.querySelector("#drawerTheme");
    if (dsel) dsel.value = theme;
    if (persist) {
      try { localStorage.setItem("codemen_theme", theme); } catch (e) {}
    }
  }
  function setLang(next) {
    lang = next === "am" ? "am" : "en";
    try { localStorage.setItem("codemen_lang", lang); } catch (e) {}
    applyLang();
  }

  const $ = (s) => document.querySelector(s);
  /* Multi-page guards: elements exist only on their own page, so every
     access goes through on()/tog() or an existence check. */
  const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
  const tog = (sel, hideIt) => { const el = $(sel); if (el) el.classList.toggle("hidden", !!hideIt); };

  /* Deep links from the profile stat cards (/sell#my-listings,
     /orders#purchases, /orders#to-approve): scroll to the section
     once its async data has rendered — scrolling on first paint
     lands wrong because listings/orders loading above the target
     pushes it down. Retried after load()/loadOrders() render;
     the done flag keeps it to a single scroll per hash. */
  let listingsLoaded = false, ordersLoaded = false; // async data ready (deep-link scroll)
  let hashScrollDone = false;
  function scrollToHashSection() {
    if (hashScrollDone) return;
    const id = (window.location.hash || "").slice(1);
    if (id !== "my-listings" && id !== "purchases" && id !== "to-approve") return;
    if (id === "my-listings" ? !listingsLoaded : !ordersLoaded) return;
    const el = document.getElementById(id);
    if (!el || el.classList.contains("hidden")) return; /* signed out: gate shows instead */
    hashScrollDone = true;
    requestAnimationFrame(() =>
      el.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  window.addEventListener("hashchange", () => {
    hashScrollDone = false;
    scrollToHashSection();
  });
  const PAGE = (document.body && document.body.dataset.page) || "home";
  const grid = $("#grid"); /* home (latest 6) + market only */

  let listings = [];        // from API / seed
  let localListings = [];   // seller's own, saved on this device (DB-down fallback)
  try { localListings = JSON.parse(localStorage.getItem("codemen_my") || "[]"); } catch (e) { localListings = []; }
  let activeCat = "all", activeSort = "newest", query = "";
  try {
    const params = new URLSearchParams(window.location.search);
    const catParam = params.get("cat");
    if (catParam) activeCat = catParam;
    const qParam = params.get("q");
    if (qParam) query = qParam.trim().toLowerCase();
  } catch (e) {}
  let current = null, buyListing = null;
  let dbMode = false;       // true when listings came from the database API
  let myPurchases = [], sellerOrders = [];
  let codeData = null, codeTab = "html";
  let sellImages = [];      // compressed screenshot data URLs (max 5)
  let sellZipFile = null;   // { file, name, size } — required delivery ZIP
  let sellZipUploaded = null; // { key, url, pathname, name, size } once in Blob (retry-safe)
  let editingId = null;       // listing id being edited in the sell form
  let editingListing = null;  // its current data (existing ZIP/images)
  let sellImagesDirty = false; // screenshots changed during this edit
  let pendingDeleteId = null; // listing awaiting delete confirmation
  /* Fulbek-style phase 1 state, shared with lang.js CODEMEN_SOCIAL. */
  const socialState = { favoriteIds: new Set(), favoriteListings: [],
    favoritesLoadedFor: null, sellerData: null, deepLinkDone: false };
  /* Shared with lang.js notifications factory (window.CODEMEN_NOTIFICATIONS). */
  const notifState = { notifications: [], unreadCount: 0, lastNotifId: null,
    notifTimer: null, swRegistration: null, pushSyncUserId: null, audioCtx: null };
  /* Seller ID verification state (GET /api/verify). dbDown = verify API
     503 (no database yet) -> sell form behaves as before (local save). */
  let verifyState = { status: "none", note: "", is_verified_seller: false, dbDown: false };
  let verifyImages = { id: null, idBack: null, selfie: null };
  let adminQueue = [];

  /* ---------- auth state ---------- */
  let sessionToken = null, currentUser = null;
  try {
    sessionToken = localStorage.getItem("codemen_session") || null;
    currentUser = JSON.parse(localStorage.getItem("codemen_user") || "null");
    if (!sessionToken) currentUser = null;
  } catch (e) { sessionToken = null; currentUser = null; }
  const signedIn = () => !!(sessionToken && currentUser);
  const authHeaders = () => sessionToken ? { authorization: "Bearer " + sessionToken } : {};
  const ADMIN_EMAIL = "kedretech@gmail.com";
  const isAdminUser = () => signedIn() &&
    String(currentUser.email || "").toLowerCase() === ADMIN_EMAIL;
  /* May this user publish? Verified sellers + admin; in no-DB fallback
     the form stays open and publishing saves locally, as before. */
  const canSell = () => signedIn() &&
    (isAdminUser() || verifyState.is_verified_seller ||
     !!(currentUser && currentUser.is_verified_seller) || verifyState.dbDown);
  /* ✓ badge: explicit flag from API; seed/static listings (no seller
     account) count as verified KEDRE TECH listings. */
  const sellerVerified = (l) => l.seller_verified != null
    ? !!l.seller_verified : l.user_id == null;
  /* Twitter/X-style blue verified seal beside a verified seller's name
     (owner request): scalloped SVG badge, white check, straight-aligned
     center with the name text. Name stays escaped by callers. */
  const VERIFIED_SEAL_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path fill="#1d9bf0" d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.27 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.47 1.39-.21 2.9.8 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34zm-11.71 4.2L6.8 12.46l1.41-1.42 2.26 2.26 4.8-5.23 1.47 1.36-6.2 6.77z"/></svg>';
  const verifiedCheck = (verified) => verified
    ? ' <span class="verified-check" role="img" aria-label="Verified Seller" title="Verified Seller">' +
      VERIFIED_SEAL_SVG + "</span>"
    : "";
  const verifiedBadge = (l) => verifiedCheck(sellerVerified(l));
  /* Seller shop link: seed/KEDRE TECH listings (no user) -> id=0 shop. */
  const sellerHref = (l) => l.seller_username
    ? "/seller?u=" + encodeURIComponent(l.seller_username)
    : "/seller?id=" + (l.user_id == null ? 0 : Number(l.user_id));
  const sellerNameHTML = (l) =>
    '<a class="seller-link" href="' + sellerHref(l) + '">' +
    esc(l.seller_name) + "</a>" + verifiedBadge(l) +
    (typeof phase3 !== "undefined" ? phase3.handleHTML(l) : "");
  const isFavorite = (l) => socialState.favoriteIds.has(Number(l.id));
  const favBtnHTML = (l) => Number.isInteger(Number(l.id))
    ? '<button class="fav-btn' + (isFavorite(l) ? " on" : "") +
      '" type="button" data-fav="' + esc(l.id) + '" aria-label="' +
      esc(t("fav_filter")) + '" aria-pressed="' + (isFavorite(l) ? "true" : "false") +
      '">' + (isFavorite(l) ? "♥" : "♡") + "</button>"
    : "";
  const viewsHTML = (l) => Number(l.views) > 0
    ? '<span class="views">👁 ' + esc(Number(l.views).toLocaleString("en-US")) + "</span>"
    : "";
  /* Review stars: filled ★ for whole part of avg, ☆ for the rest. */
  const starsHTML = (avg) => {
    const full = Math.max(0, Math.min(5, Math.round(Number(avg) || 0)));
    return '<span class="stars" aria-label="' + esc(avg) + ' / 5">' +
      "★".repeat(full) + '<span class="stars-off">' + "★".repeat(5 - full) + "</span></span>";
  };
  const ratingLine = (l) => Number(l.review_count) > 0
    ? starsHTML(l.avg_rating) + " <b>" + esc(Number(l.avg_rating).toFixed(1)) +
      "</b> (" + esc(l.review_count) + ")"
    : "";
  const currentUserVerified = () => signedIn() &&
    (isAdminUser() || verifyState.is_verified_seller ||
     !!(currentUser && currentUser.is_verified_seller));

  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const price = (l) => "$" + (Number.isInteger(Number(l.price_usd)) ? Number(l.price_usd) : Number(l.price_usd).toFixed(2));
  const usd = (l) => Number.isInteger(Number(l.price_usd)) ? Number(l.price_usd) : Number(l.price_usd).toFixed(2);
  const ETB_RATE = 160; /* $1 = 160 ብር (owner 2026-12-27) */
  const birr = (l) => Math.round(Number(l.price_usd) * ETB_RATE).toLocaleString("en-US") + " ብር";
  const isMine = (l) => String(l.id).startsWith("local-") ||
    (signedIn() && l.user_id != null && Number(l.user_id) === Number(currentUser.id));
  const coverOf = (l) => l.cover_image || (Array.isArray(l.images) && l.images[0]) || null;
  const imageCountOf = (l) => Array.isArray(l.images) && l.images.length
    ? l.images.length : Number(l.image_count || 0);

  function buildDoc(l) {
    return "<!doctype html><html><head><meta charset='utf-8'>" +
      "<meta name='viewport' content='width=device-width,initial-scale=1'><style>" +
      (l.css || "") + "</style></head><body>" + (l.html || "") +
      "<script>" + (l.js || "") + "<\/script></body></html>";
  }
  const all = () => localListings.concat(listings);

  /* Point a demo iframe at a listing. API listings carry no code, so the
     demo streams from /api/demo (watermarked + sandboxed server-side).
     srcdoc is used only when we legitimately hold the code locally:
     the seller's own local listing, or seed.json static-preview mode. */
  function setDemoFrame(frame, l) {
    if (!frame || !l) return;
    if (l.html != null && (String(l.id).startsWith("local-") || !dbMode)) {
      frame.removeAttribute("src");
      frame.srcdoc = buildDoc(l);
    } else {
      frame.removeAttribute("srcdoc");
      frame.src = "/api/demo?id=" + encodeURIComponent(l.id);
    }
  }

  /* ---------- Google sign-in ---------- */
  function saveSession(token, user) {
    sessionToken = token; currentUser = user;
    try {
      if (token) {
        localStorage.setItem("codemen_session", token);
        localStorage.setItem("codemen_user", JSON.stringify(user));
      } else {
        localStorage.removeItem("codemen_session");
        localStorage.removeItem("codemen_user");
      }
    } catch (e) {}
    renderAuth();
  }

  async function onGoogleCredential(response) {
    const credential = response && response.credential;
    if (!credential) return;
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ credential })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.token && data.user) {
        saveSession(data.token, data.user);
        toast("👋 Welcome, " + (data.user.name || "seller") + "!");
        render(); renderMyListings(); loadOrders(); loadNotifications(); loadVerify();
        if (buyListing && $("#buyModal") && !$("#buyModal").classList.contains("hidden")) openBuy(buyListing);
      } else if (r.status === 503) {
        toast("Sign-in opens soon — almost there");
      } else {
        toast(data.error || "Google sign-in failed. Please try again.");
      }
    } catch (e) {
      toast("Sign-in opens soon — almost there");
    }
  }

  function initGoogle() {
    const googleBtns = ["#googleBtn", "#googleBtnSell", "#googleBtnBuy",
      "#googleBtnOrders", "#googleBtnProfile"];
    const soonNotes = ["#authSoon", "#authSoonSell", "#authSoonBuy",
      "#authSoonOrders", "#authSoonProfile"];
    if (!GOOGLE_CLIENT_ID) {
      /* No client ID yet: show the "opens soon" note, hide empty buttons. */
      googleBtns.forEach((sel) => tog(sel, true));
      if (!signedIn()) soonNotes.forEach((sel) => tog(sel, false));
      return;
    }
    let tries = 0;
    const wait = setInterval(() => {
      tries++;
      if (window.google && google.accounts && google.accounts.id) {
        clearInterval(wait);
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: onGoogleCredential,
          /* Redirect mode: full-page round trip via /api/auth-google.
             The popup flow can strand mobile Chrome on a blank
             accounts.google.com page; redirect always comes back.
             callback stays for any popup path GIS still chooses. */
          ux_mode: "redirect",
          login_uri: window.location.origin + "/api/auth-google",
          auto_select: false
        });
        const opts = { theme: "filled_black", text: "continue_with", shape: "pill", size: "large" };
        /* header: icon-only Google button whenever the hamburger shows
           (<=820px) so the topbar stays one clean row on every page */
        const headerOpts = window.innerWidth <= 820
          ? { theme: "filled_black", type: "icon", shape: "circle", size: "large", width: 40 }
          : opts;
        googleBtns.forEach((sel) => {
          const el = $(sel);
          if (!el) return;
          if (sel === "#googleBtn") {
            google.accounts.id.renderButton(el, headerOpts);
          } else {
            /* gate buttons: never wider than their card (360px phones) */
            const w = Math.min(320, el.clientWidth || 320);
            google.accounts.id.renderButton(el, Object.assign({}, opts, { width: w }));
          }
        });
        renderAuth();
      } else if (tries > 60) {
        clearInterval(wait); /* GSI blocked/offline — page keeps working */
        if (!signedIn()) soonNotes.forEach((sel) => tog(sel, false));
      }
    }, 150);
  }

  /* Header chip + drawer user-card name, with green ✓ when verified. */
  function renderUserNames() {
    if (!signedIn()) return;
    const html = esc(currentUser.name || currentUser.email || "") +
      verifiedCheck(currentUserVerified());
    const un = $("#userName"); if (un) un.innerHTML = html;
    const dn = $("#drawerName"); if (dn) dn.innerHTML = html;
  }

  function renderAuth() {
    const inNow = signedIn();
    tog("#googleBtn", inNow || !GOOGLE_CLIENT_ID);
    tog("#userChip", !inNow);
    if (inNow) {
      ["#authSoon", "#authSoonSell", "#authSoonBuy", "#authSoonOrders", "#authSoonProfile"]
        .forEach((sel) => tog(sel, true));
      renderUserNames();
      const av = $("#userAvatar");
      if (av) {
        if (currentUser.picture) { av.src = currentUser.picture; av.classList.remove("hidden"); }
        else av.classList.add("hidden");
      }
      const fillIf = (sel, val) => { const el = $(sel); if (el && val && !el.value) el.value = val; };
      fillIf("#sSeller", currentUser.name);
      fillIf("#sContact", currentUser.contact);
      fillIf("#sPayAccount", currentUser.payment_account);
      if (currentUser.payment_method && $("#sPayMethod"))
        $("#sPayMethod").value = currentUser.payment_method;
      fillIf("#sPayName", currentUser.payment_name || currentUser.name);
      fillIf("#oName", currentUser.name);
    }
    /* Drawer identity + admin/sign-out rows */
    tog("#drawerUser", !inNow);
    tog("#drawerSignOut", !inNow);
    tog("#drawerAdmin", !isAdminUser());
    if (inNow) {
      const de = $("#drawerEmail"), da = $("#drawerAvatar");
      renderUserNames();
      if (de) de.textContent = currentUser.email || "";
      if (da) {
        if (currentUser.picture) { da.src = currentUser.picture; da.classList.remove("hidden"); }
        else da.classList.add("hidden");
      }
    }
    /* Signed-out gates on orders/profile pages */
    tog("#ordersGate", inNow);
    tog("#profileGate", inNow);
    /* Sell states: signed out -> Google gate; signed in + unverified ->
       ID verification panel; verified/admin (or no-DB fallback) -> form. */
    renderSellState();
    tog("#profile", !inNow);
    tog("#my-listings", !inNow);
    tog("#purchases", !inNow);
    tog("#to-approve", !inNow);
    tog("#adminVerify", !isAdminUser());
    tog("#bellBtn", !inNow);
    if (!inNow) {
      tog("#notifPanel", true);
      stopNotifPolling();
      notifState.notifications = []; notifState.unreadCount = 0; notifState.lastNotifId = null;
      verifyState = { status: "none", note: "", is_verified_seller: false, dbDown: false };
      verifyImages = { id: null, idBack: null, selfie: null };
      adminQueue = [];
      profileData = null; profileLoadedFor = null;
      socialState.favoriteIds = new Set(); socialState.favoriteListings = [];
      socialState.favoritesLoadedFor = null;
      if (socialState.sellerData) {
        socialState.sellerData.is_following = false;
        socialState.sellerData.is_self = false;
      }
      renderBell();
    }
    if (inNow) { restoreVerifyImages(); renderMyListings(); renderOrders(); renderProfile(); loadProfile(); loadFavorites(); if (socialState.sellerData) loadSeller(); startNotifPolling(); maybeSyncPush(); }
    else { myPurchases = []; sellerOrders = []; notifState.pushSyncUserId = null; updatePushUI(); }
    scrollToHashSection(); /* late sign-in: section just became visible */
    if (typeof phase2 !== "undefined") phase2.onAuth();
    if (typeof phase3 !== "undefined") phase3.onAuth();
    if (typeof phase3b !== "undefined") phase3b.onAuth();
    /* phase3c.onAuth runs via phase2.onAuth (community extras) */
  }

  function renderSellState() {
    if (!$("#sellGate")) return; /* sell page only */
    const inNow = signedIn();
    const sell = canSell();
    $("#sellGate").classList.toggle("hidden", inNow);
    $("#verifyGate").classList.toggle("hidden", !inNow || sell);
    $("#sellForm").classList.toggle("hidden", !sell);
    $("#sellVerifiedChip").classList.toggle("hidden",
      !(inNow && (isAdminUser() || verifyState.is_verified_seller ||
        (currentUser && currentUser.is_verified_seller))));
    if (inNow && !sell) {
      const pending = verifyState.status === "pending";
      const rejected = verifyState.status === "rejected";
      $("#verifyPending").classList.toggle("hidden", !pending);
      $("#verifyForm").classList.toggle("hidden", pending);
      const rej = $("#verifyRejected");
      rej.classList.toggle("hidden", !rejected);
      if (rejected) rej.textContent = "❌ Your last verification was rejected" +
        (verifyState.note ? ": " + verifyState.note : ".") +
        " Please upload clearer photos and apply again.";
    }
  }

  /* Shared sign-out: header button (desktop) + profile Log out.
     On phones the header button is hidden for space — tapping the
     avatar opens the profile, where Log out lives. */
  async function signOut() {
    const token = sessionToken;
    clearStoredVerifyImages(); /* ID photos never linger after sign-out */
    verifyImages = { id: null, idBack: null, selfie: null };
    /* Remove this device's push subscription first (with the still
       valid token) so a shared phone never alerts the wrong account. */
    removePushOnSignOut(token);
    saveSession(null, null);
    render(); renderMyListings(); renderFavorites(); renderSeller();
    toast(t("logged_out"));
    if (window.google && google.accounts && google.accounts.id) {
      try { google.accounts.id.disableAutoSelect(); } catch (e) {}
    }
    if (token) {
      try {
        await fetch("/api/auth", { method: "DELETE", headers: { authorization: "Bearer " + token } });
      } catch (e) {}
    }
  }
  on("#signOutBtn", "click", signOut);

  /* Confirm a restored session with the server (expired/revoked -> sign out). */
  async function verifySession() {
    if (!sessionToken) return;
    try {
      const r = await fetch("/api/auth", { headers: authHeaders() });
      if (r.ok) {
        const data = await r.json().catch(() => ({}));
        if (data.user) { currentUser = data.user; renderAuth(); render(); loadOrders(); loadNotifications(); loadVerify(); }
      } else if (r.status === 401) {
        saveSession(null, null); render();
      }
      /* 503/network: keep cached session, page keeps working */
    } catch (e) {}
  }

  /* Return leg of the GIS redirect flow: /api/auth-google sends the
     browser back to /#auth=<sessionToken> (or /#auth-error=<reason>).
     Store the token under the same key as the popup flow, confirm it
     with GET /api/auth, and scrub the hash so the token never lingers
     in the address bar/history. Returns true if a hash was handled. */
  function handleAuthHash() {
    const hash = window.location.hash || "";
    const cleanHash = () => {
      try {
        history.replaceState(null, "",
          window.location.pathname + window.location.search);
      } catch (e) {}
    };
    if (hash.startsWith("#auth-error=")) {
      cleanHash();
      toast("Sign-in failed — please try again");
      return true;
    }
    if (!hash.startsWith("#auth=")) return false;
    const token = decodeURIComponent(hash.slice("#auth=".length)).trim();
    cleanHash();
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      toast("Sign-in failed — please try again");
      return true;
    }
    sessionToken = token;
    try { localStorage.setItem("codemen_session", token); } catch (e) {}
    (async () => {
      try {
        const r = await fetch("/api/auth", { headers: authHeaders() });
        const data = await r.json().catch(() => ({}));
        if (r.ok && data.user) {
          saveSession(token, data.user);
          toast("👋 Welcome, " + (data.user.name || "seller") + "!");
          render(); renderMyListings(); loadOrders(); loadNotifications(); loadVerify();
        } else if (r.status === 401) {
          saveSession(null, null); render();
          toast("Sign-in failed — please try again");
        }
        /* 503/network: keep the token; verifySession on next load retries */
      } catch (e) { /* keep token, page keeps working */ }
    })();
    return true;
  }

  /* ---------- load ---------- */
  async function load() {
    let source = null;
    try {
      const r = await fetch("/api/listings", { headers: { accept: "application/json" } });
      if (r.ok) {
        const data = await r.json();
        if (Array.isArray(data.listings)) { listings = data.listings; source = data.source; }
      }
    } catch (e) { /* fall through to seed */ }
    if (!listings.length) {
      try {
        const r = await fetch("seed.json");
        if (r.ok) { listings = await r.json(); source = "seed"; }
      } catch (e) { /* grid shows empty state */ }
    }
    if (source === "seed" && $("#dbNote")) {
      const note = $("#dbNote");
      note.textContent = "Showing starter listings — full marketplace publishing opens soon.";
      note.classList.remove("hidden");
    }
    dbMode = source === "database";
    /* Hero keeps a live demo: prefer a starter listing (no screenshots). */
    const heroListing = listings.find((l) => !l.cover_image && !(l.images && l.images.length)) || listings[0];
    if (heroListing) setDemoFrame($("#heroFrame"), heroListing);
    if ($("#searchInput") && query && !$("#searchInput").value)
      $("#searchInput").value = query;
    render();
    phase3.afterLoad();
    phase3b.afterLoad();
    phase2.renderHome(); /* trending + top sellers (home/explore) */
    phase2.renderComposer(); /* attach-my-product options */
    renderMyListings();
    listingsLoaded = true;
    scrollToHashSection();
    loadSeller();
    loadFavorites();
    openDeepLink();
    if (signedIn()) { loadOrders(); loadNotifications(); loadVerify(); }
  }

  /* ---------- marketplace ---------- */
  function cardHTML(l) {
    const mine = isMine(l);
    /* User reviews win over the legacy seed rating once they exist. */
    const rating = Number(l.review_count) > 0
      ? '<span><span class="star">★</span> <b>' + esc(Number(l.avg_rating).toFixed(1)) +
        "</b> (" + esc(l.review_count) + ")</span>"
      : l.rating != null ? '<span><span class="star">★</span> <b>' + esc(l.rating) + "</b></span>" : "";
    const sales = l.sales ? "<span><b>" + esc(l.sales) + "</b> sales</span>" : "";
    const tags = (l.tags || []).slice(0, 3).map((tag) =>
      '<a class="tag-chip" href="/market?q=' + encodeURIComponent(tag) + '">' +
      esc(tag) + "</a>").join("");
    const cover = coverOf(l), count = imageCountOf(l);
    const thumb = cover
      ? '<img class="thumb-img" src="' + cover + '" alt="' + esc(l.title) + ' screenshot" loading="lazy" decoding="async">' +
        (count > 1 ? '<span class="img-count">🖼 ' + count + "</span>" : "")
      : '<iframe title="Live preview of ' + esc(l.title) + '" sandbox="allow-scripts" loading="lazy"></iframe>' +
        '<span class="demo-tag">▶ live demo</span>';
    return '<article class="card" data-id="' + esc(l.id) + '" tabindex="0" role="button" aria-label="Open ' + esc(l.title) + '">' +
      '<div class="thumb">' + thumb + favBtnHTML(l) +
      (l.pinned ? '<span class="badge pinned-badge">' + t("pinned_badge") + "</span>" : "") +
      '<span class="badge' + (mine ? " new" : "") + (l.pinned ? " below-pin" : "") + '">' +
        (mine ? "✨ YOURS" : esc(l.category)) + "</span>" +
      "</div>" +
      '<div class="card-body"><h3>' + esc(l.title) + "</h3><p>" + esc(l.description) + "</p>" +
      (tags ? '<div class="tags">' + tags + "</div>" : "") +
      '<div class="card-meta">' + rating + sales + viewsHTML(l) +
      "<span>by " + sellerNameHTML(l) + "</span></div>" +
      '<div class="card-foot">' + phase3.priceHTML(l) +
      '<button class="btn btn-ghost btn-sm" data-act="demo" type="button">' + (cover ? "🖼 View" : "▶ Demo") + "</button>" +
      '<button class="btn btn-accent btn-sm" data-act="buy" type="button">Buy →</button></div>' +
      "</div></article>";
  }

  /* Wire card clicks in any grid (market/home, seller shop, favorites):
     ♥ toggles favorite, seller name navigates to the shop, Buy opens
     checkout, anywhere else opens the detail modal. */
  function bindCards(container, list) {
    if (!container) return;
    container.querySelectorAll(".card").forEach((card) => {
      const l = (list || all()).find((x) => String(x.id) === card.dataset.id) ||
        all().find((x) => String(x.id) === card.dataset.id);
      if (!l) return;
      const f = card.querySelector("iframe");
      if (f) setDemoFrame(f, l);
      card.addEventListener("click", (e) => {
        if (e.target.closest(".seller-link,.tag-chip")) return; /* navigation */
        const fav = e.target.closest("[data-fav]");
        if (fav) { e.stopPropagation(); toggleFavorite(l); return; }
        const act = e.target.closest("[data-act]");
        if (act && act.dataset.act === "buy") { e.stopPropagation(); openBuy(l); }
        else openDetail(l);
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.target.closest("a,button")) openDetail(l);
      });
    });
  }

  function render() {
    if (!grid) return; /* home + market only */
    let list = phase3.applyMarketFilters(all().filter((l) =>
      phase3.isLive(l) &&
      (activeCat === "all" || l.category === activeCat ||
       (activeCat === "favorites" && isFavorite(l))) &&
      (!query || (l.title + " " + l.description + " " + l.category + " " +
        l.seller_name + " " + (l.seller_username || "") + " " +
        (Array.isArray(l.tags) ? l.tags.join(" ") : l.tags || ""))
        .toLowerCase().includes(query.replace(/^@/, "")))));
    /* Paid pins stay above EVERYTHING — even newer products and in
       every sort order (owner direction). Within pinned/unpinned,
       the chosen sort applies; newest breaks ties by id desc. */
    const byNewest = (a, b) =>
      String(b.created_at || "").localeCompare(String(a.created_at || "")) ||
      (Number(b.id) || 0) - (Number(a.id) || 0);
    let bySort;
    if (activeSort === "price-low") bySort = (a, b) => a.price_usd - b.price_usd || byNewest(a, b);
    else if (activeSort === "price-high") bySort = (a, b) => b.price_usd - a.price_usd || byNewest(a, b);
    else if (activeSort === "newest") bySort = byNewest;
    else bySort = (a, b) => phase3.compareSort(activeSort, a, b, byNewest) ||
      (b.sales || 0) - (a.sales || 0) || byNewest(a, b);
    list.sort((a, b) => ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)) || bySort(a, b));

    const limit = Number(grid.dataset.limit || 0);
    if (limit > 0) list = list.slice(0, limit); /* home: latest 6 */
    grid.innerHTML = list.map(cardHTML).join("");
    tog("#emptyMsg", list.length > 0);
    if ($("#statListings")) $("#statListings").textContent = phase3.liveList().length;
    bindCards(grid, list);
  }

  on("#searchInput", "input", (e) => { query = e.target.value.trim().toLowerCase(); render(); });
  on("#sortSelect", "change", (e) => { activeSort = e.target.value; render(); });
  document.querySelectorAll("#catRow .cat").forEach((c) =>
    c.classList.toggle("active", c.dataset.cat === activeCat));
  on("#catRow", "click", (e) => {
    const b = e.target.closest(".cat"); if (!b) return;
    if (b.dataset.cat === "favorites" && !signedIn()) {
      toast(t("fav_signin")); return;
    }
    document.querySelectorAll(".cat").forEach((c) => c.classList.remove("active"));
    b.classList.add("active"); activeCat = b.dataset.cat; render();
  });

  /* ---------- my listings: edit + delete anytime ---------- */
  function renderMyListings() {
    if (!signedIn() || !$("#myGrid")) return; /* sell page only */
    /* Admin also manages the KEDRE TECH starter (seed) listings here. */
    const mine = all().filter((l) => isMine(l) ||
      (isAdminUser() && l.user_id == null));
    $("#myEmpty").classList.toggle("hidden", mine.length > 0);
    $("#myGrid").innerHTML = mine.map((l) =>
      '<div class="my-card">' +
      "<div><h3>" + esc(l.title) + "</h3>" +
      '<p class="muted">' + esc(l.category) + " · " + price(l) + " · " + birr(l) +
      " · 👁 " + esc(Number(l.views || 0).toLocaleString("en-US")) +
      " " + t("views_word") +
      (l.zip_size ? " · 📦 " + fmtSize(Number(l.zip_size)) : "") +
      (l.payment_method ? " · paid via " + esc(l.payment_method) : "") +
      (l.pinned ? " · " + t("pinned_badge") : "") +
      phase3.statusBadgeHTML(l) +
      (l.user_id == null && !String(l.id).startsWith("local-")
        ? " · " + t("seed_listing") : "") + "</p></div>" +
      '<span class="my-actions">' + phase3.myActionsHTML(l) +
      phase3b.boostButtonHTML(l) +
      '<button class="btn btn-ghost btn-sm" data-edit="' + esc(l.id) +
        '" type="button">' + t("edit_btn") + "</button>" +
      '<button class="btn btn-danger btn-sm my-del" data-del="' + esc(l.id) +
        '" type="button">' + t("delete_btn") + "</button></span>" +
      "</div>").join("");
    $("#myGrid").querySelectorAll("[data-edit]").forEach((btn) =>
      btn.addEventListener("click", () => startEdit(btn.dataset.edit)));
    $("#myGrid").querySelectorAll("[data-del]").forEach((btn) =>
      btn.addEventListener("click", () => openDeleteModal(btn.dataset.del)));
  }

  /* Edit reuses the sell form: prefill everything, show existing
     screenshots (remove/add up to 5), ZIP optional replace. */
  async function startEdit(id) {
    let l = all().find((x) => String(x.id) === String(id));
    if (!l || !$("#sellForm")) return;
    if (!String(id).startsWith("local-")) {
      try {
        const r = await fetch("/api/listings?id=" + encodeURIComponent(id),
          { headers: Object.assign({ accept: "application/json" }, authHeaders()) });
        const data = await r.json().catch(() => ({}));
        if (r.ok && data.listing) l = Object.assign({}, l, data.listing);
      } catch (e) { /* fall back to list data already loaded */ }
    }
    editingId = l.id;
    editingListing = l;
    sellImagesDirty = false;
    sellImages = Array.isArray(l.images) ? l.images.slice(0, 5) : [];
    sellZipFile = null; sellZipUploaded = null;
    $("#sTitle").value = l.title || "";
    $("#sCat").value = l.category || $("#sCat").value;
    $("#sPrice").value = l.price_usd != null ? Number(l.price_usd) : "";
    $("#sSeller").value = l.seller_name || currentUser.name || "";
    $("#sContact").value = l.seller_contact || "";
    $("#sDesc").value = l.description || "";
    phase3.fillSellExtras(l);
    /* Seed listings carry no payment account — prefill KEDRE TECH's. */
    const pay = l.payment_method
      ? { method: l.payment_method, account: l.payment_account || "", name: l.payment_name || "" }
      : KEDRE_PAYMENTS[0];
    $("#sPayMethod").value = pay.method;
    $("#sPayAccount").value = pay.account;
    $("#sPayName").value = pay.name;
    const btn = $("#publishBtn");
    btn.dataset.i18n = "save_changes";
    btn.textContent = t("save_changes");
    tog("#cancelEditBtn", false);
    const banner = $("#editBanner");
    if (banner) {
      banner.textContent = t("editing_listing") + " “" + (l.title || "") + "”";
      banner.classList.remove("hidden");
    }
    setMsg("#sellMsg", "", "");
    renderShotPreviews(); updateShotHint(); renderZipFile();
    $("#sellForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function resetSellForm() {
    const form = $("#sellForm");
    if (form) form.reset();
    sellImages = []; sellZipFile = null; sellZipUploaded = null;
    sellImagesDirty = false;
    editingId = null; editingListing = null;
    if (typeof phase3 !== "undefined") phase3.resetSellExtras();
    setZipProgress(null);
    renderShotPreviews(); updateShotHint(); renderZipFile();
    const btn = $("#publishBtn");
    if (btn) {
      btn.disabled = false;
      btn.dataset.i18n = "publish_btn";
      btn.textContent = t("publish_btn");
    }
    tog("#cancelEditBtn", true);
    tog("#editBanner", true);
    if (currentUser) {
      if ($("#sSeller")) $("#sSeller").value = currentUser.name || "";
      if ($("#sPayName")) $("#sPayName").value = currentUser.name || "";
    }
  }
  on("#cancelEditBtn", "click", () => {
    resetSellForm();
    setMsg("#sellMsg", "", "");
    const mine = $("#my-listings");
    if (mine) mine.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* Delete warning modal (never browser confirm). */
  function openDeleteModal(id) {
    const l = all().find((x) => String(x.id) === String(id));
    if (!l || !$("#deleteModal")) return;
    pendingDeleteId = id;
    $("#deleteTitle").textContent = t("delete_title");
    $("#deleteCancelBtn").textContent = t("cancel_btn");
    $("#deleteConfirmBtn").textContent = t("delete_confirm");
    $("#deleteModal").classList.remove("hidden");
    $("#deleteCancelBtn").focus();
  }
  function closeDeleteModal() {
    pendingDeleteId = null;
    tog("#deleteModal", true);
  }
  on("#deleteCancelBtn", "click", closeDeleteModal);
  on("#deleteClose", "click", closeDeleteModal);
  on("#deleteModal", "click", (e) => {
    if (e.target === $("#deleteModal")) closeDeleteModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDeleteModal();
  });
  on("#deleteConfirmBtn", "click", async () => {
    const id = pendingDeleteId;
    closeDeleteModal();
    if (id != null) await deleteListing(id);
  });

  async function deleteListing(id) {
    const l = all().find((x) => String(x.id) === String(id));
    if (!l) return;
    if (String(id).startsWith("local-")) {
      localListings = localListings.filter((x) => String(x.id) !== String(id));
      try { localStorage.setItem("codemen_my", JSON.stringify(localListings)); } catch (e) {}
      if (String(editingId) === String(id)) resetSellForm();
      toast(t("listing_deleted")); render(); renderMyListings(); return;
    }
    try {
      const r = await fetch("/api/listings?id=" + encodeURIComponent(id), {
        method: "DELETE", headers: authHeaders()
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        listings = listings.filter((x) => String(x.id) !== String(id));
        if (String(editingId) === String(id)) resetSellForm();
        toast(t("listing_deleted")); render(); renderMyListings();
      } else if (r.status === 401) {
        saveSession(null, null); toast("Please Continue with Google again.");
      } else {
        toast(data.error || "Could not delete. Please try again.");
      }
    } catch (e) {
      toast("Could not delete — check your connection.");
    }
  }

  /* Favorites/seller-shop factory lives in lang.js (push size). */
  const social = window.CODEMEN_SOCIAL({
    $: $, tog: tog, t: t, esc: esc, cardHTML: cardHTML,
    bindCards: bindCards, render: render, signedIn: signedIn,
    authHeaders: authHeaders, saveSession: saveSession, toast: toast,
    verifiedCheck: verifiedCheck, starsHTML: starsHTML,
    reviewDate: reviewDate, paintDetailFav: paintDetailFav,
    openDetail: openDetail, all: all, isFavorite: isFavorite,
    getDbMode: () => dbMode, getCurrentUser: () => currentUser,
    getCurrent: () => current, getListings: () => listings,
    pushListing: (l) => listings.push(l),
    getActiveCat: () => activeCat, getLang: () => lang,
    PAGE: PAGE, state: socialState
  });
  const { loadFavorites, toggleFavorite, renderFavorites,
    loadSeller, renderSeller, toggleFollow, openDeepLink } = social;

  /* Phase 3 stage C factory (photo/poll/locked posts, groups,
     stories) lives in lang.js; phase2 delegates community extras
     to it. Created first; it reaches phase2 lazily via getPhase2. */
  const phase3c = window.CODEMEN_PHASE3C({
    $: $, t: t, esc: esc, signedIn: signedIn,
    authHeaders: authHeaders, saveSession: saveSession, toast: toast,
    verifiedCheck: verifiedCheck,
    getCurrentUser: () => currentUser, isAdminUser: isAdminUser,
    getPhase2: () => phase2, PAGE: PAGE
  });

  /* Phase 2 factory (community/chat/dashboard) lives in lang.js. */
  const phase2 = window.CODEMEN_PHASE2({
    $: $, tog: tog, t: t, esc: esc, cardHTML: cardHTML,
    bindCards: bindCards, signedIn: signedIn, authHeaders: authHeaders,
    saveSession: saveSession, toast: toast, verifiedCheck: verifiedCheck,
    price: price, birr: birr, openDetail: openDetail, all: all,
    getCurrentUser: () => currentUser, isAdminUser: isAdminUser,
    getProfileData: () => profileData, copyText: copyText,
    PAGE: PAGE, getLang: () => lang, extras: phase3c
  });

  /* Phase 3 stage A factory (explore/search/filters/handles/cover/
     tags/compare-at/status/report) lives in lang.js. */
  const phase3 = window.CODEMEN_PHASE3({
    $: $, tog: tog, t: t, esc: esc, cardHTML: cardHTML,
    bindCards: bindCards, render: render,
    renderMyListings: renderMyListings, signedIn: signedIn,
    authHeaders: authHeaders, saveSession: saveSession, toast: toast,
    verifiedCheck: verifiedCheck, price: price, birr: birr, all: all,
    getCurrentUser: () => currentUser, isMine: isMine,
    getDbMode: () => dbMode,
    updateListing: (l) => {
      const at = listings.findIndex((x) => String(x.id) === String(l.id));
      if (at >= 0) listings[at] = Object.assign({}, listings[at], l);
      else listings.unshift(l);
    },
    mergeListings: (list) => list.forEach((l) => {
      const at = listings.findIndex((x) => String(x.id) === String(l.id));
      if (at >= 0) listings[at] = Object.assign({}, listings[at], l);
      else listings.push(l);
    }),
    loadTopSellers: phase2.loadTopSellers, PAGE: PAGE
  });

  /* Phase 3 stage B factory (affiliate/boost/notifications/
     support/ticker/recent) lives in phase3.js. */
  const phase3b = window.CODEMEN_PHASE3B({
    $: $, tog: tog, t: t, esc: esc, cardHTML: cardHTML,
    bindCards: bindCards, signedIn: signedIn, authHeaders: authHeaders,
    saveSession: saveSession, toast: toast, all: all,
    getCurrentUser: () => currentUser, isMine: isMine,
    getDbMode: () => dbMode,
    getProfileData: () => profileData, copyText: copyText,
    renderMyListings: renderMyListings,
    getOpenNotification: () => notif.openNotification, PAGE: PAGE
  });

  /* ---------- detail modal (screenshots, or seed live demo) ---------- */
  function showGallery(images) {
    const gallery = $("#detailGallery"), frame = $("#detailFrame");
    frame.classList.add("hidden");
    frame.removeAttribute("src"); frame.srcdoc = "";
    gallery.classList.remove("hidden");
    $("#dLiveTag").classList.add("hidden");
    const main = $("#galleryMain");
    main.src = images[0];
    const thumbs = $("#galleryThumbs");
    thumbs.innerHTML = images.map((src, i) =>
      '<button class="gallery-thumb' + (i === 0 ? " active" : "") + '" type="button" data-gi="' + i +
      '" aria-label="Screenshot ' + (i + 1) + '"><img src="' + src + '" alt="" loading="lazy" decoding="async"></button>').join("");
    thumbs.querySelectorAll("[data-gi]").forEach((b) => b.addEventListener("click", () => {
      main.src = images[Number(b.dataset.gi)];
      thumbs.querySelectorAll(".gallery-thumb").forEach((x) =>
        x.classList.toggle("active", x === b));
    }));
  }
  function showDetailDemo(l) {
    $("#detailGallery").classList.add("hidden");
    const frame = $("#detailFrame");
    frame.classList.remove("hidden");
    $("#dLiveTag").classList.remove("hidden");
    setDemoFrame(frame, l);
  }
  /* ---------- product reviews (1-5 ⭐ + comments) ---------- */
  let myRatingPick = 0;
  function reviewsBox() {
    let box = $("#detailReviews");
    if (box) return box;
    const card = document.querySelector("#detailModal .modal-card");
    if (!card) return null;
    box = document.createElement("div");
    box.id = "detailReviews";
    box.className = "reviews-box";
    card.appendChild(box);
    return box;
  }
  function reviewDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString(lang === "am" ? "am-ET" : "en-GB",
        { day: "numeric", month: "short", year: "numeric" });
    } catch (e) { return ""; }
  }
  function renderReviews(l, data) {
    const box = reviewsBox();
    if (!box) return;
    const reviews = (data && data.reviews) || [];
    const avg = data ? data.avg_rating : l.avg_rating;
    const count = data ? data.review_count : l.review_count;
    const mine = data && data.my_review;
    myRatingPick = mine ? Number(mine.rating) : 0;
    /* Average line under the title. */
    let line = $("#dRating");
    if (!line) {
      line = document.createElement("p");
      line.id = "dRating";
      line.className = "d-rating";
      const title = $("#dTitle");
      if (title && title.parentNode) title.parentNode.insertBefore(line, title.nextSibling);
    }
    line.innerHTML = Number(count) > 0
      ? ratingLine({ avg_rating: avg, review_count: count }) +
        ' <span class="muted">' + t("reviews_count") + "</span>"
      : "";
    const list = reviews.length
      ? reviews.map((r) =>
          '<div class="review">' +
          (r.picture
            ? '<img class="review-ava" src="' + esc(r.picture) + '" alt="" loading="lazy" decoding="async">'
            : '<span class="review-ava review-initial">' +
              esc(String(r.name || "?").trim().charAt(0).toUpperCase() || "?") + "</span>") +
          '<div class="review-body"><p class="review-head"><b>' + esc(r.name) + "</b>" +
          verifiedCheck(r.is_verified_seller) +
          ' <span class="muted">· ' + esc(reviewDate(r.created_at)) + "</span></p>" +
          '<p class="review-stars">' + starsHTML(r.rating) + "</p>" +
          (r.comment ? '<p class="review-text">' + esc(r.comment) + "</p>" : "") +
          "</div></div>").join("")
      : '<p class="muted">' + t("reviews_none") + "</p>";
    let form;
    if (!dbMode || String(l.id).startsWith("local-")) {
      form = "";
    } else if (!signedIn()) {
      form = '<p class="hint">' + t("rate_signin") + "</p>";
    } else if (isMine(l)) {
      form = '<p class="hint">' + t("rate_own") + "</p>";
    } else {
      form =
        '<div class="rate-form"><p class="rate-title">' + t("rate_title") + "</p>" +
        '<div class="star-picker" id="starPicker" role="radiogroup" aria-label="' + t("rate_title") + '">' +
        [1, 2, 3, 4, 5].map((n) =>
          '<button type="button" class="star-btn' + (n <= myRatingPick ? " on" : "") +
          '" data-star="' + n + '" aria-label="' + n + ' ★">★</button>').join("") +
        "</div>" +
        '<textarea id="rateComment" rows="2" maxlength="500" placeholder="' +
          esc(t("rate_comment_ph")) + '">' + esc(mine ? mine.comment : "") + "</textarea>" +
        '<button class="btn btn-accent btn-sm" id="ratePost" type="button">' +
          (mine ? t("rate_update") : t("rate_post")) + "</button>" +
        '<p class="form-msg" id="rateMsg" role="status"></p></div>';
    }
    box.innerHTML =
      '<h4 class="reviews-h">' + t("reviews_title") +
      (Number(count) > 0 ? " · " + ratingLine({ avg_rating: avg, review_count: count }) : "") +
      "</h4>" + form + '<div class="reviews-list">' + list + "</div>";
    const picker = $("#starPicker");
    if (picker) {
      const paint = (n) => picker.querySelectorAll(".star-btn").forEach((b) =>
        b.classList.toggle("on", Number(b.dataset.star) <= n));
      picker.querySelectorAll(".star-btn").forEach((b) => {
        b.addEventListener("click", () => { myRatingPick = Number(b.dataset.star); paint(myRatingPick); });
        b.addEventListener("mouseenter", () => paint(Number(b.dataset.star)));
      });
      picker.addEventListener("mouseleave", () => paint(myRatingPick));
    }
    const post = $("#ratePost");
    if (post) post.addEventListener("click", () => postReview(l));
  }
  async function loadReviews(l) {
    const box = reviewsBox();
    if (!box) return;
    if (!dbMode || String(l.id).startsWith("local-") ||
        !Number.isInteger(Number(l.id))) {
      renderReviews(l, { reviews: [], avg_rating: l.avg_rating, review_count: l.review_count || 0, my_review: null });
      return;
    }
    renderReviews(l, null); /* instant shell with known avg/count */
    try {
      const r = await fetch("/api/reviews?listing_id=" + encodeURIComponent(l.id),
        { headers: authHeaders() });
      const data = await r.json().catch(() => ({}));
      if (r.ok && current === l) {
        l.avg_rating = data.avg_rating;
        l.review_count = data.review_count;
        renderReviews(l, data);
      }
    } catch (e) { /* shell stays */ }
  }
  async function postReview(l) {
    if (!myRatingPick) { setMsg("#rateMsg", t("rate_pick"), "err"); return; }
    const btn = $("#ratePost");
    if (btn) btn.disabled = true;
    try {
      const r = await fetch("/api/reviews", {
        method: "POST",
        headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
        body: JSON.stringify({
          listing_id: Number(l.id), rating: myRatingPick,
          comment: ($("#rateComment") && $("#rateComment").value || "").trim()
        })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        l.avg_rating = data.avg_rating;
        l.review_count = data.review_count;
        toast(t("rate_thanks"));
        render(); /* card ★ refresh */
        await loadReviews(l);
      } else if (r.status === 401) {
        saveSession(null, null); toast(t("signin_first"));
      } else {
        setMsg("#rateMsg", data.error || "Could not post review.", "err");
      }
    } catch (e) {
      setMsg("#rateMsg", "Could not post — check your connection.", "err");
    } finally {
      const b = $("#ratePost");
      if (b) b.disabled = false;
    }
  }

  /* Product view counter: once per listing per browser session
     (sessionStorage throttle), optimistic +1, server reconciles. */
  function trackView(l) {
    if (!dbMode || !Number.isInteger(Number(l.id))) return;
    let seen = [];
    try { seen = JSON.parse(sessionStorage.getItem("codemen_viewed") || "[]"); } catch (e) {}
    if (seen.includes(Number(l.id))) return;
    seen.push(Number(l.id));
    try { sessionStorage.setItem("codemen_viewed", JSON.stringify(seen.slice(-200))); } catch (e) {}
    l.views = Number(l.views || 0) + 1;
    fetch("/api/view", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ listing_id: Number(l.id) })
    }).then((r) => r.json().catch(() => ({}))).then((d) => {
      if (d && d.views != null) l.views = Number(d.views);
    }).catch(() => {});
  }

  function paintDetailFav(l) {
    const btn = $("#dFav");
    if (!btn) return;
    const onFav = isFavorite(l);
    btn.textContent = onFav ? "♥" : "♡";
    btn.classList.toggle("on", onFav);
    btn.setAttribute("aria-pressed", onFav ? "true" : "false");
  }

  /* Share: native share sheet where available, else copy the
     deep link (codemen.cv/market?listing=<id> opens this product). */
  async function shareListing(l) {
    const url = phase3b.shareUrl(l); /* + &ref= when affiliate */
    const text = l.title + " — " + price(l) + " · " + birr(l) + " on CodeMen";
    if (navigator.share) {
      try { await navigator.share({ title: l.title, text, url }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    copyText(url, t("link_copied"));
  }

  async function openDetail(l) {
    current = l;
    trackView(l);
    phase3b.recordRecent(l);
    $("#dCat").textContent = l.category;
    $("#dTitle").textContent = l.title;
    $("#dDesc").textContent = l.description || "";
    $("#dMeta").innerHTML =
      (Number(l.review_count) > 0
        ? "★ " + esc(Number(l.avg_rating).toFixed(1)) + " (" + esc(l.review_count) + ")  •  "
        : l.rating != null ? "★ " + esc(l.rating) + "  •  " : "") +
      (l.sales ? esc(l.sales) + " sales  •  " : "") +
      "👁 " + esc(Number(l.views || 0).toLocaleString("en-US")) +
      " " + t("views_word") + "  •  " +
      "Seller: " + sellerNameHTML(l) +
      (l.seller_contact ? "  •  " + esc(l.seller_contact) : "");
    paintDetailFav(l);
    phase2.paintDetailMessage(l);
    $("#dVerified").classList.toggle("hidden", !sellerVerified(l));
    const zipLine = $("#dZip");
    if (l.zip_size) {
      zipLine.textContent = "📦 " + (l.zip_name ? l.zip_name + " · " : "ZIP · ") +
        fmtSize(Number(l.zip_size)) + " — download after seller approval";
      zipLine.classList.remove("hidden");
    } else zipLine.classList.add("hidden");
    $("#dPrice").innerHTML = phase3.detailPriceHTML(l);
    $("#dBuy").textContent = "Buy now →";
    phase3.paintDetail(l);
    phase3b.paintDetailAffiliate(l);
    $("#dUrl").textContent = "codemen.cv — " + l.title;
    show("#detailModal");
    loadReviews(l);
    const localImages = Array.isArray(l.images) ? l.images.filter(Boolean) : [];
    if (localImages.length) { showGallery(localImages); return; }
    if (coverOf(l) || imageCountOf(l) > 0) {
      /* Show the cover now, then load the full gallery. */
      showGallery([coverOf(l)].filter(Boolean));
      if (dbMode && Number.isInteger(Number(l.id))) {
        try {
          const r = await fetch("/api/listings?id=" + encodeURIComponent(l.id));
          if (r.ok) {
            const data = await r.json();
            const imgs = data.listing && Array.isArray(data.listing.images)
              ? data.listing.images.filter(Boolean) : [];
            if (imgs.length && current === l) showGallery(imgs);
          }
        } catch (e) { /* cover stays */ }
      }
      return;
    }
    showDetailDemo(l);
  }
  on("#detailClose", "click", () => hide("#detailModal", "#detailFrame"));
  on("#dBuy", "click", () => { if (current) { hide("#detailModal", "#detailFrame"); openBuy(current); } });
  on("#dFav", "click", () => { if (current) toggleFavorite(current); });
  on("#dShare", "click", () => { if (current) shareListing(current); });

  /* ---------- buy / order ---------- */
  function payRowHTML(p) {
    const small = p.account.length > 20 ? " small" : "";
    const sub = p.method === "USDT" ? " <small>TRC20</small>" : "";
    return '<button class="pay-row" type="button" data-copy="' + esc(p.account) + '">' +
      '<span class="pay-name">' + esc(PAY_ICON[p.method] || p.method) + sub + "</span>" +
      '<span class="pay-acct' + small + '">' + esc(p.account) + "</span>" +
      '<span class="pay-holder">' + esc(p.name || "") + " · tap to copy</span></button>";
  }

  function openBuy(l) {
    if (!phase3.isLive(l)) { toast(t("not_live_note")); return; }
    buyListing = l;
    $("#buySummary").innerHTML = "<b>" + esc(l.title) + "</b> — <b>" + price(l) + " · " + birr(l) + "</b> one-time" +
      '<br><span class="sub">Seller: ' + sellerNameHTML(l) +
      " • 🔒 ZIP unlocks after seller approval</span>";
    $("#buyVerified").classList.toggle("hidden", !sellerVerified(l));
    $("#buySeller").textContent = l.seller_contact ? "Seller contact: " + l.seller_contact : "";
    /* Buyers must sign in first (order + download tie to their account).
       In no-DB fallback mode the guest order form stays, as before. */
    const gated = dbMode && !signedIn() && !!GOOGLE_CLIENT_ID;
    $("#buyGate").classList.toggle("hidden", !gated);
    $("#orderForm").classList.toggle("hidden", gated);
    $("#buyDone").classList.add("hidden");
    setMsg("#orderMsg", "", "");
    if (signedIn() && !$("#oName").value) $("#oName").value = currentUser.name || "";

    const hasOwnPayment = !!(l.payment_method && l.payment_account);
    if (hasOwnPayment) {
      /* Seller's own chosen payment account. */
      const p = { method: l.payment_method, account: l.payment_account, name: l.payment_name || l.seller_name };
      $("#payAmount").innerHTML = p.method === "USDT"
        ? "Pay the seller <b>" + usd(l) + " USDT</b> (TRC20)"
        : "Pay the seller <b>" + birr(l) + "</b> with " + esc(p.method);
      $("#payRows").innerHTML = payRowHTML(p);
      $("#paySteps").innerHTML =
        "<li>Pay the seller's " + esc(p.method) + " account above</li>" +
        "<li>Send the screenshot / transaction ID to the seller" +
        (l.seller_contact ? " (" + esc(l.seller_contact) + ")" : "") + " and/or @kedres</li>" +
        "<li>Seller approves → download the ZIP from <b>My purchases</b></li>";
      $("#oMethod").value = p.method;
    } else {
      /* Starter listing — KEDRE TECH accounts, all three methods. */
      $("#payAmount").innerHTML = "Pay <b>" + birr(l) + "</b> with Telebirr / CBE — or <b>" + usd(l) + " USDT</b>";
      $("#payRows").innerHTML = KEDRE_PAYMENTS.map(payRowHTML).join("");
      $("#paySteps").innerHTML =
        "<li>Pay with Telebirr, CBE or USDT</li>" +
        "<li>Send the screenshot / transaction ID on Telegram or WhatsApp</li>" +
        "<li>We approve → download the ZIP from <b>My purchases</b></li>";
    }
    show("#buyModal");
  }
  on("#buyClose", "click", () => hide("#buyModal"));

  /* tap a payment account -> copy only the number / address (like Applywork) */
  on("#payRows", "click", async (e) => {
    const row = e.target.closest(".pay-row");
    if (!row) return;
    const value = row.dataset.copy;
    try { await navigator.clipboard.writeText(value); toast("Copied ✓ " + value); }
    catch (err) { toast(value); }
  });

  on("#orderForm", "submit", async (e) => {
    e.preventDefault();
    if (!buyListing) return;
    const btn = $("#orderBtn");
    btn.disabled = true; btn.textContent = "Sending…";
    setMsg("#orderMsg", "", "");
    let sent = false, note = "";
    if (Number.isInteger(Number(buyListing.id))) {
      try {
        const r = await fetch("/api/orders", {
          method: "POST",
          headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
          body: JSON.stringify({
            listing_id: Number(buyListing.id),
            buyer_name: $("#oName").value.trim(),
            buyer_phone: $("#oPhone").value.trim(),
            message: "[" + $("#oMethod").value + "] " + $("#oMsg").value.trim(),
            ...phase3b.orderRefPayload(buyListing)
          })
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok) sent = true;
        else if (r.status === 400) note = data.error || "Please check your name and phone.";
        else if (r.status === 401) {
          saveSession(null, null);
          note = "Continue with Google to buy — your download is tied to your account.";
          if (GOOGLE_CLIENT_ID) {
            $("#buyGate").classList.remove("hidden");
            $("#orderForm").classList.add("hidden");
          }
        }
      } catch (err) { /* offline / static preview */ }
    }
    btn.disabled = false; btn.textContent = "Send order →";
    if (note) { setMsg("#orderMsg", note, "err"); return; }
    $("#orderForm").classList.add("hidden");
    $("#buyDone").classList.remove("hidden");
    $("#buyDoneText").textContent = sent
      ? "⏳ Seller approval pending. Pay with " + $("#oMethod").value + " using the account above and send your screenshot / transaction ID to the seller. After approval, download the ZIP from My purchases:"
      : "Almost there — pay with " + $("#oMethod").value + " using the account above, then send your screenshot / transaction ID to the seller:";
    toast(sent ? "✅ Order sent — awaiting seller approval" : "One tap left — message us to finish");
    if (sent) { loadOrders(); loadNotifications(); }
  });

  /* ---------- my purchases + orders to approve ---------- */
  const STATUS_CHIP = {
    pending: '<span class="chip chip-pending">⏳ Pending seller approval</span>',
    approved: '<span class="chip chip-approved">✅ Approved</span>',
    rejected: '<span class="chip chip-rejected">❌ Rejected</span>'
  };
  const orderMethod = (o) => {
    const m = /^\[([^\]]+)\]/.exec(o.message || "");
    return m ? m[1] : "";
  };
  const orderAmount = (o) => o.price_usd == null ? "" :
    price(o) + " · " + birr(o);

  async function loadOrders() {
    if (!signedIn()) return;
    try {
      const [rb, rs] = await Promise.all([
        fetch("/api/orders?mine=buyer", { headers: authHeaders() }),
        fetch("/api/orders?mine=seller", { headers: authHeaders() })
      ]);
      if (rb.ok) myPurchases = (await rb.json()).orders || [];
      if (rs.ok) sellerOrders = (await rs.json()).orders || [];
      if (rb.status === 401 || rs.status === 401) { saveSession(null, null); render(); }
    } catch (e) { /* keep last known lists */ }
    renderOrders();
    ordersLoaded = true;
    scrollToHashSection();
    if (typeof renderProfile === "function") renderProfile();
  }

  function renderOrders() {
    if (!signedIn() || !$("#purchaseGrid")) return; /* orders page only */
    $("#purchaseEmpty").classList.toggle("hidden", myPurchases.length > 0);
    $("#purchaseGrid").innerHTML = myPurchases.map((o) =>
      '<div class="my-card"><div><h3>' + esc(o.listing_title || "Listing") + "</h3>" +
      '<p class="muted">' + esc(orderAmount(o)) +
      (o.seller_name ? " · seller " + esc(o.seller_name) + verifiedCheck(o.seller_verified) : "") +
      (orderMethod(o) ? " · " + esc(orderMethod(o)) : "") + "</p>" +
      (STATUS_CHIP[o.status] || esc(o.status)) + "</div>" +
      (o.status === "approved"
        ? '<div class="order-actions">' +
          '<button class="btn btn-accent btn-sm" data-dlcode="' + esc(o.listing_id) + '" type="button">⬇ Download code</button>' +
          '<button class="btn btn-ghost btn-sm" data-code="' + esc(o.listing_id) + '" type="button">👁 View</button></div>'
        : o.status === "pending"
          ? '<p class="muted order-hint">Pay the seller + send your screenshot —<br>code unlocks here after approval 🔒</p>'
          : '<p class="muted order-hint">Contact the seller or @kedres<br>if you already paid.</p>') +
      "</div>").join("");
    $("#purchaseGrid").querySelectorAll("[data-code]").forEach((b) =>
      b.addEventListener("click", () => openCode(b.dataset.code)));
    $("#purchaseGrid").querySelectorAll("[data-dlcode]").forEach((b) =>
      b.addEventListener("click", () => downloadCode(b.dataset.dlcode)));

    $("#orderEmpty").classList.toggle("hidden", sellerOrders.length > 0);
    $("#orderGrid").innerHTML = sellerOrders.map((o) =>
      '<div class="my-card"><div><h3>' + esc(o.listing_title || "Listing") + "</h3>" +
      '<p class="muted">Buyer: <b>' + esc(o.buyer_name || "") + "</b>" + verifiedCheck(o.buyer_verified) + " · " + esc(o.buyer_phone || "") +
      (orderMethod(o) ? " · pays " + esc(orderMethod(o)) : "") +
      " · " + esc(orderAmount(o)) + "</p>" +
      (STATUS_CHIP[o.status] || esc(o.status)) + "</div>" +
      (o.status === "pending"
        ? '<div class="order-actions">' +
          '<button class="btn btn-accent btn-sm" data-approve="' + esc(o.id) + '" type="button">✅ Approve</button>' +
          '<button class="btn btn-ghost btn-sm" data-reject="' + esc(o.id) + '" type="button">❌ Reject</button></div>'
        : "") +
      "</div>").join("");
    $("#orderGrid").querySelectorAll("[data-approve]").forEach((b) =>
      b.addEventListener("click", () => decideOrder(b.dataset.approve, "approve", b)));
    $("#orderGrid").querySelectorAll("[data-reject]").forEach((b) =>
      b.addEventListener("click", () => decideOrder(b.dataset.reject, "reject", b)));
  }

  async function decideOrder(orderId, action, btn) {
    if (action === "reject" && !window.confirm("Reject this order? The buyer will not get the code.")) return;
    btn.disabled = true;
    try {
      const r = await fetch("/api/orders", {
        method: "POST",
        headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
        body: JSON.stringify({ action, order_id: Number(orderId) })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        toast(action === "approve" ? "✅ Approved — buyer can download the code" : "Order rejected");
        loadOrders(); loadNotifications();
      } else {
        toast(data.error || "Could not update the order.");
        btn.disabled = false;
        if (r.status === 409) loadOrders();
      }
    } catch (e) {
      toast("Could not update — check your connection.");
      btn.disabled = false;
    }
  }

  /* ---------- approved code delivery (file ZIP or legacy source) ---------- */
  async function fetchCode(listingId) {
    const r = await fetch("/api/code?listing_id=" + encodeURIComponent(listingId), {
      headers: authHeaders()
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const contact = data.seller_contact ? " Seller contact: " + data.seller_contact : "";
      throw new Error((data.error || "Code is still locked.") + contact);
    }
    return data;
  }
  function downloadBlob(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function saveCodeFile(d) {
    const bin = atob(d.data_base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    downloadBlob(d.file_name || "codemen-code.zip",
      new Blob([bytes], { type: d.mime || "application/octet-stream" }));
  }
  const fmtSize = (bytes) => bytes >= 1048576
    ? (bytes / 1048576).toFixed(1) + " MB"
    : Math.max(1, Math.round(bytes / 1024)) + " KB";
  function startZipDownload(d) {
    const a = document.createElement("a");
    a.href = d.zip_url;
    a.download = d.zip_name || "codemen-code.zip";
    a.target = "_blank"; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
  }
  async function openCode(listingId) {
    try {
      codeData = await fetchCode(listingId);
      $("#codeTitle").textContent = codeData.title || "Your code";
      if (codeData.zip_url || codeData.data_base64) {
        /* Seller delivery ZIP (Blob) or legacy uploaded code file. */
        $("#codeFileBox").classList.remove("hidden");
        $("#codeLegacyBox").classList.add("hidden");
        $("#codeFileTitle").textContent =
          codeData.zip_name || codeData.file_name || "code.zip";
        $("#codeFileMeta").textContent = "Your purchased ZIP · " +
          (codeData.zip_size ? fmtSize(Number(codeData.zip_size))
            : fmtSize(Math.floor(codeData.data_base64.length * 3 / 4)));
      } else {
        codeTab = "html";
        $("#codeFileBox").classList.add("hidden");
        $("#codeLegacyBox").classList.remove("hidden");
        document.querySelectorAll(".tab[data-ctab]").forEach((t) =>
          t.classList.toggle("active", t.dataset.ctab === "html"));
        showCodeTab();
      }
      show("#codeModal");
    } catch (e) { toast(e.message); }
  }
  async function downloadCode(listingId) {
    try {
      const d = await fetchCode(listingId);
      if (d.zip_url) startZipDownload(d);
      else if (d.data_base64) saveCodeFile(d);
      else download(slug(d.title) + ".html", buildDoc(d));
      toast("Download started ✓");
    } catch (e) { toast(e.message); }
  }
  on("#dlCodeFile", "click", () => {
    if (!codeData) return;
    if (codeData.zip_url) { startZipDownload(codeData); toast("Download started ✓"); }
    else if (codeData.data_base64) { saveCodeFile(codeData); toast("Downloaded ✓"); }
  });
  const slug = (t) => String(t || "codemen-code").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  function showCodeTab() {
    if (!codeData) return;
    $("#codeView").textContent = codeData[codeTab] ||
      "// This listing does not use " + codeTab.toUpperCase() + ".";
  }
  document.querySelectorAll(".tab[data-ctab]").forEach((t) => t.addEventListener("click", () => {
    codeTab = t.dataset.ctab;
    document.querySelectorAll(".tab[data-ctab]").forEach((x) => x.classList.toggle("active", x === t));
    showCodeTab();
  }));
  on("#copyCodeTab", "click", () => {
    if (codeData) copyText(codeData[codeTab] || "", "Copied " + codeTab.toUpperCase() + " code ✓");
  });
  on("#codeClose", "click", () => hide("#codeModal"));
  on("#dlCombined", "click", () => {
    if (codeData) { download(slug(codeData.title) + ".html", buildDoc(codeData)); toast("Downloaded ✓"); }
  });
  on("#dlHtml", "click", () => {
    if (codeData) download("index.html", codeData.html || "");
  });
  on("#dlCss", "click", () => {
    if (codeData) download("styles.css", codeData.css || "", "text/css");
  });
  on("#dlJs", "click", () => {
    if (codeData) download("script.js", codeData.js || "", "text/javascript");
  });

  /* ---------- sell: screenshots + code file upload ---------- */
  on("#sPayMethod", "change", (e) => {
    $("#sPayAccount").placeholder = e.target.value === "USDT"
      ? "USDT TRC20 wallet address" : "e.g. 0911 234 567";
  });

  /* compressImage + makeCoverThumb live in lang.js (CODEMEN_IMAGE). */
  const { compressImage, makeCoverThumb } = window.CODEMEN_IMAGE;

  function renderShotPreviews() {
    const box = $("#shotPreviews");
    if (!box) return;
    box.innerHTML = sellImages.map((src, i) =>
      '<div class="shot-preview"><img src="' + src + '" alt="Screenshot ' + (i + 1) + '">' +
      (i === 0 ? '<span class="shot-cover">COVER</span>' : "") +
      '<button class="shot-remove" type="button" data-shot="' + i +
      '" aria-label="Remove screenshot ' + (i + 1) + '">✕</button></div>').join("");
    box.querySelectorAll("[data-shot]").forEach((b) => b.addEventListener("click", () => {
      sellImages.splice(Number(b.dataset.shot), 1);
      sellImagesDirty = true;
      renderShotPreviews(); updateShotHint();
    }));
  }
  function updateShotHint() {
    if (!$("#shotHint")) return;
    $("#shotHint").textContent = sellImages.length
      ? sellImages.length + " of 5 screenshots added" +
        (sellImages.length < 5 ? " — you can add " + (5 - sellImages.length) + " more." : " — maximum reached ✓")
      : "Show buyers exactly what they get — home page, dashboard, mobile view…";
  }
  async function addScreenshots(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) { setMsg("#sellMsg", "Please choose image files (JPG, PNG…).", "err"); return; }
    for (const file of files) {
      if (sellImages.length >= 5) {
        setMsg("#sellMsg", "Maximum 5 screenshots per listing.", "err");
        break;
      }
      try {
        sellImages.push(await compressImage(file));
        sellImagesDirty = true;
      } catch (e) {
        setMsg("#sellMsg", "One image could not be read — try another file.", "err");
      }
      renderShotPreviews(); updateShotHint();
    }
  }
  on("#sShots", "change", (e) => {
    addScreenshots(e.target.files);
    e.target.value = ""; /* allow re-picking the same file */
  });
  const shotDrop = $("#shotDrop");
  if (shotDrop) {
    ["dragenter", "dragover"].forEach((ev) => shotDrop.addEventListener(ev, (e) => {
      e.preventDefault(); shotDrop.classList.add("dragging");
    }));
    ["dragleave", "drop"].forEach((ev) => shotDrop.addEventListener(ev, (e) => {
      e.preventDefault(); shotDrop.classList.remove("dragging");
    }));
    shotDrop.addEventListener("drop", (e) => addScreenshots(e.dataTransfer.files));
  }

  /* Delivery ZIP: ONE .zip ≤30MB — any code, software, plugin or
     mobile app code. The File object is kept as-is and uploaded
     straight to Vercel Blob on publish (never base64 through the API). */
  const MAX_ZIP_BYTES = 30 * 1024 * 1024;
  function renderZipFile() {
    const el = $("#zipFileName");
    if (!el) return;
    if (!sellZipFile) {
      if (editingListing && editingListing.zip_name) {
        el.classList.remove("hidden");
        el.innerHTML = "📦 <b>" + esc(editingListing.zip_name) + "</b>" +
          (editingListing.zip_size ? " · " + fmtSize(Number(editingListing.zip_size)) : "") +
          " — " + esc(t("current_zip"));
      } else { el.classList.add("hidden"); el.innerHTML = ""; }
      return;
    }
    el.classList.remove("hidden");
    el.innerHTML = "📦 <b>" + esc(sellZipFile.name) + "</b> · " + fmtSize(sellZipFile.size) +
      ' <button class="btn btn-ghost btn-sm" id="zipFileRemove" type="button">✕ Remove</button>';
    on("#zipFileRemove", "click", () => {
      sellZipFile = null; sellZipUploaded = null;
      $("#sZipFile").value = ""; renderZipFile();
    });
  }
  function pickZipFile(file) {
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) {
      setMsg("#sellMsg", "Delivery file must be a .zip file — zip your code, software, plugin or app first.", "err");
      return;
    }
    if (file.size > MAX_ZIP_BYTES) {
      setMsg("#sellMsg", "ZIP must be 30 MB or smaller — yours is " + fmtSize(file.size) + ".", "err");
      return;
    }
    if (!file.size) {
      setMsg("#sellMsg", "That ZIP is empty — please choose another file.", "err");
      return;
    }
    sellZipFile = { file, name: file.name, size: file.size };
    sellZipUploaded = null;
    renderZipFile();
    setMsg("#sellMsg", "", "");
  }
  on("#sZipFile", "change", (e) => {
    pickZipFile(e.target.files && e.target.files[0]);
    e.target.value = ""; /* allow re-picking the same file */
  });
  const zipDrop = $("#zipDrop");
  if (zipDrop) {
    ["dragenter", "dragover"].forEach((ev) => zipDrop.addEventListener(ev, (e) => {
      e.preventDefault(); zipDrop.classList.add("dragging");
    }));
    ["dragleave", "drop"].forEach((ev) => zipDrop.addEventListener(ev, (e) => {
      e.preventDefault(); zipDrop.classList.remove("dragging");
    }));
    zipDrop.addEventListener("drop", (e) =>
      pickZipFile(e.dataTransfer.files && e.dataTransfer.files[0]));
  }

  function setZipProgress(pct, label) {
    const box = $("#zipProgress");
    if (!box) return;
    if (pct == null) { box.classList.add("hidden"); return; }
    box.classList.remove("hidden");
    $("#zipBarFill").style.width = Math.max(0, Math.min(100, pct)) + "%";
    $("#zipProgressText").textContent = label || ("Uploading ZIP… " + Math.round(pct) + "%");
  }

  /* Upload the ZIP browser -> Vercel Blob. @vercel/blob/client is
     loaded on demand from CDN so the page itself stays light and
     keeps working if the CDN is unreachable (clear error instead).
     POST /api/upload checks sign-in + Verified Seller and issues the
     token; the file bytes never pass through our API. */
  async function uploadZipToBlob() {
    const key = sellZipFile.name + ":" + sellZipFile.size + ":" +
      (sellZipFile.file.lastModified || 0);
    if (sellZipUploaded && sellZipUploaded.key === key)
      return sellZipUploaded; /* retry after a publish error: no re-upload */
    let upload;
    try {
      ({ upload } = await import("https://esm.sh/@vercel/blob@3/client"));
    } catch (e) {
      throw new Error("ZIP upload could not start — check your connection and try again.");
    }
    const safeName = sellZipFile.name.replace(/[^\w.\-]+/g, "_");
    setZipProgress(0);
    let blob;
    try {
      blob = await upload("listings/" + Date.now() + "-" + safeName, sellZipFile.file, {
        access: "private", /* private store: download only via signed URL after approval */
        handleUploadUrl: "/api/upload",
        headers: authHeaders(),
        onUploadProgress: (e) => {
          if (e && e.percentage != null) setZipProgress(e.percentage);
        }
      });
    } catch (e) {
      setZipProgress(null);
      const msg = String((e && e.message) || "");
      if (/opens soon|503/i.test(msg))
        throw new Error("ZIP upload opens soon — storage is being connected. Your listing was not published yet.");
      if (/verif/i.test(msg))
        throw new Error("🪪 Seller verification required before uploading your ZIP.");
      throw new Error("ZIP upload failed — check your connection and try again.");
    }
    setZipProgress(100, "ZIP uploaded ✓");
    sellZipUploaded = {
      key, url: blob.url, pathname: blob.pathname,
      name: sellZipFile.name, size: sellZipFile.size
    };
    return sellZipUploaded;
  }

  on("#sellForm", "submit", async (e) => {
    e.preventDefault();
    if (!signedIn()) {
      setMsg("#sellMsg", "Continue with Google to sell on CodeMen.", "err");
      renderAuth();
      return;
    }
    if (!canSell() && !editingId) {
      setMsg("#sellMsg", "🪪 Seller verification required — upload your ID card and selfie above and wait for admin approval.", "err");
      renderSellState();
      $("#verifyGate").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const payload = {
      title: $("#sTitle").value.trim(),
      category: $("#sCat").value,
      price_usd: Number($("#sPrice").value),
      seller_name: $("#sSeller").value.trim() || currentUser.name || "",
      seller_contact: $("#sContact").value.trim(),
      description: $("#sDesc").value.trim(),
      payment_method: $("#sPayMethod").value,
      payment_account: $("#sPayAccount").value.trim(),
      payment_name: $("#sPayName").value.trim(),
      images: sellImages.slice(),
      ...phase3.sellPayload()
    };
    const editing = editingId != null;
    if (editing && !sellImagesDirty) delete payload.images; /* keep existing */
    if (!payload.title || !payload.price_usd) {
      setMsg("#sellMsg", "Please add a title and your price.", "err");
      return;
    }
    if (payload.images && !payload.images.length &&
        !(editing && editingListing && !(editingListing.images || []).length)) {
      setMsg("#sellMsg", "Add at least 1 screenshot — buyers need to see your code.", "err");
      $("#shotDrop").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!payload.seller_contact || !payload.payment_account || !payload.payment_name) {
      setMsg("#sellMsg", "Please add your contact and your payment account — buyers pay you directly.", "err");
      return;
    }
    if (!sellZipFile && !editing) {
      setMsg("#sellMsg", "Add your code ZIP — any code, software, plugin or mobile app, one .zip up to 30 MB.", "err");
      $("#zipDrop").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (payload.images && payload.images.length)
      payload.cover_thumb = await makeCoverThumb(payload.images[0]);
    const btn = $("#publishBtn");
    const restoreBtn = () => {
      btn.disabled = false;
      btn.textContent = editing ? t("save_changes") : t("publish_btn");
    };
    btn.disabled = true;
    btn.textContent = sellZipFile ? "Uploading ZIP…" : "Saving…";
    setMsg("#sellMsg", "", "");

    /* ZIP first (browser -> Blob with progress), then publish.
       No ZIP uploaded = no publish — buyers must receive a file. */
    if (sellZipFile) {
      try {
        const uploaded = await uploadZipToBlob();
        payload.zip_url = uploaded.url;
        payload.zip_pathname = uploaded.pathname;
        payload.zip_name = uploaded.name;
        payload.zip_size = uploaded.size;
      } catch (e) {
        restoreBtn();
        setMsg("#sellMsg", e.message, "err");
        return;
      }
    }
    btn.textContent = editing ? "Saving…" : "Publishing…";

    /* ---- edit: local listing (device-only) ---- */
    if (editing && String(editingId).startsWith("local-")) {
      const idx = localListings.findIndex((x) => String(x.id) === String(editingId));
      if (idx >= 0) {
        const prev = localListings[idx];
        localListings[idx] = Object.assign({}, prev, payload, {
          id: prev.id, user_id: prev.user_id, pinned: prev.pinned,
          images: payload.images || prev.images || [],
          cover_image: payload.cover_thumb || prev.cover_image || null,
          image_count: (payload.images || prev.images || []).length
        });
        delete localListings[idx].cover_thumb;
        delete localListings[idx].zip_url;
        try { localStorage.setItem("codemen_my", JSON.stringify(localListings)); } catch (e) {}
      }
      resetSellForm();
      setMsg("#sellMsg", t("listing_saved"), "ok");
      toast(t("listing_saved"));
      render(); renderMyListings();
      return;
    }

    /* ---- edit: PUT owner-or-admin, pinned preserved server-side ---- */
    if (editing) {
      let saved = null, editError = "";
      try {
        const r = await fetch("/api/listings", {
          method: "PUT",
          headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
          body: JSON.stringify(Object.assign({ id: editingId }, payload))
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok && data.listing) saved = data.listing;
        else if (r.status === 401) {
          saveSession(null, null);
          editError = "Your session expired — Continue with Google again.";
        } else editError = data.error || "Could not save your changes. Please try again.";
      } catch (err) {
        editError = "Could not save — check your connection and try again.";
      }
      if (!saved) { restoreBtn(); setMsg("#sellMsg", editError, "err"); return; }
      const at = listings.findIndex((x) => String(x.id) === String(saved.id));
      if (at >= 0) listings[at] = Object.assign({}, listings[at], saved);
      else listings.unshift(saved);
      resetSellForm();
      setMsg("#sellMsg", t("listing_saved"), "ok");
      toast(t("listing_saved"));
      render(); renderMyListings();
      const mine = $("#my-listings");
      if (mine) mine.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    let published = null, error = "";
    try {
      const r = await fetch("/api/listings", {
        method: "POST",
        headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
        body: JSON.stringify(payload)
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.listing) published = data.listing;
      else if (r.status === 400) error = data.error || "Please check the form and try again.";
      else if (r.status === 403 && data.code === "verify_required") {
        error = "🪪 " + (data.error || "Seller verification required.");
        loadVerify();
        $("#verifyGate").scrollIntoView({ behavior: "smooth", block: "center" });
      }
      else if (r.status === 401) {
        saveSession(null, null);
        error = "Your session expired — Continue with Google again to publish.";
      }
    } catch (err) { /* API unreachable -> local fallback */ }

    restoreBtn();
    if (error) { setMsg("#sellMsg", error, "err"); return; }

    if (published) {
      listings.unshift(published);
      if (published.status === "draft") {
        setMsg("#sellMsg", t("draft_saved"), "ok");
        toast(t("draft_saved"));
      } else {
        setMsg("#sellMsg", "🎉 Published! Your listing is live in the marketplace for everyone.", "ok");
        toast("🎉 Live — " + price(published) + " • " + published.title);
        loadNotifications();
      }
    } else {
      /* DB down / API unreachable: save on this device. Screenshots are
         big for localStorage — keep them if they fit, else cover only,
         else none. The ZIP URL is never stored locally. */
      const local = Object.assign({}, payload, {
        id: "local-" + Date.now(), user_id: currentUser.id, rating: null, sales: 0, pinned: false,
        seller_verified: !!(isAdminUser() || verifyState.is_verified_seller),
        tags: String(payload.tags || "").split(",").map((x) => x.trim()).filter(Boolean),
        seller_username: currentUser.username || null,
        created_at: new Date().toISOString(),
        cover_image: payload.cover_thumb || payload.images[0] || null,
        image_count: payload.images.length
      });
      delete local.zip_url; /* locked download link never stored/shown publicly */
      delete local.cover_thumb; /* cover_image already carries the thumb */
      localListings.unshift(local);
      let savedNote = "";
      try {
        localStorage.setItem("codemen_my", JSON.stringify(localListings));
      } catch (err) {
        local.images = payload.images.slice(0, 1);
        local.image_count = local.images.length;
        try {
          localStorage.setItem("codemen_my", JSON.stringify(localListings));
          savedNote = " (cover screenshot only — device storage is full)";
        } catch (err2) {
          local.images = []; local.cover_image = null; local.image_count = 0;
          try { localStorage.setItem("codemen_my", JSON.stringify(localListings)); } catch (err3) {}
          savedNote = " (without screenshots — device storage is full)";
        }
      }
      setMsg("#sellMsg", "Saved on this device ✓" + savedNote +
        " — public publishing opens very soon, and your listing is already showing in My listings below.", "ok");
      toast("✨ Listing saved — publishing opens soon");
    }
    resetSellForm();
    activeCat = "all"; query = "";
    if ($("#searchInput")) $("#searchInput").value = "";
    document.querySelectorAll(".cat").forEach((c) => c.classList.toggle("active", c.dataset.cat === "all"));
    render(); renderMyListings();
    if (published && published.status !== "draft")
      setTimeout(() => { window.location.href = "/market"; }, 1200);
  });

  /* ---------- seller ID verification (🪪 ID card + selfie) ---------- */
  async function loadVerify() {
    if (!signedIn()) return;
    try {
      const r = await fetch("/api/verify", { headers: authHeaders() });
      if (r.ok) {
        const data = await r.json().catch(() => ({}));
        verifyState = {
          status: data.status || "none", note: data.note || "",
          is_verified_seller: !!data.is_verified_seller, dbDown: false
        };
        if (currentUser) currentUser.is_verified_seller = verifyState.is_verified_seller;
      } else if (r.status === 503) {
        verifyState.dbDown = true; /* no database yet — legacy fallback */
      } else if (r.status === 401) {
        saveSession(null, null); render(); return;
      }
    } catch (e) { /* keep last known state */ }
    renderSellState();
    renderUserNames();
    if (typeof renderProfile === "function") renderProfile();
    if (isAdminUser()) loadVerifyQueue();
  }

  /* Low-memory Android phones can kill/reload the page while the
     camera/gallery picker is open ("Unable to complete previous
     operation due to low memory"), losing photos already picked.
     Persist each compressed photo to sessionStorage the moment it is
     picked and restore previews on load/sign-in, so ID front picked
     before the kill is still there when the user returns for the
     back/selfie. Cleared after successful submit and on sign-out. */
  const VERIFY_STORE_KEY = "codemen_verify_images";
  function persistVerifyImages() {
    try {
      sessionStorage.setItem(VERIFY_STORE_KEY, JSON.stringify(verifyImages));
    } catch (e) {
      /* Quota/private mode: photos still work for this page view;
         warn visibly so a reload loss is not a silent surprise. */
      setMsg("#verifyMsg",
        "⚠️ Photos could not be saved on this phone — please finish and send without closing the page.", "err");
    }
  }
  function clearStoredVerifyImages() {
    try { sessionStorage.removeItem(VERIFY_STORE_KEY); } catch (e) {}
  }
  function restoreVerifyImages() {
    if (verifyImages.id || verifyImages.idBack || verifyImages.selfie) return;
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(VERIFY_STORE_KEY) || "null"); }
    catch (e) { saved = null; }
    if (!saved) return;
    ["id", "idBack", "selfie"].forEach((kind) => {
      const v = saved[kind];
      if (typeof v === "string" && v.startsWith("data:image/")) verifyImages[kind] = v;
    });
    renderVerifyPreview("id");
    renderVerifyPreview("idBack");
    renderVerifyPreview("selfie");
    if (verifyImages.id || verifyImages.idBack || verifyImages.selfie)
      setMsg("#verifyMsg", "↩️ Your earlier photos were restored — add the missing one(s) and send.", "ok");
  }

  const VERIFY_BOXES = {
    id: ["#idPreview", "ID card front"],
    idBack: ["#idBackPreview", "ID card back"],
    selfie: ["#selfiePreview", "Selfie"]
  };
  function renderVerifyPreview(kind) {
    const box = $(VERIFY_BOXES[kind][0]);
    if (!box) return; /* sell page only */
    const src = verifyImages[kind];
    box.classList.toggle("hidden", !src);
    box.innerHTML = src
      ? '<img src="' + src + '" alt="' + VERIFY_BOXES[kind][1] + ' preview">' +
        '<button class="shot-remove" type="button" data-vremove="' + kind +
        '" aria-label="Remove photo">✕</button>'
      : "";
    const btn = box.querySelector("[data-vremove]");
    if (btn) btn.addEventListener("click", () => {
      verifyImages[kind] = null;
      persistVerifyImages();
      renderVerifyPreview(kind);
    });
  }
  async function pickVerifyPhoto(kind, file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMsg("#verifyMsg", "Please choose an image file (JPG, PNG…).", "err");
      toast("⚠️ Please choose an image file (JPG, PNG…)");
      return;
    }
    setMsg("#verifyMsg", "⏳ Adding photo…", "");
    try {
      /* 1024px decode-time downscale — full-res camera photos crash
         low-memory phones when decoded at native size. */
      verifyImages[kind] = await compressImage(file,
        { maxDim: 1024, quality: 0.8, capKB: 900 });
      persistVerifyImages(); /* survive a low-memory page kill */
      renderVerifyPreview(kind);
      setMsg("#verifyMsg", "✅ Photo added.", "ok");
    } catch (e) {
      const why = "That photo could not be read (" +
        ((e && e.message) || "unknown error") + ") — try another file, or pick from gallery.";
      setMsg("#verifyMsg", why, "err");
      toast("⚠️ " + why);
    }
  }
  /* Dropzone tap: label-wrapped hidden inputs usually open the picker
     on Android Chrome, but not reliably on every low-memory device.
     Forward the tap explicitly exactly once: preventDefault stops the
     label's own activation, and the programmatic click (target =
     input) is ignored by this handler, so the picker never doubles. */
  document.querySelectorAll(".dropzone").forEach((dz) => {
    dz.addEventListener("click", (e) => {
      const input = dz.querySelector('input[type="file"]');
      if (!input || e.target === input) return;
      e.preventDefault();
      input.click();
    });
  });
  on("#vIdImage", "change", (e) => {
    pickVerifyPhoto("id", e.target.files && e.target.files[0]);
    e.target.value = "";
  });
  on("#vIdBackImage", "change", (e) => {
    pickVerifyPhoto("idBack", e.target.files && e.target.files[0]);
    e.target.value = "";
  });
  on("#vSelfieImage", "change", (e) => {
    pickVerifyPhoto("selfie", e.target.files && e.target.files[0]);
    e.target.value = "";
  });

  on("#verifyForm", "submit", async (e) => {
    e.preventDefault();
    if (!verifyImages.id || !verifyImages.idBack || !verifyImages.selfie) {
      setMsg("#verifyMsg",
        "Add all three photos: ID card front, ID card back and your selfie.", "err");
      return;
    }
    const btn = $("#verifyBtn");
    btn.disabled = true; btn.textContent = "Sending…";
    setMsg("#verifyMsg", "", "");
    try {
      const r = await fetch("/api/verify", {
        method: "POST",
        headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
        body: JSON.stringify({
          id_image: verifyImages.id,
          id_back_image: verifyImages.idBack,
          selfie_image: verifyImages.selfie
        })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        verifyState.status = "pending"; verifyState.note = "";
        verifyImages = { id: null, idBack: null, selfie: null };
        clearStoredVerifyImages();
        renderVerifyPreview("id"); renderVerifyPreview("idBack");
        renderVerifyPreview("selfie");
        renderSellState();
        toast("🪪 Sent — admin will review your ID");
        loadNotifications();
      } else if (r.status === 401) {
        saveSession(null, null); render();
        toast("Continue with Google again to verify.");
      } else {
        setMsg("#verifyMsg", data.error || "Could not send. Please try again.", "err");
        if (r.status === 400 && /already verified/i.test(data.error || "")) loadVerify();
      }
    } catch (err) {
      setMsg("#verifyMsg", "Could not send — check your connection.", "err");
    }
    btn.disabled = false; btn.textContent = "Send for admin approval →";
  });

  /* ---------- admin: verification review queue ---------- */
  async function loadVerifyQueue() {
    if (!isAdminUser()) return;
    try {
      const r = await fetch("/api/verify?admin=pending", { headers: authHeaders() });
      if (r.ok) adminQueue = (await r.json()).applications || [];
    } catch (e) { /* keep last known queue */ }
    renderVerifyQueue();
  }
  function renderVerifyQueue() {
    if (!isAdminUser() || !$("#verifyQueue")) return; /* sell page only */
    $("#verifyQueueEmpty").classList.toggle("hidden", adminQueue.length > 0);
    $("#verifyQueue").innerHTML = adminQueue.map((a) =>
      '<div class="my-card verify-card"><div class="verify-info">' +
      "<h3>" + esc(a.name || "Seller") + "</h3>" +
      '<p class="muted">' + esc(a.email) + " · " + esc(timeAgo(a.created_at)) + "</p>" +
      (a.status === "pending"
        ? '<span class="chip chip-pending">⏳ Pending review</span>'
        : a.status === "approved"
          ? '<span class="chip chip-approved">✅ Verified Seller</span>'
          : '<span class="chip chip-rejected">❌ Rejected</span>' +
            (a.note ? '<p class="muted">' + esc(a.note) + "</p>" : "")) +
      '<div class="verify-photos">' +
      '<button class="verify-thumb" type="button" data-vimg="' + esc(a.user_id) +
      '" data-kind="id_image" aria-label="Enlarge ID card front"><img src="' + a.id_image +
      '" alt="ID card front"><span>🪪 ID front</span></button>' +
      (a.id_back_image
        ? '<button class="verify-thumb" type="button" data-vimg="' + esc(a.user_id) +
          '" data-kind="id_back_image" aria-label="Enlarge ID card back"><img src="' +
          a.id_back_image + '" alt="ID card back"><span>🪪 ID back</span></button>'
        : '<div class="verify-thumb verify-thumb-missing" aria-label="No ID back photo">' +
          '<span>🪪 ID back —</span></div>') +
      '<button class="verify-thumb" type="button" data-vimg="' + esc(a.user_id) +
      '" data-kind="selfie_image" aria-label="Enlarge selfie"><img src="' + a.selfie_image +
      '" alt="Selfie"><span>🤳 Selfie</span></button>' +
      "</div></div>" +
      (a.status === "pending"
        ? '<div class="order-actions">' +
          '<button class="btn btn-accent btn-sm" data-vapprove="' + esc(a.user_id) + '" type="button">✅ Approve seller</button>' +
          '<button class="btn btn-ghost btn-sm" data-vreject="' + esc(a.user_id) + '" type="button">❌ Reject</button></div>'
        : "") +
      "</div>").join("");
    $("#verifyQueue").querySelectorAll("[data-vimg]").forEach((b) =>
      b.addEventListener("click", () => {
        const app = adminQueue.find((x) => String(x.user_id) === b.dataset.vimg);
        if (!app) return;
        $("#imageTitle").textContent =
          (b.dataset.kind === "id_image" ? "🪪 ID front — "
            : b.dataset.kind === "id_back_image" ? "🪪 ID back — "
            : "🤳 Selfie — ") + (app.name || app.email);
        $("#imageFull").src = app[b.dataset.kind];
        show("#imageModal");
      }));
    $("#verifyQueue").querySelectorAll("[data-vapprove]").forEach((b) =>
      b.addEventListener("click", () => decideVerification(b.dataset.vapprove, "approve", b)));
    $("#verifyQueue").querySelectorAll("[data-vreject]").forEach((b) =>
      b.addEventListener("click", () => decideVerification(b.dataset.vreject, "reject", b)));
  }
  async function decideVerification(userId, action, btn) {
    let note = "";
    if (action === "reject") {
      note = window.prompt("Reason for rejection (seller will see this):",
        "ID and selfie do not match / photo not clear");
      if (note === null) return;
    }
    btn.disabled = true;
    try {
      const r = await fetch("/api/verify", {
        method: "POST",
        headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
        body: JSON.stringify({ action, user_id: Number(userId), note: note || "" })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        toast(action === "approve" ? "✅ Verified Seller approved" : "Verification rejected");
        loadVerifyQueue(); loadNotifications();
      } else {
        toast(data.error || "Could not update verification.");
        btn.disabled = false;
      }
    } catch (e) {
      toast("Could not update — check your connection.");
      btn.disabled = false;
    }
  }
  on("#imageClose", "click", () => hide("#imageModal"));

  /* Bell + Web Push + top toast live in lang.js
     (window.CODEMEN_NOTIFICATIONS factory, shared notifState). */
  const notif = window.CODEMEN_NOTIFICATIONS({
    $: $, esc: esc, on: on, signedIn: signedIn, authHeaders: authHeaders,
    loadOrders: loadOrders, loadVerify: loadVerify, toast: toast,
    updateProfilePushUI: updateProfilePushUI,
    getCurrentUser: () => currentUser,
    VAPID_PUBLIC_KEY: VAPID_PUBLIC_KEY, state: notifState
  });
  const { loadNotifications, startNotifPolling, stopNotifPolling, renderBell,
    updatePushUI, enablePush, maybeSyncPush, removePushOnSignOut,
    registerServiceWorker, chime, pushSupported, timeAgo,
    currentPushSubscription } = notif;

  /* ---------- helpers ---------- */
  function show(sel) { const el = $(sel); if (!el) return; el.classList.remove("hidden"); document.body.style.overflow = "hidden"; }
  function hide(sel, frameSel) {
    const el = $(sel); if (el) el.classList.add("hidden");
    document.body.style.overflow = "";
    const f = frameSel ? $(frameSel) : null;
    if (f) { f.srcdoc = ""; f.removeAttribute("src"); }
  }
  ["#detailModal", "#buyModal", "#codeModal", "#imageModal"].forEach((sel) => {
    on(sel, "click", (e) => {
      if (e.target === $(sel)) hide(sel, sel === "#detailModal" ? "#detailFrame" : null);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { hide("#detailModal", "#detailFrame"); hide("#buyModal"); hide("#codeModal"); hide("#imageModal"); }
  });
  function setMsg(sel, text, kind) {
    const el = $(sel); if (!el) return; el.textContent = text;
    el.className = "form-msg" + (kind ? " " + kind : "");
  }
  function download(name, text, mime) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: mime || "text/html" }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(okMsg), () => toast("Copy failed — select the code manually"));
    } else toast("Copy not available in this browser");
  }
  let toastT;
  function toast(msg) {
    const t = $("#toast"); if (!t) return; t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("hidden"), 3400);
  }

  /* ---------- install app (PWA) ----------
     Android/Chrome: capture beforeinstallprompt, show a bottom-sheet
     banner; Install fires the native prompt. iOS Safari has no
     prompt API -> show Share -> Add to Home Screen instructions.
     Never shown when already running standalone; dismiss snoozes
     the banner for 7 days. Footer "📱 Install app" reopens it. */
  let deferredInstallPrompt = null;
  const isStandaloneApp = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  const isIOS = () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function installDismissedRecently() {
    try {
      const until = Number(localStorage.getItem("codemen_install_dismissed_until") || 0);
      return Date.now() < until;
    } catch (e) { return false; }
  }
  function snoozeInstallBanner() {
    try {
      localStorage.setItem("codemen_install_dismissed_until",
        String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    } catch (e) {}
    tog("#installBanner", true);
  }
  function showInstallBanner(force) {
    if (isStandaloneApp()) return;
    if (!force && installDismissedRecently()) return;
    if (!deferredInstallPrompt && !isIOS()) return; /* nothing actionable yet */
    if (!$("#installBanner")) return;
    $("#installText").textContent = deferredInstallPrompt
      ? "Faster, notifications with sound, works offline."
      : "Tap Share ⬆ then “Add to Home Screen” — faster, notifications with sound, works offline.";
    $("#installBtn").textContent = deferredInstallPrompt ? "Install" : "Got it";
    $("#installBanner").classList.remove("hidden");
  }
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    showInstallBanner(false);
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    tog("#installBanner", true);
    toast("🎉 CodeMen app installed — open it from your home screen");
  });
  on("#installBtn", "click", async () => {
    if (!deferredInstallPrompt) { snoozeInstallBanner(); return; } /* iOS instructions */
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    tog("#installBanner", true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice && choice.outcome === "accepted")
        toast("🎉 Installing CodeMen…");
      else snoozeInstallBanner();
    } catch (e) { snoozeInstallBanner(); }
  });
  on("#installLater", "click", snoozeInstallBanner);
  on("#installAppLink", "click", (e) => {
    e.preventDefault();
    if (isStandaloneApp()) { toast("✅ CodeMen app is already installed"); return; }
    if (deferredInstallPrompt || isIOS()) showInstallBanner(true);
    else toast("📱 Open your browser menu ⋮ → “Install app” / “Add to Home Screen”");
  });
  /* iOS: no beforeinstallprompt — offer instructions after a short delay. */
  if (isIOS() && !isStandaloneApp())
    setTimeout(() => showInstallBanner(false), 4000);

  /* ---------- profile: verification status, edit, settings ----------
     GET/PUT /api/profile. Header card shows the verification badge
     (approved / pending / rejected+note / not verified, admin crown),
     stats, profile-edit defaults that prefill the sell form, and
     settings: phone notifications, sound, language, install, logout. */
  let profileData = null;       // { user, verification, counts }
  let profileLoadedFor = null;  // user id profileData belongs to
  let profileLoading = false;

  async function loadProfile() {
    if (!signedIn() || profileLoading) return;
    if (profileLoadedFor === currentUser.id && profileData) { renderProfile(); return; }
    profileLoading = true;
    try {
      const r = await fetch("/api/profile", { headers: authHeaders() });
      if (r.ok) {
        profileData = await r.json().catch(() => null);
        if (profileData && profileData.user) {
          profileLoadedFor = profileData.user.id;
          /* Keep header/sell state in sync with edited name + badge. */
          currentUser = Object.assign({}, currentUser, profileData.user);
          try { localStorage.setItem("codemen_user", JSON.stringify(currentUser)); } catch (e) {}
          if (profileData.verification) {
            verifyState.status = profileData.verification.status || verifyState.status;
            verifyState.note = profileData.verification.note || "";
            verifyState.is_verified_seller = !!profileData.verification.is_verified_seller;
          }
          applyProfileToSellForm(false);
        }
      }
      /* 503/network: renderProfile falls back to cached user + verifyState */
    } catch (e) { /* keep fallback rendering */ }
    profileLoading = false;
    renderProfile();
    renderSellState();
  }

  /* Prefill sell-form seller/contact/payment from saved profile
     defaults. force=true after a profile save (overwrite stale). */
  function applyProfileToSellForm(force) {
    const u = (profileData && profileData.user) || currentUser;
    if (!u) return;
    const fill = (sel, val) => {
      const el = $(sel);
      if (el && val && (force || !el.value)) el.value = val;
    };
    fill("#sSeller", u.name);
    fill("#sContact", u.contact);
    fill("#sPayAccount", u.payment_account);
    fill("#sPayName", u.payment_name || u.name);
    if (u.payment_method && $("#sPayAccount") && $("#sPayMethod") &&
        (force || !$("#sPayAccount").dataset.fromProfile)) {
      $("#sPayMethod").value = u.payment_method;
      $("#sPayAccount").dataset.fromProfile = "1";
      $("#sPayMethod").dispatchEvent(new Event("change"));
    }
  }

  function profileVerification() {
    if (profileData && profileData.verification) return profileData.verification;
    return {
      status: verifyState.status || "none", note: verifyState.note || "",
      is_verified_seller: !!(verifyState.is_verified_seller ||
        (currentUser && currentUser.is_verified_seller))
    };
  }

  function renderProfile() {
    const sec = $("#profile");
    if (!sec) return;
    if (!signedIn()) { sec.classList.add("hidden"); return; }
    sec.classList.remove("hidden");
    const u = (profileData && profileData.user) || currentUser || {};
    const av = $("#profileAvatar");
    if (u.picture) { av.src = u.picture; av.classList.remove("hidden"); }
    else av.classList.add("hidden");
    const v = profileVerification();
    $("#profileName").innerHTML = esc(u.name || u.email || "") +
      verifiedCheck(v.is_verified_seller || v.status === "approved" || isAdminUser());
    $("#profileEmail").textContent = u.email || "";
    $("#profileSince").textContent = u.created_at
      ? t("member_since") + " " + new Date(u.created_at).toLocaleDateString(
          lang === "am" ? "am-ET" : "en-GB",
          { day: "numeric", month: "short", year: "numeric" })
      : "";
    const bioEl = $("#profileBio");
    if (bioEl) {
      bioEl.textContent = u.bio || "";
      bioEl.classList.toggle("hidden", !u.bio);
    }
    const sellerLink = $("#mySellerLink");
    if (sellerLink && u.id != null)
      sellerLink.href = isAdminUser() ? "/seller?id=0"
        : u.username ? "/seller?u=" + encodeURIComponent(u.username)
        : "/seller?id=" + Number(u.id);
    phase3.renderProfileExtras(u);

    /* Verification status badge (+ admin crown) — pill kept below name */
    const badges = [];
    if (isAdminUser()) badges.push('<span class="profile-badge admin">' + t("badge_admin") + "</span>");
    if (v.is_verified_seller || v.status === "approved")
      badges.push('<span class="profile-badge ok">' + t("badge_verified") + "</span>");
    else if (v.status === "pending")
      badges.push('<span class="profile-badge pending">' + t("badge_pending") + "</span>");
    else if (v.status === "rejected")
      badges.push('<span class="profile-badge bad">' + t("badge_rejected") + "</span>");
    else
      badges.push('<span class="profile-badge">' + t("badge_not_verified") + "</span>");
    $("#profileBadges").innerHTML = badges.join(" ");

    const note = $("#profileVerifyNote");
    const action = $("#profileVerifyAction");
    const btn = $("#profileVerifyBtn");
    const rejected = !v.is_verified_seller && v.status === "rejected";
    const unverified = !v.is_verified_seller && v.status !== "pending" && v.status !== "approved";
    note.classList.toggle("hidden", !(rejected && v.note));
    if (rejected && v.note) note.textContent = "❌ " + v.note;
    action.classList.toggle("hidden", !unverified || isAdminUser());
    btn.textContent = rejected ? t("reapply_btn") : t("verify_btn");

    /* Stats: server counts when loaded, else from data already here */
    const c = (profileData && profileData.counts) || {
      listings: all().filter(isMine).length,
      orders_pending: sellerOrders.filter((o) => o.status === "pending").length,
      purchases: myPurchases.length,
      sales_approved: sellerOrders.filter((o) => o.status === "approved").length
    };
    $("#statMyListings").textContent = c.listings;
    $("#statOrdersPending").textContent = c.orders_pending;
    $("#statPurchases").textContent = c.purchases;
    $("#statSales").textContent = c.sales_approved;

    /* Edit form: fill once per profile load, never clobber typing */
    if (profileData && profileData.user && profileLoadedFor === u.id &&
        $("#profileForm").dataset.filledFor !== String(u.id)) {
      $("#profileForm").dataset.filledFor = String(u.id);
      $("#pName").value = u.name || "";
      $("#pContact").value = u.contact || "";
      if ($("#pBio")) $("#pBio").value = u.bio || "";
      $("#pPayMethod").value = u.payment_method || "";
      $("#pPayAccount").value = u.payment_account || "";
      $("#pPayName").value = u.payment_name || "";
    }

    /* Settings state */
    let soundOn = true;
    try { soundOn = localStorage.getItem("codemen_sound") !== "0"; } catch (e) {}
    $("#soundToggle").checked = soundOn;
    $("#langSelect").value = lang;
    $("#themeSelect").value = theme;
    $("#profileInstallRow").classList.toggle("hidden", isStandaloneApp());
    updateProfilePushUI();
    if (typeof phase2 !== "undefined") phase2.renderDashboard();
    if (typeof phase3b !== "undefined") phase3b.renderAffiliate();
  }

  async function updateProfilePushUI() {
    const status = $("#profilePushStatus");
    const btn = $("#profilePushBtn");
    if (!status || !btn) return;
    if (!pushSupported()) {
      status.textContent = t("push_unsupported");
      btn.classList.add("hidden");
      return;
    }
    btn.classList.remove("hidden");
    if (Notification.permission === "denied") {
      status.textContent = t("push_blocked");
      btn.textContent = t("push_enable");
      btn.disabled = true;
      return;
    }
    btn.disabled = false;
    const sub = Notification.permission === "granted"
      ? await currentPushSubscription() : null;
    if (sub) {
      status.textContent = t("push_on");
      btn.textContent = t("push_disable");
      btn.dataset.pushAction = "disable";
    } else {
      status.textContent = t("push_off");
      btn.textContent = t("push_enable");
      btn.dataset.pushAction = "enable";
    }
  }

  on("#profilePushBtn", "click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    if (btn.dataset.pushAction === "disable") {
      await removePushOnSignOut(sessionToken); /* unsubscribes this device */
      toast(t("push_off"));
    } else {
      await enablePush();
    }
    btn.disabled = false;
    updateProfilePushUI();
    updatePushUI();
  });

  on("#soundToggle", "change", (e) => {
    try { localStorage.setItem("codemen_sound", e.target.checked ? "1" : "0"); } catch (err) {}
    if (e.target.checked) chime(); /* instant feedback */
  });

  on("#langSelect", "change", (e) => setLang(e.target.value));
  on("#themeSelect", "change", (e) => applyTheme(e.target.value, true));

  on("#profileInstallBtn", "click", () => {
    if (isStandaloneApp()) { toast("✅ CodeMen app is already installed"); return; }
    if (deferredInstallPrompt || isIOS()) showInstallBanner(true);
    else toast("📱 Open your browser menu ⋮ → “Install app” / “Add to Home Screen”");
  });

  on("#profileForm", "submit", async (e) => {
    e.preventDefault();
    const btn = $("#profileSaveBtn");
    btn.disabled = true;
    setMsg("#profileMsg", "…");
    try {
      const r = await fetch("/api/profile", {
        method: "PUT",
        headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
        body: JSON.stringify({
          name: $("#pName").value.trim(),
          contact: $("#pContact").value.trim(),
          bio: $("#pBio") ? $("#pBio").value.trim() : "",
          payment_method: $("#pPayMethod").value,
          payment_account: $("#pPayAccount").value.trim(),
          payment_name: $("#pPayName").value.trim(),
          ...phase3.profilePayload()
        })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.user) {
        profileData = data;
        profileLoadedFor = data.user.id;
        $("#profileForm").dataset.filledFor = ""; /* refill from saved values */
        currentUser = Object.assign({}, currentUser, data.user);
        try { localStorage.setItem("codemen_user", JSON.stringify(currentUser)); } catch (err) {}
        renderUserNames();
        applyProfileToSellForm(true);
        renderProfile();
        setMsg("#profileMsg", t("profile_saved"), "ok");
        toast(t("profile_saved"));
      } else {
        setMsg("#profileMsg", data.error || t("profile_save_fail"), "err");
      }
    } catch (err) {
      setMsg("#profileMsg", t("profile_save_fail"), "err");
    }
    btn.disabled = false;
  });

  on("#profileLogoutBtn", "click", () => signOut());

  /* Avatar / name / footer Profile link -> /profile page */
  const goProfile = () => {
    if (PAGE === "profile") { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    window.location.href = "/profile";
  };
  on("#userAvatar", "click", goProfile);
  on("#userName", "click", goProfile);
  on("#profileLink", "click", (e) => { e.preventDefault(); goProfile(); });

  /* ---------- hamburger drawer (phone) ---------- */
  const drawer = $("#drawer"), drawerBackdrop = $("#drawerBackdrop");
  function setDrawer(open) {
    if (!drawer) return;
    drawer.classList.toggle("open", open);
    drawer.setAttribute("aria-hidden", open ? "false" : "true");
    if (drawerBackdrop) drawerBackdrop.classList.toggle("hidden", !open);
    const btn = $("#hamburgerBtn");
    if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
    document.body.style.overflow = open ? "hidden" : "";
  }
  on("#hamburgerBtn", "click", () => setDrawer(!drawer.classList.contains("open")));
  on("#drawerClose", "click", () => setDrawer(false));
  on("#drawerBackdrop", "click", () => setDrawer(false));
  if (drawer) drawer.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => setDrawer(false)));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setDrawer(false);
  });
  on("#drawerSignOut", "click", () => { setDrawer(false); signOut(); });
  on("#drawerLang", "change", (e) => setLang(e.target.value));
  on("#drawerTheme", "change", (e) => applyTheme(e.target.value, true));

  /* ---------- init ---------- */
  applyLang();
  phase3c.init();
  phase2.init();
  phase3.init();
  phase3b.init();
  applyTheme(theme, false); /* sync meta + select with head-script choice */
  renderAuth();
  scrollToHashSection();
  initGoogle();
  /* Web Push: register the service worker early so the enable
     banner/subscribe flow is instant; a push arriving while the
     site is open also refreshes the bell + top toast immediately. */
  registerServiceWorker();
  if ("serviceWorker" in navigator) {
    /* New SW took control after a deploy: reload once so the page
       never runs a stale app.js against a fresh shell. Guarded:
       only when this load was already controlled (not first visit),
       and only once per page. */
    const hadController = !!navigator.serviceWorker.controller;
    let swReloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || swReloaded) return;
      swReloaded = true;
      window.location.reload();
    });
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data && e.data.type === "codemen-push") loadNotifications(true);
    });
  }
  /* Redirect sign-in return (#auth=…) confirms itself; otherwise
     re-confirm any restored session as before. */
  if (!handleAuthHash()) verifySession();
  load();
})();
