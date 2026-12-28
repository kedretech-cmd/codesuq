/* CodeMen — phase 3 frontend factories (stages A/B/C).
   Split out of lang.js (2026-12-28, stage D) so lang.js, phase3.js
   and app.js each stay under the GitHub push size limit.
   Loaded AFTER lang.js and BEFORE app.js on every page:
   - window.CODEMEN_PHASE3(deps): explore/search/filters/handles/
     cover/tags/compare-at/draft-status/report (stage A)
   - window.CODEMEN_PHASE3B(deps): affiliate/boost/notifications
     page/support button/activity ticker/recently viewed (stage B)
   - window.CODEMEN_PHASE3C(deps): photo/poll/locked posts, groups,
     24h stories (stage C) — phase2 delegates community extras to
     it via deps.extras
   app.js passes its helpers/state and wires the results. */
"use strict";

/* ---------- phase 3 stage A: explore, global search + people,
   market filters/sorts, @handles, cover photo, tags/compare-at,
   draft/live/archived status, report listing. Factory in phase3.js
   for push size; app.js keeps only minimal hooks. ---------- */
window.CODEMEN_PHASE3 = function (deps) {
  const { $, tog, t, esc, cardHTML, bindCards, render, renderMyListings,
    signedIn, authHeaders, saveSession, toast, verifiedCheck, price,
    birr, all, getCurrentUser, isMine, getDbMode, updateListing,
    mergeListings, loadTopSellers, PAGE } = deps;
  const CATS = ["Website Code", "Mobile Apps", "Plugins",
    "Software & Tools", "Scripts & Bots", "UI Kits & Templates"];
  const CAT_ICONS = { "Website Code": "🌐", "Mobile Apps": "📱",
    "Plugins": "🧩", "Software & Tools": "🛠", "Scripts & Bots": "🤖",
    "UI Kits & Templates": "🎨" };
  const TRENDING_TERMS = ["website", "telegram bot", "mobile app",
    "plugin", "ui kit", "script"];
  const st = { exploreCat: "all", pendingStatus: null,
    editingStatus: null, coverValue: undefined, coverDirty: false,
    usernameDirty: false, peopleTerm: "", peopleTimer: null,
    mineLoadedFor: null };

  const isLive = (l) => !l.status || l.status === "live";
  const liveList = () => all().filter(isLive);
  const ratingOf = (l) => Number(l.review_count) > 0
    ? Number(l.avg_rating) || 0 : Number(l.rating) || 0;
  const api = async (url, opts) => {
    const r = await fetch(url, Object.assign({ headers: authHeaders() }, opts || {}));
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && signedIn()) saveSession(null, null);
    return { ok: r.ok, status: r.status, data };
  };
  const postJSON = (url, body) => api(url, {
    method: "POST",
    headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
    body: JSON.stringify(body)
  });

  /* ---------- @handle + compare-at price pieces (card/detail) ---------- */
  const handleHTML = (l) => l && l.seller_username
    ? ' <span class="handle">@' + esc(l.seller_username) + "</span>" : "";
  const offPct = (l) => Number(l.compare_at_usd) > Number(l.price_usd)
    ? Math.round((1 - Number(l.price_usd) / Number(l.compare_at_usd)) * 100)
    : 0;
  const money = (v) => "$" + (Number.isInteger(Number(v))
    ? Number(v) : Number(v).toFixed(2));
  function priceHTML(l) {
    const off = offPct(l);
    return '<span class="price">' + price(l) +
      (off ? ' <s class="compare-at">' + money(l.compare_at_usd) + "</s>" +
        ' <span class="off-badge">-' + off + "% " + t("off_badge") + "</span>" : "") +
      " <small>· " + birr(l) + "</small></span>";
  }
  function detailPriceHTML(l) {
    const off = offPct(l);
    return price(l) +
      (off ? ' <s class="compare-at">' + money(l.compare_at_usd) + "</s>" +
        ' <span class="off-badge">-' + off + "% " + t("off_badge") + "</span>" : "") +
      " <small>· " + birr(l) + " one-time • Telebirr / CBE / USDT</small>";
  }

  /* ---------- market filters + extra sorts (client-side) ---------- */
  function applyMarketFilters(list) {
    if (!$("#marketFilters")) return list;
    const min = Number(($("#filterMin") || {}).value);
    const max = Number(($("#filterMax") || {}).value);
    const verifiedOnly = !!($("#filterVerified") && $("#filterVerified").checked);
    const minRating = Number(($("#filterRating") || {}).value) || 0;
    return list.filter((l) =>
      (!(min > 0) || Number(l.price_usd) >= min) &&
      (!(max > 0) || Number(l.price_usd) <= max) &&
      (!verifiedOnly || !!l.seller_verified || l.user_id == null) &&
      (ratingOf(l) >= minRating));
  }
  function compareSort(sort, a, b, byNewest) {
    if (sort === "top-rated")
      return ratingOf(b) - ratingOf(a) ||
        (Number(b.review_count) || 0) - (Number(a.review_count) || 0) ||
        byNewest(a, b);
    if (sort === "best-selling")
      return (Number(b.sales) || 0) - (Number(a.sales) || 0) || byNewest(a, b);
    if (sort === "most-viewed")
      return (Number(b.views) || 0) - (Number(a.views) || 0) || byNewest(a, b);
    return null;
  }
  function initFilters() {
    const box = $("#marketFilters");
    if (!box) return;
    if (window.innerWidth > 760) box.open = true;
    ["#filterMin", "#filterMax", "#filterVerified", "#filterRating"]
      .forEach((sel) => {
        const el = $(sel);
        if (el) el.addEventListener("input", render);
        if (el) el.addEventListener("change", render);
      });
    const clear = $("#filterClear");
    if (clear) clear.addEventListener("click", () => {
      ["#filterMin", "#filterMax"].forEach((sel) => { if ($(sel)) $(sel).value = ""; });
      if ($("#filterVerified")) $("#filterVerified").checked = false;
      if ($("#filterRating")) $("#filterRating").value = "0";
      render();
    });
  }

  /* ---------- global search + people + trending chips ---------- */
  function initGlobalSearch() {
    const form = $("#globalSearchForm");
    if (form) form.addEventListener("submit", (e) => {
      e.preventDefault();
      const term = ($("#globalSearchInput").value || "").trim();
      if (PAGE === "market" && $("#searchInput")) {
        $("#searchInput").value = term;
        $("#searchInput").dispatchEvent(new Event("input", { bubbles: true }));
        loadPeople(term);
        $("#market").scrollIntoView({ behavior: "smooth" });
      } else {
        window.location.href = "/market" +
          (term ? "?q=" + encodeURIComponent(term) : "?focus=1");
      }
    });
    const input = $("#searchInput");
    if (input && PAGE === "market") {
      input.addEventListener("input", () => {
        clearTimeout(st.peopleTimer);
        st.peopleTimer = setTimeout(() => loadPeople(input.value.trim()), 300);
      });
      const params = new URLSearchParams(window.location.search);
      if (params.get("focus")) setTimeout(() => input.focus(), 350);
    }
  }
  function renderTrendingChips(show) {
    const box = $("#trendingChips");
    if (!box) return;
    box.classList.toggle("hidden", !show);
    if (!show) return;
    box.innerHTML = "<span>" + t("trending_searches") + "</span>" +
      TRENDING_TERMS.map((term) =>
        '<button class="cat trend-chip" type="button" data-trend="' +
        esc(term) + '">' + esc(term) + "</button>").join("");
    box.querySelectorAll("[data-trend]").forEach((b) =>
      b.addEventListener("click", () => {
        const input = $("#searchInput");
        if (input) {
          input.value = b.dataset.trend;
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        loadPeople(b.dataset.trend);
      }));
  }
  async function loadPeople(term) {
    const section = $("#peopleSection"), row = $("#peopleRow");
    if (!section || !row) return;
    st.peopleTerm = String(term || "").trim();
    renderTrendingChips(!st.peopleTerm);
    if (!st.peopleTerm) { section.classList.add("hidden"); row.innerHTML = ""; return; }
    section.classList.remove("hidden");
    try {
      const { ok, data } = await api("/api/people?q=" +
        encodeURIComponent(st.peopleTerm));
      const people = ok && Array.isArray(data.people) ? data.people : [];
      row.innerHTML = people.length ? people.map((person) =>
        '<div class="seller-chip">' +
        (person.picture
          ? '<img class="seller-chip-ava" src="' + esc(person.picture) +
            '" alt="" loading="lazy" referrerpolicy="no-referrer">'
          : '<span class="seller-chip-ava ava-initial">' +
            esc(String(person.name || "?").trim().charAt(0).toUpperCase() || "?") +
            "</span>") +
        '<div class="seller-chip-body"><a href="' +
        (person.username ? "/seller?u=" + encodeURIComponent(person.username)
          : "/seller?id=" + person.id) + '"><b>' + esc(person.name) +
        "</b></a>" + verifiedCheck(person.is_verified_seller) +
        (person.username
          ? '<p class="handle">@' + esc(person.username) + "</p>" : "") +
        '<p class="hint">' + esc(person.followers) + " " +
        t("followers_stat") + " · " + esc(person.listings) + " " +
        t("listings_word") + "</p></div>" +
        (person.is_self ? "" :
          '<button class="btn btn-sm follow-btn ' +
          (person.is_following ? "following" : "btn-accent") +
          '" type="button" data-follow-person="' + person.id + '">' +
          (person.is_following ? t("following_btn") : t("follow_btn")) +
          "</button>") +
        "</div>").join("")
        : '<p class="empty">' + t("people_none") + "</p>";
    } catch (e) {
      row.innerHTML = '<p class="empty">' + t("people_none") + "</p>";
    }
  }

  /* ---------- explore page ---------- */
  function exploreRow(sel, list) {
    const row = $(sel);
    if (!row) return;
    row.innerHTML = list.length ? list.map(cardHTML).join("")
      : '<p class="empty">' + t("explore_none") + "</p>";
    bindCards(row, list);
  }
  function renderExplore() {
    if (PAGE !== "explore") return;
    const pool = liveList().filter((l) =>
      st.exploreCat === "all" || l.category === st.exploreCat);
    const byNewest = (a, b) =>
      String(b.created_at || "").localeCompare(String(a.created_at || "")) ||
      (Number(b.id) || 0) - (Number(a.id) || 0);
    exploreRow("#exploreTrending", pool.slice().sort((a, b) =>
      ((Number(b.views) || 0) + (Number(b.sales) || 0) * 20) -
      ((Number(a.views) || 0) + (Number(a.sales) || 0) * 20)).slice(0, 10));
    exploreRow("#exploreNew", pool.slice().sort(byNewest).slice(0, 10));
    exploreRow("#exploreTopRated", pool.slice().sort((a, b) =>
      ratingOf(b) - ratingOf(a) ||
      (Number(b.review_count) || 0) - (Number(a.review_count) || 0) ||
      byNewest(a, b)).slice(0, 10));
    const grid = $("#exploreCats");
    if (grid) {
      const counts = {};
      liveList().forEach((l) => { counts[l.category] = (counts[l.category] || 0) + 1; });
      grid.innerHTML = CATS.map((cat) =>
        '<a class="explore-cat" href="/market?cat=' +
        encodeURIComponent(cat) + '"><span class="explore-cat-ico">' +
        CAT_ICONS[cat] + "</span><b>" + esc(cat) + "</b><small>" +
        esc(counts[cat] || 0) + " " + t("listings_word") + "</small></a>").join("");
    }
    document.querySelectorAll("[data-explore-cat]").forEach((b) =>
      b.classList.toggle("active", b.dataset.exploreCat === st.exploreCat));
  }
  function initExplore() {
    if (PAGE !== "explore") return;
    document.querySelectorAll("[data-explore-cat]").forEach((b) =>
      b.addEventListener("click", () => {
        st.exploreCat = b.dataset.exploreCat;
        renderExplore();
      }));
    renderExplore();
  }

  /* ---------- my listings: status badge + actions ---------- */
  const statusBadgeHTML = (l) =>
    ' <span class="chip status-chip status-' + esc(l.status || "live") +
    '">' + t("status_" + (l.status || "live")) + "</span>";
  function myActionsHTML(l) {
    if (String(l.id).startsWith("local-")) return "";
    const status = l.status || "live";
    const btn = (next, label) =>
      '<button class="btn btn-ghost btn-sm" type="button" ' +
      'data-listing-status="' + next + '" data-listing-id="' +
      esc(l.id) + '">' + label + "</button>";
    if (status === "draft")
      return btn("live", t("publish_listing_btn")) + btn("archived", t("archive_btn"));
    if (status === "archived")
      return btn("live", t("unarchive_btn"));
    return btn("archived", t("archive_btn"));
  }
  async function setListingStatus(id, status, btn) {
    if (btn) btn.disabled = true;
    const { ok, data } = await postJSON("/api/listing-status",
      { id: Number(id), status });
    if (ok && data.listing) {
      updateListing(data.listing);
      toast(t("status_updated"));
      render(); renderMyListings(); renderExplore();
    } else {
      toast(data.error || "Could not update the listing.");
      if (btn) btn.disabled = false;
    }
  }

  /* ---------- own listings incl. draft/archived ---------- */
  async function loadMine() {
    if (!signedIn() || !getDbMode()) return;
    if (st.mineLoadedFor === getCurrentUser().id) return;
    st.mineLoadedFor = getCurrentUser().id;
    try {
      const { ok, data } = await api("/api/listings?mine=1");
      if (ok && Array.isArray(data.listings)) {
        mergeListings(data.listings);
        render(); renderMyListings(); renderExplore();
      } else st.mineLoadedFor = null;
    } catch (e) { st.mineLoadedFor = null; }
  }

  /* ---------- sell form extras: tags/compare-at/draft ---------- */
  function fillSellExtras(l) {
    st.editingStatus = l ? (l.status || "live") : null;
    st.pendingStatus = null;
    if ($("#sTags")) $("#sTags").value =
      (Array.isArray(l && l.tags) ? l.tags : []).join(", ");
    if ($("#sCompare")) $("#sCompare").value =
      l && l.compare_at_usd != null ? Number(l.compare_at_usd) : "";
    if ($("#sCommission")) $("#sCommission").value =
      l && Number(l.commission_pct) > 0 ? Number(l.commission_pct) : "";
    const btn = $("#publishBtn");
    if (btn && l) {
      btn.dataset.i18n = st.editingStatus === "draft"
        ? "publish_listing_btn" : "save_changes";
      btn.textContent = t(btn.dataset.i18n);
    }
  }
  function resetSellExtras() {
    st.editingStatus = null; st.pendingStatus = null;
    if ($("#sTags")) $("#sTags").value = "";
    if ($("#sCompare")) $("#sCompare").value = "";
    if ($("#sCommission")) $("#sCommission").value = "";
  }
  function sellPayload() {
    const payload = {
      tags: $("#sTags") ? $("#sTags").value.trim() : "",
      compare_at_usd: $("#sCompare") && $("#sCompare").value !== ""
        ? Number($("#sCompare").value) : null,
      commission_pct: $("#sCommission") && $("#sCommission").value !== ""
        ? Number($("#sCommission").value) : 0
    };
    if (st.pendingStatus) payload.status = st.pendingStatus;
    return payload;
  }
  function initSellExtras() {
    const draft = $("#draftBtn"), form = $("#sellForm");
    if (draft && form) draft.addEventListener("click", () => {
      st.pendingStatus = "draft";
      if (form.requestSubmit) form.requestSubmit();
      else form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    const publish = $("#publishBtn");
    if (publish) publish.addEventListener("click", () => {
      st.pendingStatus = (!st.editingStatus || st.editingStatus === "draft")
        ? "live" : null; /* editing live/archived keeps its status */
    });
  }

  /* ---------- profile extras: @username + cover ---------- */
  function paintCoverPreview() {
    const img = $("#coverPreview");
    if (img) {
      if (st.coverValue) { img.src = st.coverValue; img.classList.remove("hidden"); }
      else { img.removeAttribute("src"); img.classList.add("hidden"); }
    }
    tog("#coverRemoveBtn", !st.coverValue);
  }
  function renderProfileExtras(u) {
    if (!u) return;
    const banner = $("#profileCover");
    if (banner) {
      banner.innerHTML = u.cover
        ? '<img src="' + esc(u.cover) + '" alt="">' : "";
      banner.classList.toggle("hidden", !u.cover);
      const card = banner.closest(".profile-card");
      if (card) card.classList.toggle("has-cover", !!u.cover);
    }
    const handle = $("#profileHandle");
    if (handle) {
      handle.textContent = u.username ? "@" + u.username : "";
      handle.classList.toggle("hidden", !u.username);
    }
    const input = $("#pUsername");
    if (input && !st.usernameDirty && document.activeElement !== input)
      input.value = u.username || "";
    if (!st.coverDirty) {
      st.coverValue = u.cover || null;
      paintCoverPreview();
    }
  }
  function profilePayload() {
    const payload = {};
    if ($("#pUsername")) payload.username = $("#pUsername").value.trim();
    if (st.coverValue !== undefined) payload.cover = st.coverValue;
    st.usernameDirty = false; st.coverDirty = false;
    return payload;
  }
  function initProfileExtras() {
    const input = $("#pUsername");
    if (input) input.addEventListener("input", () => { st.usernameDirty = true; });
    const file = $("#pCoverFile");
    if (file) file.addEventListener("change", async () => {
      const chosen = file.files && file.files[0];
      file.value = "";
      if (!chosen) return;
      try {
        st.coverValue = await window.CODEMEN_IMAGE.compressImage(chosen,
          { maxDim: 1200, quality: 0.82, capKB: 700 });
        st.coverDirty = true;
        paintCoverPreview();
      } catch (e) { toast("⚠️ Please choose an image file (JPG, PNG…)"); }
    });
    const remove = $("#coverRemoveBtn");
    if (remove) remove.addEventListener("click", () => {
      st.coverValue = null; st.coverDirty = true; paintCoverPreview();
    });
  }

  /* ---------- detail modal: tag chips + report + non-live ---------- */
  function paintDetail(l) {
    const meta = $("#dMeta");
    let tagsBox = $("#dTags");
    if (meta && !tagsBox) {
      tagsBox = document.createElement("div");
      tagsBox.id = "dTags"; tagsBox.className = "tags d-tags";
      meta.parentNode.insertBefore(tagsBox, meta.nextSibling);
    }
    const tags = Array.isArray(l.tags) ? l.tags : [];
    if (tagsBox) {
      tagsBox.innerHTML = tags.map((tag) =>
        '<a class="tag-chip" href="/market?q=' +
        encodeURIComponent(tag) + '">' + esc(tag) + "</a>").join("");
      tagsBox.classList.toggle("hidden", !tags.length);
    }
    const buy = $("#dBuy");
    if (buy && !isLive(l)) {
      buy.disabled = true;
      buy.textContent = t("status_" + l.status) + " — " + t("not_live_note");
    } else if (buy) buy.disabled = false;
    /* Report button + inline reason form (signed-in, not owner). */
    const actions = document.querySelector("#detailModal .detail-actions");
    if (!actions) return;
    let btn = $("#dReport");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "dReport"; btn.type = "button";
      btn.className = "btn btn-ghost";
      actions.appendChild(btn);
    }
    let form = $("#reportForm");
    if (!form) {
      form = document.createElement("div");
      form.id = "reportForm"; form.className = "report-form hidden";
      form.innerHTML =
        '<textarea id="reportReason" rows="2" maxlength="300"></textarea>' +
        '<button class="btn btn-accent btn-sm" id="reportSend" type="button"></button>';
      actions.parentNode.insertBefore(form, actions.nextSibling);
    }
    form.classList.add("hidden");
    const canReport = signedIn() && !isMine(l) && isLive(l) &&
      getDbMode() && Number.isInteger(Number(l.id));
    btn.classList.toggle("hidden", !canReport);
    btn.textContent = t("report_btn");
    $("#reportReason").placeholder = t("report_ph");
    $("#reportReason").value = "";
    $("#reportSend").textContent = t("report_send");
    btn.onclick = () => {
      if (!signedIn()) { toast(t("report_signin")); return; }
      form.classList.toggle("hidden");
      if (!form.classList.contains("hidden")) $("#reportReason").focus();
    };
    $("#reportSend").onclick = async () => {
      const reason = $("#reportReason").value.trim();
      if (!reason) { $("#reportReason").focus(); return; }
      const send = $("#reportSend");
      send.disabled = true;
      const { ok, data } = await postJSON("/api/report",
        { listing_id: Number(l.id), reason });
      send.disabled = false;
      if (ok) { form.classList.add("hidden"); toast(t("report_sent")); }
      else toast(data.error || "Could not send the report.");
    };
  }

  function init() {
    initGlobalSearch();
    initFilters();
    initExplore();
    initSellExtras();
    initProfileExtras();
    document.addEventListener("click", (e) => {
      const statusBtn = e.target.closest("[data-listing-status]");
      if (statusBtn) {
        setListingStatus(statusBtn.dataset.listingId,
          statusBtn.dataset.listingStatus, statusBtn);
        return;
      }
      const followBtn = e.target.closest("[data-follow-person]");
      if (followBtn) {
        if (!signedIn()) { toast(t("follow_signin")); return; }
        followBtn.disabled = true;
        const following = followBtn.classList.contains("following");
        const done = following
          ? api("/api/follow?seller_id=" + followBtn.dataset.followPerson,
              { method: "DELETE" })
          : postJSON("/api/follow",
              { seller_id: Number(followBtn.dataset.followPerson) });
        done.then(({ ok, data }) => {
          if (ok) loadPeople(st.peopleTerm);
          else { toast(data.error || "Could not update following."); followBtn.disabled = false; }
        });
      }
    });
    if (PAGE === "market") {
      const q = new URLSearchParams(window.location.search).get("q") || "";
      loadPeople(q);
    }
  }
  function afterLoad() {
    renderExplore();
    loadMine();
    if (PAGE === "market" && $("#searchInput"))
      loadPeople($("#searchInput").value.trim());
  }
  function onAuth() {
    if (!signedIn()) st.mineLoadedFor = null;
    loadMine();
    if (PAGE === "explore" && loadTopSellers) loadTopSellers();
    if (PAGE === "market") loadPeople(st.peopleTerm);
  }
  return { init, onAuth, afterLoad, isLive, liveList, handleHTML,
    priceHTML, detailPriceHTML, applyMarketFilters, compareSort,
    renderExplore, loadPeople, statusBadgeHTML, myActionsHTML,
    fillSellExtras, resetSellExtras, sellPayload,
    renderProfileExtras, profilePayload, paintDetail };
};

/* ---------- phase 3 stage B: affiliate/resell, boost,
   notifications page, support button, activity ticker,
   recently viewed. Factory in phase3.js for push size; app.js keeps
   only minimal hooks (share URL, detail paint, order ref, my-listing
   boost button, record-recent on detail open). Money goes directly
   to sellers/promoters — there is no CodeMen balance to cash out. */
window.CODEMEN_PHASE3B = function (deps) {
  const { $, tog, t, esc, cardHTML, bindCards, signedIn, authHeaders,
    saveSession, toast, all, getCurrentUser, isMine, getDbMode,
    getProfileData, copyText, renderMyListings, getOpenNotification,
    PAGE } = deps;
  const st = { boostPending: new Set(), boostsLoadedFor: null,
    notifs: [], activity: [], actIdx: 0,
    actTimer: null, actPaused: false, actLoaded: false };
  const api = async (url, opts) => {
    const r = await fetch(url, Object.assign({ headers: authHeaders() }, opts || {}));
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && signedIn()) saveSession(null, null);
    return { ok: r.ok, status: r.status, data };
  };
  const postJSON = (url, body) => api(url, {
    method: "POST",
    headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
    body: JSON.stringify(body)
  });
  const money = (v) => "$" + Number(v || 0).toFixed(2) +
    " <small>· " + Math.round(Number(v || 0) * 160).toLocaleString("en-US") +
    " ብር</small>";
  const ago = (iso) => {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    return Math.floor(s / 86400) + "d ago";
  };

  /* ---------- affiliate referral capture + share link ---------- */
  function captureRef() {
    try {
      const ref = Number(new URLSearchParams(window.location.search).get("ref"));
      if (Number.isInteger(ref) && ref > 0)
        sessionStorage.setItem("codemen_ref", String(ref));
    } catch (e) {}
  }
  function storedRef() {
    try {
      const ref = Number(sessionStorage.getItem("codemen_ref"));
      return Number.isInteger(ref) && ref > 0 ? ref : null;
    } catch (e) { return null; }
  }
  /* Order payload piece: server re-validates every guard. */
  function orderRefPayload(l) {
    const ref = storedRef();
    if (!ref || !l || !(Number(l.commission_pct) > 0)) return {};
    if (signedIn() && ref === Number(getCurrentUser().id)) return {};
    if (l.user_id != null && ref === Number(l.user_id)) return {};
    return { ref_user_id: ref };
  }
  function shareUrl(l) {
    let url = window.location.origin + "/market?listing=" +
      encodeURIComponent(l.id);
    if (signedIn() && Number(l.commission_pct) > 0 && !isMine(l))
      url += "&ref=" + Number(getCurrentUser().id);
    return url;
  }
  function paintDetailAffiliate(l) {
    const actions = document.querySelector("#detailModal .detail-actions");
    if (!actions) return;
    let box = $("#dAffiliate");
    if (!box) {
      box = document.createElement("div");
      box.id = "dAffiliate"; box.className = "affiliate-box";
      actions.parentNode.insertBefore(box, actions);
    }
    const show = signedIn() && !isMine(l) &&
      Number(l.commission_pct) > 0 && (!l.status || l.status === "live");
    box.classList.toggle("hidden", !show);
    if (!show) { box.innerHTML = ""; return; }
    box.innerHTML = "<p>" + esc(t("aff_earn_note")
      .replace("{pct}", Number(l.commission_pct))) + "</p>" +
      '<button class="btn btn-accent btn-sm" id="dAffCopy" type="button">' +
      esc(t("aff_copy_btn")) + "</button>";
    $("#dAffCopy").addEventListener("click", () =>
      copyText(shareUrl(l), t("link_copied")));
  }

  /* ---------- boost (paid pin request) ---------- */
  function boostButtonHTML(l) {
    if (!l || String(l.id).startsWith("local-") ||
        !Number.isInteger(Number(l.id)) || l.pinned ||
        (l.status && l.status !== "live")) return "";
    const pending = st.boostPending.has(Number(l.id));
    return '<button class="btn btn-ghost btn-sm" type="button" title="' +
      esc(t("boost_note")) + '" data-boost="' +
      esc(l.id) + '"' + (pending ? " disabled" : "") + ">" +
      esc(pending ? t("boost_pending_btn") : t("boost_btn")) + "</button>";
  }
  async function loadBoosts() {
    if (PAGE !== "sell" || !signedIn() || !getDbMode()) return;
    if (st.boostsLoadedFor === getCurrentUser().id) return;
    st.boostsLoadedFor = getCurrentUser().id;
    try {
      const { ok, data } = await api("/api/boost");
      if (ok && Array.isArray(data.boost_requests)) {
        st.boostPending = new Set(data.boost_requests
          .filter((b) => b.status === "pending")
          .map((b) => Number(b.listing_id)));
        renderMyListings();
      } else st.boostsLoadedFor = null;
    } catch (e) { st.boostsLoadedFor = null; }
  }
  async function requestBoost(id, btn) {
    if (!signedIn()) { toast(t("signin_first")); return; }
    if (btn) btn.disabled = true;
    const { ok, data } = await postJSON("/api/boost",
      { listing_id: Number(id) });
    if (ok) {
      st.boostPending.add(Number(id));
      toast(t("boost_sent"));
      renderMyListings();
    } else {
      toast(data.error || "Could not send the boost request.");
      if (data.error && /already pending/i.test(data.error)) {
        st.boostPending.add(Number(id));
        renderMyListings();
      } else if (btn) btn.disabled = false;
    }
  }

  /* ---------- affiliate earnings (profile) ----------
     Display only: approved/pending commissions owed by sellers,
     who pay the promoter directly. No CodeMen balance/cash-out. */
  function renderAffiliate() {
    const box = $("#affiliateBox");
    if (!box) return;
    if (!signedIn()) { box.innerHTML = ""; return; }
    const pd = getProfileData && getProfileData();
    const c = (pd && pd.counts) || null;
    if (!c) { box.innerHTML = ""; return; }
    const cell = (val, label) =>
      '<div class="dash-cell"><b>' + val + "</b><span>" + esc(label) +
      "</span></div>";
    box.innerHTML =
      '<div class="affiliate-card"><h3>' + esc(t("aff_title")) + "</h3>" +
      '<div class="dash-grid affiliate-grid">' +
      cell(money(c.affiliate_approved_usd), t("aff_approved")) +
      cell(money(c.affiliate_pending_usd), t("aff_pending")) +
      "</div><p class=\"hint\">" + esc(t("aff_note")) + "</p></div>";
  }

  /* ---------- notifications page (/notifications) ---------- */
  function renderNotifPage() {
    const list = $("#notifPageList");
    if (!list) return;
    tog("#notifGate", signedIn());
    tog("#notifMain", !signedIn());
    if (!signedIn()) return;
    list.innerHTML = st.notifs.length ? st.notifs.map((n) =>
      '<button class="notif-item notif-page-item' +
      (n.is_read ? "" : " unread") + '" type="button" data-notif-page="' +
      esc(n.id) + '" data-type="' + esc(n.type) + '" data-listing="' +
      esc(n.listing_id == null ? "" : n.listing_id) + '">' +
      '<span class="notif-title">' + esc(n.title) +
      "<small>" + esc(ago(n.created_at)) + "</small></span>" +
      '<span class="notif-body">' + esc(n.body) + "</span></button>").join("")
      : '<p class="empty">' + esc(t("notif_empty")) + "</p>";
    list.querySelectorAll("[data-notif-page]").forEach((el) =>
      el.addEventListener("click", () => {
        const open = getOpenNotification && getOpenNotification();
        if (open) open(el.dataset.notifPage, el.dataset.type,
          el.dataset.listing);
      }));
  }
  async function loadNotifPage() {
    if (PAGE !== "notifications") return;
    renderNotifPage();
    if (!signedIn()) return;
    try {
      const { ok, data } = await api("/api/notifications?limit=100");
      if (ok) {
        st.notifs = Array.isArray(data.notifications)
          ? data.notifications : [];
        renderNotifPage();
      }
    } catch (e) { /* keep last known */ }
  }
  function initNotifPage() {
    if (PAGE !== "notifications") return;
    const btn = $("#notifPageReadAll");
    if (btn && !btn.dataset.wired) {
      btn.dataset.wired = "1";
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        await postJSON("/api/notifications", { action: "read" })
          .catch(() => {});
        st.notifs = st.notifs.map((n) =>
          Object.assign({}, n, { is_read: true }));
        btn.disabled = false;
        renderNotifPage();
      });
    }
    loadNotifPage();
  }

  /* ---------- floating support button (chat admin) ---------- */
  function paintSupport() {
    if (PAGE === "messages") return;
    let btn = $("#supportBtn");
    if (!btn) {
      btn = document.createElement("a");
      btn.id = "supportBtn";
      btn.className = "support-btn";
      btn.href = "/messages?to=0";
      document.body.appendChild(btn);
    }
    btn.textContent = t("support_btn");
    btn.setAttribute("aria-label", t("support_btn"));
  }

  /* ---------- home activity ticker ---------- */
  function activityText(a) {
    const key = a.type === "sale" ? "act_sale"
      : a.type === "listing" ? "act_listing"
      : a.type === "follow" ? "act_follow" : "act_post";
    return t(key).replace("{name}", a.name || "")
      .replace("{title}", a.title || "")
      .replace("{target}", a.target || "");
  }
  function paintActivity() {
    const box = $("#activityTicker");
    if (!box) return;
    if (!st.activity.length) { box.classList.add("hidden"); return; }
    box.classList.remove("hidden");
    const a = st.activity[st.actIdx % st.activity.length];
    const inner = '<span class="ticker-dot" aria-hidden="true"></span>' +
      "<b>" + esc(t("activity_live")) + "</b><span class=\"ticker-text\">" +
      esc(activityText(a)) + "</span><small>" + esc(ago(a.created_at)) +
      "</small>";
    box.innerHTML = a.listing_id
      ? '<a class="ticker-in" href="/market?listing=' +
        encodeURIComponent(a.listing_id) + '">' + inner + "</a>"
      : '<span class="ticker-in">' + inner + "</span>";
  }
  async function loadActivity() {
    const box = $("#activityTicker");
    if (!box || st.actLoaded) return;
    st.actLoaded = true;
    try {
      const { ok, data } = await api("/api/activity");
      st.activity = ok && Array.isArray(data.activity) ? data.activity : [];
    } catch (e) { st.activity = []; }
    paintActivity();
    if (st.activity.length > 1 && !st.actTimer) {
      st.actTimer = setInterval(() => {
        if (st.actPaused || document.hidden) return;
        st.actIdx = (st.actIdx + 1) % st.activity.length;
        paintActivity();
      }, 4000);
      const pause = (v) => () => { st.actPaused = v; };
      box.addEventListener("mouseenter", pause(true));
      box.addEventListener("mouseleave", pause(false));
      box.addEventListener("touchstart", pause(true), { passive: true });
      box.addEventListener("touchend", pause(false), { passive: true });
      box.addEventListener("focusin", pause(true));
      box.addEventListener("focusout", pause(false));
    }
  }

  /* ---------- recently viewed (home row) ---------- */
  function recentIds() {
    try {
      const ids = JSON.parse(localStorage.getItem("codemen_recent") || "[]");
      return Array.isArray(ids) ? ids.map(Number).filter((n) => n > 0) : [];
    } catch (e) { return []; }
  }
  function recordRecent(l) {
    if (!l || !Number.isInteger(Number(l.id))) return;
    const id = Number(l.id);
    const ids = [id].concat(recentIds().filter((x) => x !== id)).slice(0, 10);
    try { localStorage.setItem("codemen_recent", JSON.stringify(ids)); }
    catch (e) {}
    renderRecent();
  }
  function renderRecent() {
    const section = $("#recentSection"), row = $("#recentRow");
    if (!section || !row) return;
    const pool = all();
    const list = recentIds()
      .map((id) => pool.find((x) => Number(x.id) === id))
      .filter((l) => l && (!l.status || l.status === "live"));
    section.classList.toggle("hidden", list.length < 2);
    if (list.length < 2) { row.innerHTML = ""; return; }
    row.innerHTML = list.map(cardHTML).join("");
    bindCards(row, list);
  }

  function init() {
    captureRef();
    paintSupport();
    loadActivity();
    renderRecent();
    const clear = $("#recentClear");
    if (clear && !clear.dataset.wired) {
      clear.dataset.wired = "1";
      clear.addEventListener("click", () => {
        try { localStorage.removeItem("codemen_recent"); } catch (e) {}
        renderRecent();
      });
    }
    initNotifPage();
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-boost]");
      if (btn && !btn.disabled) requestBoost(btn.dataset.boost, btn);
    });
    if (PAGE === "profile") renderAffiliate();
    if (PAGE === "sell") loadBoosts();
  }
  function afterLoad() {
    renderRecent();
    loadActivity();
    loadBoosts();
  }
  function onAuth() {
    paintSupport();
    if (!signedIn()) {
      st.boostPending = new Set(); st.boostsLoadedFor = null;
      st.notifs = [];
    }
    if (PAGE === "profile") renderAffiliate();
    if (PAGE === "sell") loadBoosts();
    if (PAGE === "notifications") loadNotifPage();
  }
  function onLang() {
    paintSupport();
    paintActivity();
    renderRecent();
    renderAffiliate();
    renderNotifPage();
  }
  return { init, onAuth, afterLoad, onLang, captureRef, storedRef,
    orderRefPayload, shareUrl, paintDetailAffiliate, boostButtonHTML,
    loadBoosts, renderAffiliate, recordRecent, renderRecent,
    loadActivity };
};

