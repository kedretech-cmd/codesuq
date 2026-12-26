/* CodeMen — marketplace frontend.
   Data: GET /api/listings (Neon DB via Vercel functions).
   Fallbacks so the page never breaks:
   - API unreachable (e.g. local static preview) -> seed.json
   - DB not connected yet (POST 503) -> seller listing saved to localStorage
     with a "publishing opens soon" notice. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const grid = $("#grid");

  let listings = [];        // from API / seed
  let localListings = [];   // seller's own, saved on this device
  try { localListings = JSON.parse(localStorage.getItem("codemen_my") || "[]"); } catch (e) { localListings = []; }
  let activeCat = "all", activeSort = "popular", query = "";
  let current = null, currentTab = "html", buyListing = null;

  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const price = (l) => "$" + (Number.isInteger(Number(l.price_usd)) ? Number(l.price_usd) : Number(l.price_usd).toFixed(2));
  const ETB_RATE = 100; /* $1 = 100 ብር, same as Applywork */
  const birr = (l) => Math.round(Number(l.price_usd) * ETB_RATE).toLocaleString("en-US") + " ብር";

  function buildDoc(l) {
    return "<!doctype html><html><head><meta charset='utf-8'>" +
      "<meta name='viewport' content='width=device-width,initial-scale=1'><style>" +
      (l.css || "") + "</style></head><body>" + (l.html || "") +
      "<script>" + (l.js || "") + "<\/script></body></html>";
  }
  const all = () => localListings.concat(listings);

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
    if (source === "seed") {
      const note = $("#dbNote");
      note.textContent = "Showing starter listings — full marketplace publishing opens soon.";
      note.classList.remove("hidden");
    }
    if (listings.length) $("#heroFrame").srcdoc = buildDoc(listings[0]);
    render();
  }

  /* ---------- marketplace ---------- */
  function cardHTML(l) {
    const isLocal = String(l.id).startsWith("local-");
    const rating = l.rating != null ? '<span><span class="star">★</span> <b>' + esc(l.rating) + "</b></span>" : "";
    const sales = l.sales ? "<span><b>" + esc(l.sales) + "</b> sales</span>" : "";
    const tags = (l.tags || []).slice(0, 3).map((t) => "<span>" + esc(t) + "</span>").join("");
    return '<article class="card" data-id="' + esc(l.id) + '" tabindex="0" role="button" aria-label="Open ' + esc(l.title) + '">' +
      '<div class="thumb"><iframe title="Live preview of ' + esc(l.title) + '" sandbox="allow-scripts" loading="lazy"></iframe>' +
      '<span class="badge' + (isLocal ? " new" : "") + '">' + (isLocal ? "✨ YOURS" : esc(l.category)) + "</span>" +
      '<span class="demo-tag">▶ live demo</span></div>' +
      '<div class="card-body"><h3>' + esc(l.title) + "</h3><p>" + esc(l.description) + "</p>" +
      (tags ? '<div class="tags">' + tags + "</div>" : "") +
      '<div class="card-meta">' + rating + sales + "<span>by <b>" + esc(l.seller_name) + "</b></span></div>" +
      '<div class="card-foot"><span class="price">' + price(l) + " <small>· " + birr(l) + "</small></span>" +
      '<button class="btn btn-ghost btn-sm" data-act="demo" type="button">▶ Demo</button>' +
      '<button class="btn btn-accent btn-sm" data-act="buy" type="button">Buy →</button></div>' +
      "</div></article>";
  }

  function render() {
    let list = all().filter((l) =>
      (activeCat === "all" || l.category === activeCat) &&
      (!query || (l.title + " " + l.description + " " + l.category + " " + l.seller_name)
        .toLowerCase().includes(query)));
    if (activeSort === "price-low") list.sort((a, b) => a.price_usd - b.price_usd);
    else if (activeSort === "price-high") list.sort((a, b) => b.price_usd - a.price_usd);
    else if (activeSort === "newest") list.sort((a, b) =>
      String(b.created_at || b.id).localeCompare(String(a.created_at || a.id)));
    else list.sort((a, b) => (b.sales || 0) - (a.sales || 0));

    grid.innerHTML = list.map(cardHTML).join("");
    $("#emptyMsg").classList.toggle("hidden", list.length > 0);
    $("#statListings").textContent = all().length;

    grid.querySelectorAll(".card").forEach((card) => {
      const l = all().find((x) => String(x.id) === card.dataset.id);
      const f = card.querySelector("iframe");
      if (l && f) f.srcdoc = buildDoc(l);
      const open = (e) => {
        const act = e.target.closest("[data-act]");
        if (act && act.dataset.act === "buy") { e.stopPropagation(); openBuy(l); }
        else openDetail(l);
      };
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e) => { if (e.key === "Enter") openDetail(l); });
    });
  }

  $("#searchInput").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); render(); });
  $("#sortSelect").addEventListener("change", (e) => { activeSort = e.target.value; render(); });
  $("#catRow").addEventListener("click", (e) => {
    const b = e.target.closest(".cat"); if (!b) return;
    document.querySelectorAll(".cat").forEach((c) => c.classList.remove("active"));
    b.classList.add("active"); activeCat = b.dataset.cat; render();
  });

  /* ---------- detail modal ---------- */
  function openDetail(l) {
    current = l; currentTab = "html";
    $("#dCat").textContent = l.category;
    $("#dTitle").textContent = l.title;
    $("#dDesc").textContent = l.description || "";
    $("#dMeta").textContent =
      (l.rating != null ? "★ " + l.rating + "  •  " : "") +
      (l.sales ? l.sales + " sales  •  " : "") +
      "Seller: " + l.seller_name + (l.seller_contact ? "  •  " + l.seller_contact : "");
    $("#dPrice").innerHTML = price(l) + " <small>· " + birr(l) + " one-time • Telebirr / CBE / USDT</small>";
    $("#dBuy").textContent = "Buy now →";
    $("#dUrl").textContent = "codemen.cv — " + l.title;
    $("#detailFrame").srcdoc = buildDoc(l);
    document.querySelectorAll(".tab[data-tab]").forEach((t) =>
      t.classList.toggle("active", t.dataset.tab === "html"));
    showTab();
    show("#detailModal");
  }
  function showTab() {
    if (!current) return;
    $("#codeView").textContent = current[currentTab] ||
      "// This listing does not use " + currentTab.toUpperCase() + ".";
  }
  document.querySelectorAll(".tab[data-tab]").forEach((t) => t.addEventListener("click", () => {
    currentTab = t.dataset.tab;
    document.querySelectorAll(".tab[data-tab]").forEach((x) => x.classList.toggle("active", x === t));
    showTab();
  }));
  $("#copyTab").addEventListener("click", () => {
    if (!current) return;
    copyText(current[currentTab] || "", "Copied " + currentTab.toUpperCase() + " code ✓");
  });
  $("#detailClose").addEventListener("click", () => hide("#detailModal", "#detailFrame"));
  $("#dBuy").addEventListener("click", () => { if (current) { hide("#detailModal", "#detailFrame"); openBuy(current); } });
  $("#dDl").addEventListener("click", () => {
    if (!current) return;
    download(current.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() + "-demo.html", buildDoc(current));
    toast("Demo .html downloaded ✓ — full source after payment");
  });

  /* ---------- buy / order ---------- */
  function openBuy(l) {
    buyListing = l;
    $("#buySummary").innerHTML = "<b>" + esc(l.title) + "</b> — <b>" + price(l) + " · " + birr(l) + "</b> one-time" +
      '<br><span class="sub">Seller: ' + esc(l.seller_name) + " • Full HTML + CSS + JS after payment</span>";
    $("#payAmount").innerHTML = "Pay <b>" + birr(l) + "</b> with Telebirr / CBE — or <b>" +
      (Number.isInteger(Number(l.price_usd)) ? Number(l.price_usd) : Number(l.price_usd).toFixed(2)) + " USDT</b>";
    $("#buySeller").textContent = l.seller_contact ? "Seller contact: " + l.seller_contact : "";
    $("#buyStripe").classList.toggle("hidden", !l.stripe_link);
    $("#orderForm").classList.remove("hidden");
    $("#buyDone").classList.add("hidden");
    if (l.stripe_link) $("#buyGo").href = l.stripe_link;
    setMsg("#orderMsg", "", "");
    show("#buyModal");
  }
  $("#buyClose").addEventListener("click", () => hide("#buyModal"));

  /* tap a payment account -> copy only the number / address (like Applywork) */
  document.querySelectorAll(".pay-row").forEach((row) => {
    row.addEventListener("click", async () => {
      const value = row.dataset.copy;
      try { await navigator.clipboard.writeText(value); toast("Copied ✓ " + value); }
      catch (e) { toast(value); }
    });
  });

  $("#orderForm").addEventListener("submit", async (e) => {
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
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            listing_id: Number(buyListing.id),
            buyer_name: $("#oName").value.trim(),
            buyer_phone: $("#oPhone").value.trim(),
            message: "[" + $("#oMethod").value + "] " + $("#oMsg").value.trim()
          })
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok) sent = true;
        else if (r.status === 400) note = data.error || "Please check your name and phone.";
      } catch (err) { /* offline / static preview */ }
    }
    btn.disabled = false; btn.textContent = "Send order →";
    if (note) { setMsg("#orderMsg", note, "err"); return; }
    $("#orderForm").classList.add("hidden");
    $("#buyDone").classList.remove("hidden");
    $("#buyDoneText").textContent = sent
      ? "Order saved. Now pay with " + $("#oMethod").value + " using the account above, then send your screenshot / transaction ID on Telegram or WhatsApp — you get the full code right away:"
      : "Almost there — pay with " + $("#oMethod").value + " using the account above, then send your screenshot / transaction ID on Telegram or WhatsApp:";
    toast(sent ? "✅ Order sent!" : "One tap left — message us to finish");
  });

  /* ---------- sell ---------- */
  function sellPreview() {
    $("#sellFrame").srcdoc = buildDoc({
      html: $("#sHtml").value, css: $("#sCss").value, js: $("#sJs").value
    });
  }
  ["sHtml", "sCss", "sJs"].forEach((id) => $("#" + id).addEventListener("input", sellPreview));

  $("#sellForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      title: $("#sTitle").value.trim(),
      category: $("#sCat").value,
      price_usd: Number($("#sPrice").value),
      seller_name: $("#sSeller").value.trim(),
      seller_contact: $("#sContact").value.trim(),
      description: $("#sDesc").value.trim(),
      stripe_link: $("#sStripe").value.trim() || null,
      html: $("#sHtml").value, css: $("#sCss").value, js: $("#sJs").value
    };
    if (!payload.title || !payload.price_usd || !payload.html.trim()) {
      setMsg("#sellMsg", "Please add a title, your price and at least some HTML code.", "err");
      return;
    }
    const btn = $("#publishBtn");
    btn.disabled = true; btn.textContent = "Publishing…";
    setMsg("#sellMsg", "", "");

    let published = null, error = "";
    try {
      const r = await fetch("/api/listings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.listing) published = data.listing;
      else if (r.status === 400) error = data.error || "Please check the form and try again.";
    } catch (err) { /* API unreachable -> local fallback */ }

    btn.disabled = false; btn.textContent = "Publish my listing →";
    if (error) { setMsg("#sellMsg", error, "err"); return; }

    if (published) {
      listings.unshift(published);
      setMsg("#sellMsg", "🎉 Published! Your listing is live in the marketplace for everyone.", "ok");
      toast("🎉 Live — " + price(published) + " • " + published.title);
    } else {
      const local = Object.assign({}, payload, {
        id: "local-" + Date.now(), rating: null, sales: 0,
        tags: ["Your listing"], created_at: new Date().toISOString()
      });
      localListings.unshift(local);
      try { localStorage.setItem("codemen_my", JSON.stringify(localListings)); } catch (err) {}
      setMsg("#sellMsg", "Saved on this device ✓ — public publishing opens very soon, and your listing is already showing in the marketplace above.", "ok");
      toast("✨ Listing saved — publishing opens soon");
    }
    e.target.reset(); $("#sellFrame").srcdoc = "";
    activeCat = "all"; query = ""; $("#searchInput").value = "";
    document.querySelectorAll(".cat").forEach((c) => c.classList.toggle("active", c.dataset.cat === "all"));
    render();
    document.querySelector("#market").scrollIntoView({ behavior: "smooth" });
  });

  /* ---------- playground ---------- */
  const playDoc = () => buildDoc({ html: $("#edHtml").value, css: $("#edCss").value, js: $("#edJs").value });
  const runPlay = () => { $("#playFrame").srcdoc = playDoc(); };
  $("#runBtn").addEventListener("click", runPlay);
  $("#runBtn2").addEventListener("click", runPlay);
  $("#dlBtn").addEventListener("click", () => { download("codemen-demo.html", playDoc()); toast("Downloaded codemen-demo.html ✓"); });
  $("#copyBtn").addEventListener("click", () => copyText(playDoc(), "Full code copied ✓"));

  /* ---------- helpers ---------- */
  function show(sel) { $(sel).classList.remove("hidden"); document.body.style.overflow = "hidden"; }
  function hide(sel, frameSel) {
    $(sel).classList.add("hidden"); document.body.style.overflow = "";
    if (frameSel) $(frameSel).srcdoc = "";
  }
  ["#detailModal", "#buyModal"].forEach((sel) => {
    $(sel).addEventListener("click", (e) => {
      if (e.target === $(sel)) hide(sel, sel === "#detailModal" ? "#detailFrame" : null);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { hide("#detailModal", "#detailFrame"); hide("#buyModal"); }
  });
  function setMsg(sel, text, kind) {
    const el = $(sel); el.textContent = text;
    el.className = "form-msg" + (kind ? " " + kind : "");
  }
  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/html" }));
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
    const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("hidden"), 3400);
  }

  /* ---------- init ---------- */
  runPlay();
  load();
})();
