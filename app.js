/* CodeSuq — marketplace logic
   Stripe: paste a real Stripe Payment Link per listing in STRIPE_LINKS
   (Stripe Dashboard -> Payment Links -> Create -> copy link).
   Until a link is set, Buy opens the contact flow so no buyer is sent
   to a dead checkout. */
const STRIPE_LINKS = {
  // "landing-business": "https://buy.stripe.com/xxxx",
};

const SEED = [
{
  id:"landing-business", title:"Modern Business Landing Page", cat:"Landing Pages",
  price:19, seller:"Kedre Tech", rating:4.9, sales:132, isNew:false,
  desc:"Clean hero, services grid, testimonials and contact section. Perfect for any small business that wants to look premium.",
  tags:["Responsive","Hero","Services"],
  html:'<header><b>KEDRE<span>•</span>TECH</b><nav><a>Services</a><a>Work</a><a>Contact</a></nav><a class="cta">Get started</a></header><section class="hero"><h1>We turn your idea into a <span>digital solution.</span></h1><p>Websites, web apps, ERP, design &amp; video — built fast, built right.</p><button onclick="go()">Start your project →</button></section><section class="cards"><div>🌐<h3>Websites</h3><p>Fast, modern, mobile-first.</p></div><div>⚙️<h3>Web Apps</h3><p>Dashboards &amp; systems.</p></div><div>🎨<h3>Design</h3><p>Logos, posts &amp; branding.</p></div></section><p id="msg"></p>',
  css:'*{margin:0;box-sizing:border-box}body{font-family:Arial,sans-serif;color:#111}header{display:flex;justify-content:space-between;align-items:center;padding:16px 24px}header b{font-size:20px}header span{color:#00a651}nav a{margin:0 10px;color:#555}.cta{background:#111;color:#fff;padding:9px 16px;border-radius:9px;text-decoration:none;font-size:14px}.hero{text-align:center;padding:44px 20px;background:#f0fdf4}.hero h1{font-size:34px;line-height:1.15}.hero h1 span{color:#00a651}.hero p{color:#555;margin:12px 0 18px}.hero button{background:#00a651;color:#fff;border:0;padding:13px 26px;border-radius:11px;font-size:16px;cursor:pointer}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;padding:22px}.cards div{border:1px solid #e5e7eb;border-radius:14px;padding:18px;font-size:26px}.cards h3{font-size:17px;margin:8px 0 4px}.cards p{font-size:14px;color:#555}#msg{text-align:center;color:#00a651;font-weight:700;padding-bottom:16px}',
  js:'function go(){document.getElementById("msg").textContent="✅ Thanks! This button is wired up and ready — replace it with your own link.";}'
},
{
  id:"landing-coffee", title:"Coffee Shop Landing Page", cat:"Landing Pages",
  price:15, seller:"Kedre Tech", rating:4.8, sales:98, isNew:false,
  desc:"Warm, tasty landing page for a café or restaurant — menu highlights, opening hours and an order button.",
  tags:["Food","Menu","Warm theme"],
  html:'<div class="wrap"><p class="eyebrow">☕ EST. 2021 — ADDIS ABABA</p><h1>Good coffee,<br><span>great mornings.</span></h1><p class="sub">Freshly roasted Ethiopian beans, brewed slow and served warm. Dine in or take away.</p><div class="btns"><button class="b1" onclick="order()">Order a coffee — 120 ETB</button><button class="b2" onclick="menu()">See the menu</button></div><div class="menu"><div><b>Espresso</b><span>80 ETB</span></div><div><b>Macchiato</b><span>100 ETB</span></div><div><b>Cappuccino</b><span>120 ETB</span></div><div><b>Buna Ceremony</b><span>250 ETB</span></div></div><p id="msg"></p></div>',
  css:'body{font-family:Georgia,serif;background:#faf5ef;color:#2d1d12;margin:0}.wrap{max-width:640px;margin:0 auto;padding:36px 22px;text-align:center}.eyebrow{letter-spacing:3px;font-size:12px;color:#9a6b3f}h1{font-size:42px;line-height:1.1;margin:12px 0}h1 span{color:#b45309}.sub{color:#6b543f;font-size:17px}.btns{margin:20px 0}.b1{background:#7c2d12;color:#fff;border:0;padding:13px 22px;border-radius:30px;font-size:15px;cursor:pointer}.b2{background:#fff;border:1.5px solid #7c2d12;color:#7c2d12;padding:12px 20px;border-radius:30px;font-size:15px;cursor:pointer;margin-left:8px}.menu{text-align:left;margin-top:8px}.menu div{display:flex;justify-content:space-between;border-bottom:1px dashed #d6c3ae;padding:11px 2px}#msg{color:#15803d;font-weight:700;margin-top:16px}',
  js:'function order(){document.getElementById("msg").textContent="☕ Order noted! Your coffee will be ready in 10 minutes.";} function menu(){document.getElementById("msg").textContent="📋 Full menu: Espresso, Macchiato, Cappuccino, Buna Ceremony + fresh cakes daily.";}'
},
{
  id:"dashboard-admin", title:"Admin Dashboard UI Kit", cat:"Dashboards",
  price:29, seller:"Kedre Tech", rating:5.0, sales:74, isNew:false,
  desc:"Sidebar, stat cards, chart bars and a data table — a complete admin dashboard starter you can plug your data into.",
  tags:["Dashboard","Charts","Table"],
  html:'<div class="app"><aside><b>⬢ Admin</b><a class="on">📊 Dashboard</a><a>📦 Orders</a><a>👥 Customers</a><a>⚙️ Settings</a></aside><main><h1>Good morning, Kedre 👋</h1><p class="sub">Here is what is happening in your shop today.</p><div class="stats"><div><small>Revenue</small><b>$4,280</b><i>▲ 12%</i></div><div><small>Orders</small><b>186</b><i>▲ 8%</i></div><div><small>Customers</small><b>1,240</b><i>▲ 21%</i></div></div><div class="bars"><div style="height:40%"></div><div style="height:65%"></div><div style="height:50%"></div><div style="height:85%"></div><div style="height:70%"></div><div style="height:95%"></div><div style="height:60%"></div></div><table><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr><tr><td>#1042</td><td>Abebe T.</td><td>$120</td><td><span class="ok">Paid</span></td></tr><tr><td>#1043</td><td>Meron H.</td><td>$85</td><td><span class="ok">Paid</span></td></tr><tr><td>#1044</td><td>Dawit S.</td><td>$210</td><td><span class="warn">Pending</span></td></tr></table></main></div>',
  css:'*{margin:0;box-sizing:border-box}body{font-family:Arial,sans-serif;background:#f3f4f6;color:#111}.app{display:flex;min-height:100%}aside{width:170px;background:#111827;color:#fff;padding:20px 14px;display:flex;flex-direction:column;gap:8px}aside b{font-size:18px;margin-bottom:12px}aside a{padding:9px 10px;border-radius:8px;color:#d1d5db;font-size:14px}aside a.on{background:#00a651;color:#fff}main{flex:1;padding:22px}.sub{color:#6b7280;margin:4px 0 16px}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.stats div{background:#fff;border-radius:12px;padding:14px;box-shadow:0 1px 4px rgba(0,0,0,.06)}.stats small{color:#6b7280}.stats b{display:block;font-size:22px;margin:4px 0}.stats i{color:#00a651;font-style:normal;font-size:13px}.bars{display:flex;gap:8px;align-items:flex-end;height:90px;background:#fff;border-radius:12px;padding:14px;margin:14px 0}.bars div{flex:1;background:#00a651;border-radius:5px 5px 0 0}table{width:100%;background:#fff;border-radius:12px;border-collapse:collapse;overflow:hidden}th,td{padding:11px 12px;text-align:left;font-size:14px;border-bottom:1px solid #f3f4f6}th{color:#6b7280}.ok{background:#dcfce7;color:#166534;padding:3px 9px;border-radius:20px;font-size:12px}.warn{background:#fef9c3;color:#854d0e;padding:3px 9px;border-radius:20px;font-size:12px}',
  js:''
},
{
  id:"ecommerce-product", title:"E-commerce Product Page", cat:"E-commerce",
  price:24, seller:"Kedre Tech", rating:4.9, sales:87, isNew:false,
  desc:"Product gallery, color/size picker, quantity, working cart button and reviews — everything a small shop needs to sell online.",
  tags:["Shop","Cart","Gallery"],
  html:'<div class="p"><div class="gal"><div class="big">👟</div><div class="thumbs"><span class="on">👟</span><span>🥾</span><span>👞</span></div></div><div class="info"><p class="brand">KEDRE SPORTS</p><h1>Air Runner Pro</h1><p class="stars">★★★★★ 4.9 (214 reviews)</p><p class="price">$89 <s>$120</s> <em>-26%</em></p><p class="desc">Light, breathable running shoes with extra grip. Free delivery in Addis Ababa.</p><p><b>Size:</b></p><div class="sizes"><button class="on" onclick="pick(this)">42</button><button onclick="pick(this)">43</button><button onclick="pick(this)">44</button><button onclick="pick(this)">45</button></div><div class="buy"><button class="qty" onclick="chg(-1)">−</button><b id="q">1</b><button class="qty" onclick="chg(1)">+</button><button class="add" onclick="add()">🛒 Add to cart</button></div><p id="msg"></p></div></div>',
  css:'body{font-family:Arial,sans-serif;margin:0;color:#111}.p{display:grid;grid-template-columns:1fr 1fr;gap:22px;max-width:760px;margin:0 auto;padding:26px 18px}.big{font-size:120px;text-align:center;background:#f0fdf4;border-radius:18px;padding:34px 0}.thumbs{display:flex;gap:8px;margin-top:10px}.thumbs span{font-size:30px;background:#f9fafb;border:2px solid #e5e7eb;border-radius:12px;padding:8px 14px;cursor:pointer}.thumbs .on{border-color:#00a651}.brand{color:#00a651;letter-spacing:2px;font-size:12px;font-weight:700}.stars{color:#f59e0b;margin:6px 0}.price{font-size:26px;font-weight:800}.price s{color:#9ca3af;font-size:17px}.price em{color:#dc2626;font-size:14px}.desc{color:#555;margin:10px 0}.sizes button{border:1.5px solid #d1d5db;background:#fff;padding:9px 15px;border-radius:9px;margin:4px 4px 4px 0;cursor:pointer}.sizes .on{border-color:#00a651;background:#f0fdf4}.buy{display:flex;align-items:center;gap:8px;margin-top:16px}.qty{width:38px;height:42px;border:1.5px solid #d1d5db;background:#fff;border-radius:9px;font-size:18px;cursor:pointer}.add{flex:1;background:#00a651;color:#fff;border:0;padding:12px;border-radius:11px;font-size:16px;cursor:pointer}#msg{color:#15803d;font-weight:700;margin-top:12px}',
  js:'var n=1; function chg(d){n=Math.max(1,n+d);document.getElementById("q").textContent=n;} function pick(b){document.querySelectorAll(".sizes button").forEach(function(x){x.classList.remove("on")});b.classList.add("on");} function add(){document.getElementById("msg").textContent="✅ Added "+n+" × Air Runner Pro to your cart!";}'
},
{
  id:"portfolio-creative", title:"Creative Portfolio Website", cat:"Portfolios",
  price:12, seller:"Kedre Tech", rating:4.7, sales:61, isNew:false,
  desc:"Bold portfolio for designers, photographers and freelancers — big type, project grid and a contact call-to-action.",
  tags:["Portfolio","Grid","Bold"],
  html:'<header><b>SELAM<span>.</span></b><nav><a>Work</a><a>About</a><a>Contact</a></nav></header><section class="hero"><p class="hi">👋 Hi, I am Selam —</p><h1>Designer &amp; <span>developer</span><br>based in Addis.</h1><button onclick="hi()">Let\'s work together →</button></section><div class="grid"><div style="background:#fde68a">🎨<h3>Brand Design</h3><p>Logo &amp; identity</p></div><div style="background:#bbf7d0">💻<h3>Websites</h3><p>12 sites shipped</p></div><div style="background:#bfdbfe">📱<h3>Mobile UI</h3><p>Apps &amp; dashboards</p></div><div style="background:#fecaca">🎬<h3>Video</h3><p>Edits &amp; motion</p></div></div><p id="msg"></p>',
  css:'body{font-family:Arial,sans-serif;margin:0;color:#111}header{display:flex;justify-content:space-between;padding:18px 24px}header b{font-size:22px}header span{color:#00a651}nav a{margin-left:16px;color:#555}.hero{padding:30px 24px}.hi{font-size:17px}.hero h1{font-size:38px;line-height:1.1;margin:10px 0 18px}.hero h1 span{color:#00a651}.hero button{background:#111;color:#fff;border:0;padding:13px 24px;border-radius:30px;font-size:15px;cursor:pointer}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:0 24px 20px}.grid div{border-radius:16px;padding:22px;font-size:30px}.grid h3{font-size:18px;margin:8px 0 2px}.grid p{font-size:14px;color:#444}#msg{text-align:center;color:#00a651;font-weight:700;padding-bottom:14px}',
  js:'function hi(){document.getElementById("msg").textContent="✉️ Great! Email me at hello@example.com — I reply within a day.";}'
},
{
  id:"form-login", title:"Login & Signup Forms + Validation", cat:"Forms & UI",
  price:9, seller:"Kedre Tech", rating:4.8, sales:143, isNew:false,
  desc:"Beautiful login and signup forms with live validation, show/hide password and error messages — drop into any project.",
  tags:["Forms","Validation","Auth"],
  html:'<div class="card"><h1>Welcome back 👋</h1><p>Log in to your account to continue.</p><label>Email<input id="em" type="email" placeholder="you@example.com"></label><label>Password<input id="pw" type="password" placeholder="••••••••"><span class="eye" onclick="tog()">👁</span></label><p id="err"></p><button onclick="login()">Log in →</button><p class="foot">No account? <a>Sign up free</a></p></div>',
  css:'body{font-family:Arial,sans-serif;background:#f0fdf4;margin:0;display:flex;justify-content:center;padding:34px 14px}.card{background:#fff;border-radius:18px;padding:28px;width:340px;box-shadow:0 12px 30px rgba(0,0,0,.1)}.card h1{font-size:24px}.card p{color:#555;margin:6px 0 18px}label{display:block;font-weight:700;font-size:14px;margin-bottom:12px;position:relative}input{width:100%;padding:12px;border:1.5px solid #d1d5db;border-radius:10px;margin-top:6px;font-size:15px;box-sizing:border-box}input:focus{outline:2px solid #00a651;border-color:#00a651}.eye{position:absolute;right:12px;top:36px;cursor:pointer}button{width:100%;background:#00a651;color:#fff;border:0;padding:13px;border-radius:11px;font-size:16px;cursor:pointer;margin-top:6px}#err{color:#dc2626;font-size:13px;min-height:18px;margin:4px 0}.foot{text-align:center;font-size:14px}.foot a{color:#00a651;cursor:pointer}',
  js:'function tog(){var p=document.getElementById("pw");p.type=p.type==="password"?"text":"password";} function login(){var e=document.getElementById("em").value;var p=document.getElementById("pw").value;var m=document.getElementById("err");if(!e.includes("@")){m.textContent="⚠️ Please enter a valid email.";return;} if(p.length<6){m.textContent="⚠️ Password must be at least 6 characters.";return;} m.style.color="#15803d";m.textContent="✅ Welcome! Login works — connect this to your backend next.";}'
}
];