/* ---------- phase 3 stage C (final): community extras ----------
   Photo posts, polls, locked/paid teaser posts, groups, 24h
   stories. Factory in phase3.js for push size; phase2 owns the feed
   and delegates here via deps.extras (postBodyHTML/postExtrasHTML/
   bindFeed/composerPayload/handleTab/feedQuery). app.js keeps only
   init/onAuth/onLang hooks. Locked bodies never reach this code for
   non-authors — the API sends only the ~80-char teaser. */
window.CODEMEN_PHASE3C = function (deps) {
  const { $, t, esc, signedIn, authHeaders, saveSession, toast,
    verifiedCheck, getCurrentUser, isAdminUser, PAGE, getPhase2 } = deps;
  const EMOJIS = ["🌍", "💻", "📱", "🤖", "🎨", "🚀", "💰", "🧩", "🔌", "🛒"];
  const COLORS = ["#b6f34a", "#4ac8f3", "#f34a8c", "#f3b64a",
    "#9a6bff", "#4af3b6", "#f36a4a", "#e8e8e8"];
  const st = { groups: [], groupsLoaded: false, groupId: null,
    stories: [], image: null, pollOn: false, lockedOn: false,
    emoji: EMOJIS[0], color: COLORS[0], storyImage: null,
    viewer: null, viewerTimer: null };
  const ago = (iso) => {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m";
    if (s < 86400) return Math.floor(s / 3600) + "h";
    return Math.floor(s / 86400) + "d";
  };
  const ava = (name, pic, cls) => pic
    ? '<img class="' + cls + '" src="' + esc(pic) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
    : '<span class="' + cls + ' ava-initial">' +
      esc(String(name || "?").trim().charAt(0).toUpperCase() || "?") + "</span>";
  const api = async (url, opts) => {
    const r = await fetch(url, Object.assign({ headers: authHeaders() }, opts || {}));
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && signedIn()) saveSession(null, null);
    return { ok: r.ok, status: r.status, data };
  };
  const postJSON = (url, body) => api(url, {
    method: "POST",
    headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
    body: JSON.stringify(body)
  });
  const fmtPrice = (v) => {
    const n = Number(v || 0);
    return "$" + (Number.isInteger(n) ? n : n.toFixed(2)) +
      " · " + Math.round(n * 160).toLocaleString("en-US") + " ብር";
  };
  const reloadFeed = () => {
    const p2 = getPhase2 && getPhase2();
    if (p2 && p2.loadFeed) p2.loadFeed();
  };
  async function pickPhoto(file) {
    if (!file) return null;
    try {
      return await window.CODEMEN_IMAGE.compressImage(file,
        { maxDim: 1024, quality: 0.82, capKB: 450 });
    } catch (e) { toast(t("photo_bad")); return null; }
  }

  /* ---------- post card extras (called by phase2) ---------- */
  function groupBadgeHTML(p) {
    if (!p.group) return "";
    return ' · <button type="button" class="post-group-badge" data-open-group="' +
      p.group.id + '">' + esc(p.group.emoji) + " " + esc(p.group.name) + "</button>";
  }
  function postBodyHTML(p) {
    const mine = signedIn() && Number(p.user_id) === Number(getCurrentUser().id);
    if (p.locked && !mine && !isAdminUser()) {
      const draft = t("locked_draft").replace("{price}", fmtPrice(p.price_usd));
      return '<div class="locked-post">' +
        (p.body ? '<p class="post-body">' + esc(p.body) + "…</p>" : "") +
        '<div class="locked-blur" aria-hidden="true"><span></span><span></span><span></span></div>' +
        '<div class="locked-overlay"><b>🔒 ' + esc(fmtPrice(p.price_usd)) + "</b>" +
        '<a class="btn btn-accent btn-sm" href="/messages?to=' + p.user_id +
        "&post=" + p.id + "&draft=" + encodeURIComponent(draft) + '">' +
        esc(t("locked_unlock")) + "</a></div></div>";
    }
    return (p.locked
      ? '<p class="locked-own-badge">' + esc(t("locked_badge")) + " · " +
        esc(fmtPrice(p.price_usd)) + "</p>" : "") +
      (p.body ? '<p class="post-body">' + esc(p.body) + "</p>" : "");
  }
  function pollHTML(p) {
    if (!p.poll) return "";
    const total = p.poll.total_votes || 0;
    return '<div class="poll">' + p.poll.options.map((opt, i) => {
      const votes = p.poll.votes[i] || 0;
      const pct = total ? Math.round((votes / total) * 100) : 0;
      const mine = p.poll.my_vote === i;
      return '<button type="button" class="poll-opt' + (mine ? " mine" : "") +
        '" data-poll-vote="' + p.id + ":" + i + '">' +
        '<span class="poll-bar" style="width:' + pct + '%"></span>' +
        '<span class="poll-label">' + (mine ? "✓ " : "") + esc(opt) + "</span>" +
        '<span class="poll-pct">' + pct + "%</span></button>";
    }).join("") +
      '<p class="hint poll-total">📊 ' + total + " " + esc(t("poll_votes")) + "</p></div>";
  }
  function postExtrasHTML(p) {
    return (p.image
      ? '<img class="post-photo" src="' + esc(p.image) + '" alt="" loading="lazy">'
      : "") + pollHTML(p);
  }
  function bindFeed(feed, posts, onPoll) {
    feed.querySelectorAll("[data-poll-vote]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!signedIn()) { toast(t("poll_signin")); return; }
        const parts = b.dataset.pollVote.split(":");
        const postId = Number(parts[0]), idx = Number(parts[1]);
        b.disabled = true;
        const { ok, data } = await postJSON("/api/posts",
          { action: "vote", post_id: postId, option_idx: idx });
        if (ok && data.poll) {
          const post = posts.find((x) => x.id === postId);
          if (post) onPoll(post, data.poll);
        } else { toast(data.error || "Could not vote."); b.disabled = false; }
      }));
    feed.querySelectorAll("[data-open-group]").forEach((b) =>
      b.addEventListener("click", () => openGroup(Number(b.dataset.openGroup))));
  }
  function feedQuery() { return st.groupId ? "&group=" + st.groupId : ""; }
  function emptyFeedText() {
    return st.groupId ? t("group_feed_empty") : null;
  }

  /* ---------- composer extras ---------- */
  function composerPayload() {
    const payload = {};
    if (st.image) payload.image = st.image;
    if (st.pollOn) {
      payload.poll_options = Array.from(
        document.querySelectorAll(".poll-input"))
        .map((i) => i.value.trim()).filter(Boolean);
    }
    if (st.lockedOn) {
      payload.locked = true;
      const priceEl = $("#composerLockPrice");
      payload.price_usd = priceEl ? Number(priceEl.value) : null;
    }
    const sel = $("#composerGroup");
    if (sel && sel.value) payload.group_id = Number(sel.value);
    return payload;
  }
  function validateComposer(body) {
    if (st.pollOn) {
      const opts = composerPayload().poll_options || [];
      if (opts.length < 2 || opts.length > 4) return t("poll_need_two");
    }
    if (st.lockedOn) {
      if (String(body || "").trim().length <= 80) return t("locked_need_body");
      const priceEl = $("#composerLockPrice");
      if (!priceEl || !(Number(priceEl.value) > 0)) return t("locked_need_price");
    }
    return null;
  }
  function resetComposer() {
    st.image = null; st.pollOn = false; st.lockedOn = false;
    buildComposerExtras(true);
  }
  function afterPost(extra) {
    st.groupId = extra && extra.group_id ? Number(extra.group_id) : null;
    renderGroupHeader();
  }
  function refreshGroupSelect() {
    const sel = $("#composerGroup");
    if (!sel) return;
    const cur = sel.value || (st.groupId ? String(st.groupId) : "");
    const mine = st.groups.filter((g) => g.is_member);
    sel.innerHTML = '<option value="">' + esc(t("composer_group_none")) + "</option>" +
      mine.map((g) => '<option value="' + g.id + '">' +
        esc(g.emoji) + " " + esc(g.name) + "</option>").join("");
    sel.value = mine.some((g) => String(g.id) === cur) ? cur : "";
  }
  function buildComposerExtras(force) {
    const box = $("#composerExtras");
    if (!box) return;
    if (box.dataset.built && !force) { refreshGroupSelect(); return; }
    const oldOpts = Array.from(box.querySelectorAll(".poll-input"))
      .map((i) => i.value);
    const oldPrice = ($("#composerLockPrice") || {}).value || "";
    box.dataset.built = "1";
    box.innerHTML =
      '<div class="composer-tools">' +
      '<button type="button" class="btn btn-ghost btn-sm" id="composerPhotoBtn">' +
        esc(t("photo_add")) + "</button>" +
      '<input type="file" id="composerPhotoInput" accept="image/*" class="hidden">' +
      '<button type="button" class="btn btn-ghost btn-sm' +
        (st.pollOn ? " tool-on" : "") + '" id="composerPollBtn">' +
        esc(t("poll_add")) + "</button>" +
      '<button type="button" class="btn btn-ghost btn-sm' +
        (st.lockedOn ? " tool-on" : "") + '" id="composerLockBtn">' +
        esc(t("locked_toggle")) + "</button></div>" +
      (st.image
        ? '<div class="composer-photo-preview"><img src="' + esc(st.image) +
          '" alt=""><button type="button" class="btn btn-ghost btn-sm" ' +
          'id="composerPhotoRemove">' + esc(t("photo_remove")) + "</button></div>"
        : "") +
      (st.pollOn
        ? '<div class="composer-poll" id="composerPoll">' +
          [0, 1, 2, 3].map((i) =>
            '<input class="poll-input' + (i > 1 && !oldOpts[i] ? " hidden" : "") +
            '" maxlength="80" placeholder="' +
            esc(t("poll_option_ph").replace("{n}", i + 1)) + '" value="' +
            esc(oldOpts[i] || "") + '">').join("") +
          '<span class="composer-poll-actions">' +
          '<button type="button" class="btn btn-ghost btn-sm" id="pollAddOption">' +
            esc(t("poll_add_option")) + "</button>" +
          '<button type="button" class="btn btn-ghost btn-sm" id="pollRemove">' +
            esc(t("poll_remove")) + "</button></span></div>"
        : "") +
      (st.lockedOn
        ? '<div class="composer-locked">' +
          '<input id="composerLockPrice" type="number" min="0.01" step="0.01" ' +
          'inputmode="decimal" placeholder="' + esc(t("locked_price_ph")) +
          '" value="' + esc(oldPrice) + '">' +
          '<p class="hint">' + esc(t("locked_hint")) + "</p></div>"
        : "") +
      '<label class="composer-attach">' + esc(t("composer_group")) +
      '<select id="composerGroup"></select></label>';
    refreshGroupSelect();
    const photoInput = $("#composerPhotoInput");
    $("#composerPhotoBtn").addEventListener("click", () => photoInput.click());
    photoInput.addEventListener("change", async () => {
      const img = await pickPhoto(photoInput.files && photoInput.files[0]);
      photoInput.value = "";
      if (img) { st.image = img; buildComposerExtras(true); }
    });
    const remove = $("#composerPhotoRemove");
    if (remove) remove.addEventListener("click", () => {
      st.image = null; buildComposerExtras(true);
    });
    $("#composerPollBtn").addEventListener("click", () => {
      st.pollOn = !st.pollOn; buildComposerExtras(true);
    });
    $("#composerLockBtn").addEventListener("click", () => {
      st.lockedOn = !st.lockedOn; buildComposerExtras(true);
    });
    const addOpt = $("#pollAddOption");
    if (addOpt) addOpt.addEventListener("click", () => {
      const hidden = box.querySelector(".poll-input.hidden");
      if (hidden) hidden.classList.remove("hidden");
      if (!box.querySelector(".poll-input.hidden")) addOpt.classList.add("hidden");
    });
    const rmPoll = $("#pollRemove");
    if (rmPoll) rmPoll.addEventListener("click", () => {
      st.pollOn = false; buildComposerExtras(true);
    });
  }
  function renderComposerExtras() {
    buildComposerExtras(false);
    if (!st.groupsLoaded) loadGroups();
  }

  /* ---------- groups ---------- */
  async function loadGroups() {
    try {
      const { ok, data } = await api("/api/groups");
      if (ok && Array.isArray(data.groups)) {
        st.groups = data.groups; st.groupsLoaded = true;
      }
    } catch (e) { /* keep last known */ }
    refreshGroupSelect();
    renderGroupsPanel();
    renderGroupHeader();
  }
  function groupCardHTML(g) {
    return '<div class="group-card">' +
      '<span class="group-emoji" style="background:' + esc(g.color) + '22;' +
        'border-color:' + esc(g.color) + '">' + esc(g.emoji) + "</span>" +
      '<div class="group-card-body"><b>' + esc(g.name) + "</b>" +
      (g.description ? "<p>" + esc(g.description) + "</p>" : "") +
      '<p class="hint">👥 ' + esc(g.members) + " " + esc(t("group_members")) +
      " · 💬 " + esc(g.posts) + " " + esc(t("group_posts_word")) +
      (g.creator_name ? " · " + esc(t("group_by")) + " " + esc(g.creator_name) : "") +
      "</p></div>" +
      '<span class="group-card-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-group-open="' +
        g.id + '">' + esc(t("group_open")) + "</button>" +
      (g.is_member
        ? '<button type="button" class="btn btn-sm group-joined" data-group-leave="' +
          g.id + '">' + esc(t("group_joined")) + " · " + esc(t("group_leave")) + "</button>"
        : '<button type="button" class="btn btn-accent btn-sm" data-group-join="' +
          g.id + '">' + esc(t("group_join")) + "</button>") +
      "</span></div>";
  }
  function renderGroupsPanel() {
    const panel = $("#groupsPanel");
    if (!panel || panel.classList.contains("hidden")) return;
    panel.innerHTML =
      "<h3>" + esc(t("groups_title")) + "</h3>" +
      (signedIn()
        ? '<form id="groupCreateForm" class="group-create">' +
          '<input id="groupName" maxlength="40" placeholder="' +
            esc(t("group_name_ph")) + '" required>' +
          '<input id="groupDesc" maxlength="200" placeholder="' +
            esc(t("group_desc_ph")) + '">' +
          '<div class="group-pick" role="group" aria-label="Emoji">' +
            EMOJIS.map((e) => '<button type="button" class="pick-btn' +
              (st.emoji === e ? " on" : "") + '" data-group-emoji="' + e +
              '">' + e + "</button>").join("") + "</div>" +
          '<div class="group-pick" role="group" aria-label="Color">' +
            COLORS.map((c) => '<button type="button" class="pick-btn pick-color' +
              (st.color === c ? " on" : "") + '" data-group-color="' + c +
              '" style="background:' + c + '" aria-label="' + c + '"></button>').join("") +
          "</div>" +
          '<button class="btn btn-accent" type="submit">' +
            esc(t("group_create_btn")) + "</button></form>"
        : '<p class="empty">' + esc(t("group_signin")) + "</p>") +
      '<div class="groups-list">' +
      (st.groups.length ? st.groups.map(groupCardHTML).join("")
        : '<p class="empty">' + esc(t("group_none")) + "</p>") + "</div>";
    panel.querySelectorAll("[data-group-emoji]").forEach((b) =>
      b.addEventListener("click", () => { st.emoji = b.dataset.groupEmoji; renderGroupsPanel(); }));
    panel.querySelectorAll("[data-group-color]").forEach((b) =>
      b.addEventListener("click", () => { st.color = b.dataset.groupColor; renderGroupsPanel(); }));
    panel.querySelectorAll("[data-group-open]").forEach((b) =>
      b.addEventListener("click", () => openGroup(Number(b.dataset.groupOpen))));
    panel.querySelectorAll("[data-group-join]").forEach((b) =>
      b.addEventListener("click", () => joinLeave(Number(b.dataset.groupJoin), "join", b)));
    panel.querySelectorAll("[data-group-leave]").forEach((b) =>
      b.addEventListener("click", () => joinLeave(Number(b.dataset.groupLeave), "leave", b)));
    const form = $("#groupCreateForm");
    if (form) form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = $("#groupName").value.trim();
      if (name.length < 3 || name.length > 40) { toast(t("group_name_bad")); return; }
      const btn = form.querySelector("[type=submit]");
      btn.disabled = true;
      const { ok, data } = await postJSON("/api/groups", {
        name, description: $("#groupDesc").value.trim(),
        emoji: st.emoji, color: st.color
      });
      btn.disabled = false;
      if (ok && data.group) {
        st.groups.unshift(data.group);
        toast(t("group_created"));
        renderGroupsPanel(); refreshGroupSelect();
      } else toast(data.error || "Could not create group.");
    });
  }
  async function joinLeave(groupId, action, btn) {
    if (!signedIn()) { toast(t("group_signin")); return; }
    if (btn) btn.disabled = true;
    const { ok, data } = await postJSON("/api/groups",
      { action, group_id: groupId });
    if (ok && data.group) {
      const at = st.groups.findIndex((g) => g.id === groupId);
      if (at >= 0) st.groups[at] = data.group; else st.groups.unshift(data.group);
      renderGroupsPanel(); refreshGroupSelect(); renderGroupHeader();
    } else {
      toast(data.error || "Could not update group.");
      if (btn) btn.disabled = false;
    }
  }
  function currentGroup() {
    return st.groups.find((g) => g.id === st.groupId) || null;
  }
  function renderGroupHeader() {
    const head = $("#groupHeader");
    if (!head) return;
    const g = st.groupId ? currentGroup() : null;
    if (!g) { head.classList.add("hidden"); head.innerHTML = ""; return; }
    head.classList.remove("hidden");
    head.innerHTML =
      '<span class="group-emoji" style="background:' + esc(g.color) + '22;' +
        'border-color:' + esc(g.color) + '">' + esc(g.emoji) + "</span>" +
      '<div class="group-card-body"><b>' + esc(g.name) + "</b>" +
      (g.description ? "<p>" + esc(g.description) + "</p>" : "") +
      '<p class="hint">👥 ' + esc(g.members) + " " + esc(t("group_members")) +
      " · 💬 " + esc(g.posts) + " " + esc(t("group_posts_word")) + "</p></div>" +
      '<span class="group-card-actions">' +
      (g.is_member
        ? '<button type="button" class="btn btn-sm group-joined" id="groupHeaderLeave">' +
          esc(t("group_joined")) + " · " + esc(t("group_leave")) + "</button>"
        : '<button type="button" class="btn btn-accent btn-sm" id="groupHeaderJoin">' +
          esc(t("group_join")) + "</button>") +
      '<button type="button" class="btn btn-ghost btn-sm" id="groupHeaderClear">' +
        esc(t("group_all_posts")) + "</button></span>";
    const join = $("#groupHeaderJoin"), leave = $("#groupHeaderLeave");
    if (join) join.addEventListener("click", () => joinLeave(g.id, "join", join));
    if (leave) leave.addEventListener("click", () => joinLeave(g.id, "leave", leave));
    $("#groupHeaderClear").addEventListener("click", () => {
      st.groupId = null; renderGroupHeader(); refreshGroupSelect(); reloadFeed();
    });
  }
  function openGroup(groupId) {
    st.groupId = groupId;
    renderGroupHeader(); refreshGroupSelect();
    const p2 = getPhase2 && getPhase2();
    if (p2 && p2.setTab) p2.setTab("all"); else reloadFeed();
    const feed = $("#feed");
    if (feed) feed.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function handleTab(tab) {
    const panel = $("#groupsPanel"), feed = $("#feed");
    if (!panel || !feed) return false;
    if (tab === "groups") {
      panel.classList.remove("hidden");
      feed.classList.add("hidden");
      const head = $("#groupHeader");
      if (head) head.classList.add("hidden");
      renderGroupsPanel();
      if (!st.groupsLoaded) loadGroups();
      return true;
    }
    panel.classList.add("hidden");
    feed.classList.remove("hidden");
    renderGroupHeader();
    return false;
  }

  /* ---------- stories ---------- */
  function storiesByAuthor() {
    const order = [], byUser = {};
    st.stories.forEach((s) => {
      if (!byUser[s.user_id]) { byUser[s.user_id] = []; order.push(s.user_id); }
      byUser[s.user_id].push(s);
    });
    /* Own stories first, each author oldest → newest in the viewer. */
    const meId = signedIn() ? Number(getCurrentUser().id) : null;
    order.sort((a, b) => (a === meId ? -1 : b === meId ? 1 : 0));
    return order.map((uid) => ({
      user_id: uid,
      stories: byUser[uid].slice().sort((a, b) =>
        new Date(a.created_at) - new Date(b.created_at))
    }));
  }
  function renderStoriesRow() {
    const row = $("#storiesRow");
    if (!row) return;
    const me = signedIn() ? getCurrentUser() : null;
    const authors = storiesByAuthor();
    const ownHas = me && authors.some((a) => a.user_id === Number(me.id));
    row.innerHTML =
      '<button type="button" class="story-tile" id="storyAddTile">' +
        '<span class="story-ring story-ring-add">' +
          (me ? ava(me.name, me.picture, "story-ava")
              : '<span class="story-ava ava-initial">+</span>') +
          '<span class="story-plus">+</span></span>' +
        "<small>" + esc(ownHas ? t("stories_yours") : t("stories_add")) +
        "</small></button>" +
      authors.filter((a) => !me || a.user_id !== Number(me.id)).map((a) => {
        const first = a.stories[0];
        const unviewed = a.stories.some((s) => !s.viewed_by_me);
        return '<button type="button" class="story-tile" data-story-author="' +
          a.user_id + '"><span class="story-ring' +
          (unviewed ? "" : " seen") + '">' +
          ava(first.author_name, first.author_picture, "story-ava") +
          "</span><small>" + esc(String(first.author_name || "").split(" ")[0]) +
          "</small></button>";
      }).join("");
    $("#storyAddTile").addEventListener("click", () => {
      if (!signedIn()) { toast(t("story_signin")); return; }
      if (ownHas) openViewer(Number(me.id));
      else openStoryComposer();
    });
    row.querySelectorAll("[data-story-author]").forEach((b) =>
      b.addEventListener("click", () => openViewer(Number(b.dataset.storyAuthor))));
  }
  async function loadStories() {
    try {
      const { ok, data } = await api("/api/stories");
      if (ok && Array.isArray(data.stories)) st.stories = data.stories;
    } catch (e) { /* keep last known */ }
    renderStoriesRow();
  }
  function ensureStoryModals() {
    if ($("#storyModal")) return;
    const wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="modal hidden" id="storyModal" role="dialog" aria-modal="true">' +
        '<div class="modal-card small-card"><button class="modal-x" type="button" ' +
        'id="storyComposerClose" aria-label="Close">✕</button>' +
        "<h3>✨ " + esc(t("stories_add")) + "</h3>" +
        '<textarea id="storyText" maxlength="120" rows="3" placeholder="' +
          esc(t("story_ph")) + '"></textarea>' +
        '<div id="storyPhotoPreview"></div>' +
        '<div class="composer-tools">' +
          '<button type="button" class="btn btn-ghost btn-sm" id="storyPhotoBtn">' +
            esc(t("story_photo")) + "</button>" +
          '<input type="file" id="storyPhotoInput" accept="image/*" class="hidden">' +
        "</div>" +
        '<button type="button" class="btn btn-accent btn-block" id="storyPostBtn">' +
          esc(t("story_post_btn")) + "</button></div></div>" +
      '<div class="story-viewer hidden" id="storyViewer" role="dialog" aria-modal="true">' +
        '<div class="story-progress" id="storyProgress"></div>' +
        '<div class="story-viewer-head" id="storyViewerHead"></div>' +
        '<div class="story-viewer-body" id="storyViewerBody"></div>' +
        '<button type="button" class="story-nav story-prev" id="storyPrev" aria-label="Previous">‹</button>' +
        '<button type="button" class="story-nav story-next" id="storyNext" aria-label="Next">›</button>' +
        '<button type="button" class="story-viewer-x" id="storyViewerClose" aria-label="Close">✕</button>' +
      "</div>";
    document.body.appendChild(wrap);
    $("#storyComposerClose").addEventListener("click", closeStoryComposer);
    const input = $("#storyPhotoInput");
    $("#storyPhotoBtn").addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const img = await pickPhoto(input.files && input.files[0]);
      input.value = "";
      if (img) { st.storyImage = img; renderStoryPhotoPreview(); }
    });
    $("#storyPostBtn").addEventListener("click", postStory);
    $("#storyViewerClose").addEventListener("click", closeViewer);
    $("#storyPrev").addEventListener("click", () => stepViewer(-1));
    $("#storyNext").addEventListener("click", () => stepViewer(1));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { closeViewer(); closeStoryComposer(); }
    });
  }
  function renderStoryPhotoPreview() {
    const box = $("#storyPhotoPreview");
    if (!box) return;
    box.innerHTML = st.storyImage
      ? '<div class="composer-photo-preview"><img src="' + esc(st.storyImage) +
        '" alt=""><button type="button" class="btn btn-ghost btn-sm" ' +
        'id="storyPhotoRemove">' + esc(t("photo_remove")) + "</button></div>"
      : "";
    const rm = $("#storyPhotoRemove");
    if (rm) rm.addEventListener("click", () => {
      st.storyImage = null; renderStoryPhotoPreview();
    });
  }
  function openStoryComposer() {
    ensureStoryModals();
    $("#storyModal").classList.remove("hidden");
  }
  function closeStoryComposer() {
    const m = $("#storyModal");
    if (m) m.classList.add("hidden");
  }
  async function postStory() {
    const text = $("#storyText").value.trim();
    if (!text && !st.storyImage) { toast(t("story_need")); return; }
    const btn = $("#storyPostBtn");
    btn.disabled = true;
    const { ok, data } = await postJSON("/api/stories",
      { text, image: st.storyImage });
    btn.disabled = false;
    if (ok) {
      $("#storyText").value = ""; st.storyImage = null;
      renderStoryPhotoPreview(); closeStoryComposer();
      toast(t("story_posted"));
      loadStories();
    } else toast(data.error || "Could not post story.");
  }
  function openViewer(authorId) {
    ensureStoryModals();
    const authors = storiesByAuthor();
    const flat = [];
    authors.forEach((a) => a.stories.forEach((s) => flat.push(s)));
    const start = flat.findIndex((s) => s.user_id === authorId);
    if (start < 0) return;
    st.viewer = { flat, idx: start };
    $("#storyViewer").classList.remove("hidden");
    paintViewer();
  }
  function closeViewer() {
    if (st.viewerTimer) { clearTimeout(st.viewerTimer); st.viewerTimer = null; }
    st.viewer = null;
    const v = $("#storyViewer");
    if (v) v.classList.add("hidden");
    renderStoriesRow();
  }
  function stepViewer(dir) {
    if (!st.viewer) return;
    const next = st.viewer.idx + dir;
    if (next < 0) { paintViewer(); return; }
    if (next >= st.viewer.flat.length) { closeViewer(); return; }
    st.viewer.idx = next;
    paintViewer();
  }
  function paintViewer() {
    if (!st.viewer) return;
    if (st.viewerTimer) clearTimeout(st.viewerTimer);
    const s = st.viewer.flat[st.viewer.idx];
    const mine = signedIn() && Number(s.user_id) === Number(getCurrentUser().id);
    const authorStories = st.viewer.flat.filter((x) => x.user_id === s.user_id);
    const pos = authorStories.findIndex((x) => x.id === s.id);
    $("#storyProgress").innerHTML = authorStories.map((x, i) =>
      '<span class="story-seg"><i class="' +
      (i < pos ? "done" : i === pos ? "run" : "") + '"></i></span>').join("");
    $("#storyViewerHead").innerHTML =
      '<div class="story-head-row">' +
      ava(s.author_name, s.author_picture, "story-head-ava") +
      '<div class="story-head-who"><span class="story-head-name"><b>' +
      esc(s.author_name) + "</b>" + verifiedCheck(s.author_verified) + "</span>" +
      '<span class="story-head-meta">' + ago(s.created_at) +
      (mine ? " · 👁 " + esc(s.views) + " " + esc(t("story_views")) : "") +
      "</span></div></div>" +
      '<div class="story-head-actions">' +
      ((mine || isAdminUser()
        ? '<button type="button" class="story-pill" id="storyDeleteBtn">🗑 ' +
          esc(t("story_delete")) + "</button>" : "") +
        '<button type="button" class="story-pill" id="storyAddMoreBtn">+ ' +
          esc(t("stories_add")) + "</button>") + "</div>";
    $("#storyViewerBody").innerHTML =
      (s.image ? '<img class="story-img" src="' + esc(s.image) + '" alt="">' : "") +
      (s.text ? '<p class="story-text' + (s.image ? " on-photo" : "") + '">' +
        esc(s.text) + "</p>" : "");
    const del = $("#storyDeleteBtn");
    if (del) del.addEventListener("click", async () => {
      del.disabled = true;
      const { ok, data } = await api("/api/stories?id=" + s.id, { method: "DELETE" });
      if (ok) {
        st.stories = st.stories.filter((x) => x.id !== s.id);
        st.viewer.flat = st.viewer.flat.filter((x) => x.id !== s.id);
        toast(t("story_deleted"));
        if (!st.viewer.flat.length) closeViewer();
        else {
          st.viewer.idx = Math.min(st.viewer.idx, st.viewer.flat.length - 1);
          paintViewer();
        }
        renderStoriesRow();
      } else { toast(data.error || "Could not delete."); del.disabled = false; }
    });
    const addMore = $("#storyAddMoreBtn");
    if (addMore) addMore.addEventListener("click", () => {
      if (!signedIn()) { toast(t("story_signin")); return; }
      closeViewer(); openStoryComposer();
    });
    if (signedIn() && !mine && !s.viewed_by_me) {
      s.viewed_by_me = true;
      postJSON("/api/stories", { action: "view", story_id: s.id })
        .then(({ ok, data }) => { if (ok) s.views = data.views; })
        .catch(() => {});
    }
    st.viewerTimer = setTimeout(() => stepViewer(1), 5000);
  }

  /* ---------- lifecycle ---------- */
  function init() {
    if (PAGE !== "community") return;
    const g = Number(new URLSearchParams(window.location.search).get("group"));
    if (Number.isInteger(g) && g > 0) st.groupId = g;
    ensureStoryModals();
    buildComposerExtras(false);
    loadStories();
    loadGroups();
  }
  function onAuth() {
    if (PAGE !== "community") return;
    buildComposerExtras(false);
    loadStories();
    loadGroups();
  }
  function onLang() {
    if (PAGE !== "community") return;
    buildComposerExtras(true);
    renderStoriesRow();
    renderGroupsPanel();
    renderGroupHeader();
    const modal = $("#storyModal");
    if (modal) { modal.remove(); const v = $("#storyViewer"); if (v) v.remove(); ensureStoryModals(); }
  }
  return { init, onAuth, onLang, groupBadgeHTML, postBodyHTML,
    postExtrasHTML, bindFeed, feedQuery, emptyFeedText, handleTab,
    composerPayload, validateComposer, resetComposer, afterPost,
    renderComposerExtras, loadGroups, loadStories, openGroup };
};