/* ---------- state ---------- */
let myListings = [];
try { myListings = JSON.parse(localStorage.getItem("codesuq_my") || "[]"); } catch(e){ myListings = []; }
let activeCat = "all", activeSort = "popular", query = "";
let currentListing = null, currentTab = "html";

const $ = s => document.querySelector(s);
const grid = $("#grid");

function buildDoc(l){
  return "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><style>" + (l.css||"") + "</style></head><body>" + (l.html||"") + "<script>" + (l.js||"") + "<\/script></body></html>";
}
function stripeLink(l){ return l.stripe || STRIPE_LINKS[l.id] || ""; }
function allListings(){ return myListings.concat(SEED); }
function esc(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }

function cardHTML(l){
  return '<article class="card" data-id="'+l.id+'">'
    + '<div class="thumb"><iframe title="Preview of '+esc(l.title)+'" sandbox="allow-scripts" loading="lazy"></iframe>'
    + '<span class="badge'+(l.isNew?" new":"")+'">'+(l.isNew?"✨ NEW":esc(l.cat))+'</span>'
    + '<span class="demo-tag">▶ Live demo</span></div>'
    + '<div class="card-body"><h3>'+esc(l.title)+'</h3><p>'+esc(l.desc)+'</p>'
    + '<div class="tags">'+l.tags.map(t=>"<span>"+esc(t)+"</span>").join("")+'</div>'
    + '<div class="card-meta"><span>★ <b>'+l.rating+'</b></span><span><b>'+l.sales+'</b> sales</span><span>by <b>'+esc(l.seller)+'</b></span></div>'
    + '<div class="card-foot"><span class="price">$'+l.price+' <small>one-time</small></span>'
    + '<button class="btn btn-dark" data-act="demo">Live demo</button>'
    + '<button class="btn btn-green" data-act="buy">💳 Buy</button></div>'
    + '</div></article>';
}

function render(){
  let list = allListings().filter(l =>
    (activeCat==="all" || l.cat===activeCat) &&
    (!query || (l.title+" "+l.desc+" "+l.cat+" "+l.tags.join(" ")).toLowerCase().includes(query))
  );
  if(activeSort==="price-low") list.sort((a,b)=>a.price-b.price);
  else if(activeSort==="price-high") list.sort((a,b)=>b.price-a.price);
  else if(activeSort==="newest") list.sort((a,b)=>(b.isNew?1:0)-(a.isNew?1:0));
  else list.sort((a,b)=>b.sales-a.sales);
  grid.innerHTML = list.map(cardHTML).join("");
  $("#emptyMsg").classList.toggle("hidden", list.length>0);
  $("#statListings").textContent = allListings().length;
  $("#myCount").textContent = myListings.length;
  grid.querySelectorAll(".card").forEach(card=>{
    const l = allListings().find(x=>x.id===card.dataset.id);
    const f = card.querySelector("iframe");
    if(l && f) f.srcdoc = buildDoc(l);
    card.addEventListener("click", e=>{
      const act = e.target.closest("[data-act]");
      if(act && act.dataset.act==="buy"){ e.stopPropagation(); openBuy(l); }
      else openDetail(l);
    });
  });
}

/* ---------- detail modal ---------- */
function openDetail(l){
  currentListing = l; currentTab = "html";
  $("#dCat").textContent = l.cat;
  $("#dTitle").textContent = l.title;
  $("#dDesc").textContent = l.desc;
  $("#dMeta").textContent = "★ " + l.rating + "  •  " + l.sales + " sales  •  Seller: " + l.seller + (l.contact ? "  •  " + l.contact : "");
  $("#dPrice").innerHTML = "$" + l.price + " <small>one-time • HTML + CSS + JS included</small>";
  $("#dUrl").textContent = "codesuq — " + l.title + " (live demo)";
  $("#detailFrame").srcdoc = buildDoc(l);
  document.querySelectorAll(".tab[data-tab]").forEach(t=>t.classList.toggle("active", t.dataset.tab==="html"));
  showTab();
  $("#detailModal").classList.remove("hidden");
  document.body.style.overflow = "hidden";
}
function showTab(){
  if(!currentListing) return;
  $("#codeView").textContent = currentListing[currentTab] || "// (empty — this listing does not use " + currentTab.toUpperCase() + ")";
}
document.querySelectorAll(".tab[data-tab]").forEach(t=>t.addEventListener("click", ()=>{
  currentTab = t.dataset.tab;
  document.querySelectorAll(".tab[data-tab]").forEach(x=>x.classList.toggle("active", x===t));
  showTab();
}));
$("#copyTab").addEventListener("click", ()=>{
  if(!currentListing) return;
  navigator.clipboard.writeText(currentListing[currentTab]||"").then(()=>toast("Copied " + currentTab.toUpperCase() + " code ✓"));
});
$("#detailClose").addEventListener("click", closeDetail);
$("#detailModal").addEventListener("click", e=>{ if(e.target.id==="detailModal") closeDetail(); });
function closeDetail(){ $("#detailModal").classList.add("hidden"); document.body.style.overflow=""; $("#detailFrame").srcdoc=""; }
$("#dBuy").addEventListener("click", ()=>{ if(currentListing){ closeDetail(); openBuy(currentListing); } });
$("#dDl").addEventListener("click", ()=>{
  if(!currentListing) return;
  download(currentListing.title.replace(/[^a-z0-9]+/gi,"-").toLowerCase()+".html", buildDoc(currentListing));
  toast("Demo .html downloaded ✓ — full source comes after payment");
});

/* ---------- buy / Stripe ---------- */
function openBuy(l){
  $("#buySummary").innerHTML = "<b>"+esc(l.title)+"</b> — <b>$"+l.price+"</b> one-time<br><span style='color:#6b7280;font-size:14px'>Seller: "+esc(l.seller)+" • Full HTML + CSS + JS after payment</span>";
  const link = stripeLink(l);
  $("#buyReady").classList.toggle("hidden", !link);
  $("#buyPending").classList.toggle("hidden", !!link);
  if(link) $("#buyGo").href = link;
  if(!link){
    $("#buyContacts").innerHTML = "📞 KEDRE TECH — 0982923434<br>💬 Telegram: @kedres<br>✉️ kedretech@gmail.com" + (l.contact ? "<br>👤 Seller: " + esc(l.contact) : "");
    $("#buyTelegram").href = "https://t.me/kedres";
  }
  $("#buyModal").classList.remove("hidden");
  document.body.style.overflow = "hidden";
}
$("#buyClose").addEventListener("click", ()=>{ $("#buyModal").classList.add("hidden"); document.body.style.overflow=""; });
$("#buyModal").addEventListener("click", e=>{ if(e.target.id==="buyModal"){ $("#buyModal").classList.add("hidden"); document.body.style.overflow=""; } });

/* ---------- filters ---------- */
$("#searchInput").addEventListener("input", e=>{ query = e.target.value.trim().toLowerCase(); render(); });
$("#sortSelect").addEventListener("change", e=>{ activeSort = e.target.value; render(); });
$("#catRow").addEventListener("click", e=>{
  const b = e.target.closest(".cat"); if(!b) return;
  document.querySelectorAll(".cat").forEach(c=>c.classList.remove("active"));
  b.classList.add("active"); activeCat = b.dataset.cat; render();
});
$("#myListingsBtn").addEventListener("click", ()=>{
  if(!myListings.length){ toast("You have no listings yet — publish one below 👇"); document.querySelector("#sell").scrollIntoView({behavior:"smooth"}); return; }
  activeCat = "all"; query = ""; $("#searchInput").value = "";
  document.querySelectorAll(".cat").forEach(c=>c.classList.toggle("active", c.dataset.cat==="all"));
  render(); document.querySelector("#market").scrollIntoView({behavior:"smooth"});
  toast("Showing your "+myListings.length+" published listing(s) ✨");
});

/* ---------- playground ---------- */
function runPlay(){
  const doc = "<!doctype html><html><head><meta charset='utf-8'><style>" + $("#edCss").value + "</style></head><body>" + $("#edHtml").value + "<script>" + $("#edJs").value + "<\/script></body></html>";
  $("#playFrame").srcdoc = doc;
}
$("#runBtn").addEventListener("click", runPlay);
$("#runBtn2").addEventListener("click", runPlay);
$("#dlBtn").addEventListener("click", ()=>{
  const doc = "<!doctype html><html><head><meta charset='utf-8'><style>" + $("#edCss").value + "</style></head><body>" + $("#edHtml").value + "<script>" + $("#edJs").value + "<\/script></body></html>";
  download("codesuq-demo.html", doc); toast("Downloaded codesuq-demo.html ✓");
});
$("#copyBtn").addEventListener("click", ()=>{
  const doc = "<!doctype html><html><head><meta charset='utf-8'><style>" + $("#edCss").value + "</style></head><body>" + $("#edHtml").value + "<script>" + $("#edJs").value + "<\/script></body></html>";
  navigator.clipboard.writeText(doc).then(()=>toast("Full code copied ✓"));
});

/* ---------- sell form ---------- */
function sellPreview(){
  const l = { html:$("#sHtml").value, css:$("#sCss").value, js:$("#sJs").value };
  $("#sellFrame").srcdoc = buildDoc(l);
}
$("#sPreviewBtn").addEventListener("click", sellPreview);
["sHtml","sCss","sJs"].forEach(id=>$("#"+id).addEventListener("input", sellPreview));
$("#sellForm").addEventListener("submit", e=>{
  e.preventDefault();
  const title = $("#sTitle").value.trim();
  const price = parseInt($("#sPrice").value, 10);
  if(!title || !price || !$("#sHtml").value.trim()){ $("#sellMsg").textContent = "Please add a title, a price and at least some HTML code."; return; }
  const l = {
    id:"my-" + Date.now(), title, cat:$("#sCat").value, price,
    seller:$("#sSeller").value.trim(), contact:$("#sContact").value.trim(),
    desc:$("#sDesc").value.trim(), rating:5.0, sales:0, isNew:true,
    tags:["User listing", $("#sCat").value], html:$("#sHtml").value, css:$("#sCss").value, js:$("#sJs").value,
    stripe:$("#sStripe").value.trim()
  };
  myListings.unshift(l);
  localStorage.setItem("codesuq_my", JSON.stringify(myListings));
  $("#sellMsg").textContent = "🎉 Published! Your listing is now live at the top of the marketplace.";
  toast("🎉 Your listing is live — $" + price + " • " + title);
  e.target.reset(); $("#sellFrame").srcdoc = "";
  render();
  document.querySelector("#market").scrollIntoView({behavior:"smooth"});
});

/* ---------- helpers ---------- */
function download(name, text){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type:"text/html"}));
  a.download = name; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
}
let toastT;
function toast(msg){
  const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
  clearTimeout(toastT); toastT = setTimeout(()=>t.classList.add("hidden"), 3200);
}

/* ---------- init ---------- */
$("#heroFrame").srcdoc = buildDoc(SEED[0]);
runPlay();
render();
