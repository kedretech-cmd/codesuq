/* CodeMen — language dictionary + shared frontend modules.
   Split out of app.js (2026-12-27) so each file stays under the
   GitHub push size limit. Loaded BEFORE app.js on every page.
   - window.CODEMEN_I18N: EN/AM UI strings (app.js reads it as I18N)
   - window.CODEMEN_IMAGE: memory-safe screenshot/ID compression
   - window.CODEMEN_NOTIFICATIONS(deps): bell + Web Push + top toast
     factory; app.js passes its helpers/state and wires the result. */
"use strict";

/* ---------- language (English / አማርኛ) ----------
   Main UI strings only — listing titles/descriptions and other
   user content are never translated. */
window.CODEMEN_I18N = {
  en: {
    nav_home: "Home", nav_market: "Marketplace", nav_sell: "Sell",
    nav_orders: "Orders", nav_help: "Help", nav_profile: "Profile",
    nav_settings: "Settings", nav_admin: "Admin dashboard", nav_how: "How it works",
    latest_eyebrow: "Latest", latest_h2: "Fresh in the marketplace",
    see_all: "See all →", see_all_market: "See all listings →",
    stat_live: "listings live now", how_full: "Full guide + questions →",
    cta_h2: "Have code sitting on your laptop?",
    cta_p: "Sell it on CodeMen — any website, mobile app, plugin or software as one ZIP. You set the price, buyers pay your account.",
    cta_btn: "Start selling →", orders_gate_h2: "Your orders & downloads",
    sell_btn: "+ Sell", sell_your_code: " your code", sign_out: "Sign out",
    hero_pill: "Code & software marketplace — buy & sell",
    hero_h1: 'Buy &amp; sell<br>code &amp; software.<br><span class="accent">One marketplace.</span>',
    browse_btn: "Browse code →", sell_yours_btn: "Sell yours — set your price",
    market_eyebrow: "Marketplace", market_h2: "Fresh code & software, ready to ship",
    how_eyebrow: "How it works", how_h2: "Screenshots first. Pay second. Ship today.",
    sell_eyebrow: "Sell on CodeMen", sell_h2: "Your code. Your price.",
    shop_eyebrow: "Your shop", my_listings_h2: "My listings",
    downloads_eyebrow: "Your downloads", my_purchases_h2: "My purchases",
    seller_dash_eyebrow: "Seller dashboard", orders_h2: "Orders to approve",
    faq_eyebrow: "Questions", faq_h2: "Good to know",
    s_title: "Listing title *", s_category: "Category *", s_price: "Your price (USD) *",
    s_name: "Your name *", s_contact: "Contact *", s_desc: "Short description",
    pay_title: "💳 How buyers pay you *", pay_method: "Payment method",
    pay_account: "Account / wallet address", pay_name: "Account holder name",
    publish_btn: "Publish my listing →",
    edit_btn: "✏️ Edit", delete_btn: "🗑 Delete",
    save_changes: "Save changes", cancel_edit: "Cancel edit",
    editing_listing: "✏️ Editing your listing — changes go live when you save.",
    delete_title: "Are you sure you want to delete this listing?",
    delete_confirm: "Delete", cancel_btn: "Cancel",
    listing_deleted: "Listing deleted ✓",
    listing_saved: "✅ Changes saved — your listing is updated",
    current_zip: "Current ZIP kept — choose a new one only to replace it.",
    seed_listing: "KEDRE TECH starter",
    shots_title: "🖼 Screenshots *", shots_opt: "(1–5 · first one is the cover)",
    zip_title: "📦 Code ZIP *", zip_opt: "(one .zip · max 30MB)",
    verified_line: "✓ ID-verified seller — safer to pay",
    buy_now: "Buy now →",
    lock_note: "🔒 The ZIP unlocks after the seller approves your payment.",
    profile_link: "👤 Profile", profile_eyebrow: "Profile", profile_h2: "My profile",
    stat_listings: "My listings", stat_orders: "Orders to approve",
    stat_purchases: "My purchases", stat_sales: "Approved sales",
    edit_title: "✏️ Edit profile", edit_name: "Display name *",
    edit_contact: "Contact (Telegram / phone)",
    edit_pay_title: "💳 Default payment — how buyers pay you",
    pay_none: "— Not set —",
    edit_hint: "Saved defaults prefill the sell form — buyers pay your account directly.",
    save_profile: "Save profile", settings_title: "⚙️ Settings",
    set_notif: "🔔 Phone notifications", set_sound: "🔊 Notification sound",
    set_sound_hint: "Chime when an alert arrives while CodeMen is open.",
    set_lang: "🌐 Language / ቋንቋ", set_lang_hint: "English or Amharic interface.",
    set_install: "📱 CodeMen app",
    set_install_hint: "Install for faster access, sound alerts and offline.",
    install_btn: "Install app", logout_btn: "Log out",
    set_theme: "🌓 Theme", set_theme_hint: "Dark or light appearance.",
    theme_dark: "🌙 Dark", theme_light: "☀️ Light",
    member_since: "Member since",
    badge_verified: "✓ Verified Seller", badge_pending: "⏳ Verification pending",
    badge_rejected: "❌ Verification rejected", badge_not_verified: "🪪 Not verified",
    badge_admin: "👑 Admin", pinned_badge: "📌 Pinned",
    verify_btn: "🪪 Verify your ID to sell", reapply_btn: "Re-apply for verification",
    push_on: "✅ On — alerts pop up with sound, even when CodeMen is closed",
    push_off: "⭕ Off — tap Enable to get order & approval alerts",
    push_blocked: "🔕 Blocked in browser settings — allow notifications for codemen.cv",
    push_unsupported: "📱 Push not supported in this browser (on iPhone, add CodeMen to your Home Screen first)",
    push_enable: "Enable", push_disable: "Disable",
    profile_saved: "✅ Profile saved",
    profile_save_fail: "Could not save profile — please try again",
    logged_out: "Signed out. See you soon 👋",
    signin_first: "Continue with Google first",
    reviews_title: "⭐ Reviews", reviews_none: "No reviews yet — be the first to rate this product.",
    rate_title: "Rate this product", rate_comment_ph: "Write a comment (optional)…",
    rate_post: "Post review", rate_update: "Update review",
    rate_thanks: "✅ Thanks for your review!",
    rate_own: "⭐ This is your listing — buyers' reviews will appear here.",
    rate_signin: "Continue with Google to rate this product ⭐",
    rate_pick: "Tap the stars to rate 1–5",
    reviews_count: "reviews",
    seller_eyebrow: "Seller shop", seller_listings_h: "Products by this seller",
    seller_reviews_h: "⭐ Reviews received",
    seller_no_listings: "No products yet — check back soon.",
    seller_no_reviews: "No reviews yet.",
    seller_not_found: "That seller no longer exists.",
    back_market: "← Back to marketplace",
    follow_btn: "＋ Follow", following_btn: "✓ Following",
    follow_signin: "Continue with Google to follow this seller 👥",
    followers_stat: "Followers", sales_stat: "Sales",
    listings_stat: "Listings", views_stat: "Views", views_word: "views",
    share_btn: "↗ Share", link_copied: "🔗 Link copied — share it anywhere",
    fav_filter: "♥ Favorites", fav_title: "♥ My favorites",
    fav_none: "No favorites yet — tap ♡ on any product to save it here.",
    fav_added: "♥ Saved to favorites", fav_removed: "Removed from favorites",
    fav_signin: "Continue with Google to save favorites ♥",
    bio_label: "Bio — shown on your seller page",
    bio_ph: "Tell buyers about yourself and your code… (max 300 characters)",
    my_seller_page: "🏪 View my seller page →",
    kedre_bio: "KEDRE TECH starter shop — website code, apps, plugins and tools, with screenshots first and ZIP delivery after approval. ኮድዎ። ዋጋዎ። ገበያዎ።"
  },
  am: {
    nav_home: "መነሻ", nav_market: "ገበያ", nav_sell: "ሽጥ",
    nav_orders: "ትዕዛዞች", nav_help: "እርዳታ", nav_profile: "ፕሮፋይል",
    nav_settings: "ቅንብሮች", nav_admin: "የAdmin ዳሽቦርድ", nav_how: "እንዴት ይሠራል",
    latest_eyebrow: "አዳዲስ", latest_h2: "በገበያው ውስጥ አዳዲስ",
    see_all: "ሁሉንም ይመልከቱ →", see_all_market: "ሁሉንም ዝርዝሮች ይመልከቱ →",
    stat_live: "ዝርዝሮች አሁን live ናቸው", how_full: "ሙሉ መመሪያ + ጥያቄዎች →",
    cta_h2: "በላፕቶፕዎ ላይ ኮድ ተቀምጧል?",
    cta_p: "በCodeMen ይሽጡት — ማንኛውንም ዌብሳይት፣ ሞባይል አፕ፣ ፕለጊን ወይም ሶፍትዌር በአንድ ZIP። ዋጋውን እርስዎ ያስቀምጣሉ፣ ገዢዎች ወደ አካውንትዎ ይከፍላሉ።",
    cta_btn: "መሸጥ ጀምር →", orders_gate_h2: "ትዕዛዞችዎ እና ማውረጃዎችዎ",
    sell_btn: "+ ሽጥ", sell_your_code: " ኮድዎን", sign_out: "ውጣ",
    hero_pill: "የኮድ እና ሶፍትዌር ገበያ — ይግዙ እና ይሽጡ",
    hero_h1: 'ኮድ እና ሶፍትዌር<br>ይግዙ እና ይሽጡ።<br><span class="accent">አንድ ገበያ።</span>',
    browse_btn: "ኮድ ይመልከቱ →", sell_yours_btn: "የእርስዎን ይሽጡ — ዋጋዎን ያስቀምጡ",
    market_eyebrow: "ገበያ", market_h2: "አዳዲስ ኮድ እና ሶፍትዌር፣ ዝግጁ ናቸው",
    how_eyebrow: "እንዴት ይሠራል", how_h2: "መጀመሪያ screenshots። ከዛ ክፍያ። ዛሬውኑ ይጀምሩ።",
    sell_eyebrow: "በCodeMen ይሽጡ", sell_h2: "ኮድዎ። ዋጋዎ።",
    shop_eyebrow: "ሱቅዎ", my_listings_h2: "የእኔ ዝርዝሮች",
    downloads_eyebrow: "ማውረጃዎችዎ", my_purchases_h2: "የእኔ ግዢዎች",
    seller_dash_eyebrow: "የሻጭ ዳሽቦርድ", orders_h2: "የሚጸድቁ ትዕዛዞች",
    faq_eyebrow: "ጥያቄዎች", faq_h2: "ማወቅ ያለብዎት",
    s_title: "የዝርዝሩ ርዕስ *", s_category: "ምድብ *", s_price: "ዋጋዎ (USD) *",
    s_name: "ስምዎ *", s_contact: "አድራሻ *", s_desc: "አጭር መግለጫ",
    pay_title: "💳 ገዢዎች እንዴት ይከፍሉዎታል *", pay_method: "የክፍያ ዘዴ",
    pay_account: "አካውንት / የኪስ አድራሻ", pay_name: "የአካውንቱ ባለቤት ስም",
    publish_btn: "ዝርዝሬን አትም →",
    edit_btn: "✏️ አርትዕ", delete_btn: "🗑 ሰርዝ",
    save_changes: "ለውጦችን አስቀምጥ", cancel_edit: "አርትዕ ሰርዝ",
    editing_listing: "✏️ ዝርዝርዎን እያረቱ ነው — ሲያስቀምጡ ለውጦቹ live ይሆናሉ።",
    delete_title: "እርግጠኛ ነህ ይህን product መሰረዝ ትፈልጋለህ?",
    delete_confirm: "ሰርዝ", cancel_btn: "ተወው",
    listing_deleted: "ዝርዝሩ ተሰርዟል ✓",
    listing_saved: "✅ ለውጦቹ ተቀምጠዋል — ዝርዝርዎ ተዘምኗል",
    current_zip: "አሁን ያለው ZIP ይቆያል — ለመተካት ብቻ አዲስ ይምረጡ።",
    seed_listing: "የKEDRE TECH መነሻ",
    shots_title: "🖼 Screenshots *", shots_opt: "(1–5 · መጀመሪያው ሽፋኑ ነው)",
    zip_title: "📦 የኮድ ZIP *", zip_opt: "(አንድ .zip · እስከ 30MB)",
    verified_line: "✓ በማንነት የተረጋገጠ ሻጭ — መክፈል ደህንነቱ የተጠበቀ ነው",
    buy_now: "አሁን ግዛ →",
    lock_note: "🔒 ZIP የሚከፈተው ሻጩ ክፍያዎን ካጸደቀ በኋላ ነው።",
    profile_link: "👤 ፕሮፋይል", profile_eyebrow: "ፕሮፋይል", profile_h2: "የእኔ ፕሮፋይል",
    stat_listings: "የእኔ ዝርዝሮች", stat_orders: "የሚጸድቁ ትዕዛዞች",
    stat_purchases: "የእኔ ግዢዎች", stat_sales: "የጸደቁ ሽያጮች",
    edit_title: "✏️ ፕሮፋይል አርትዕ", edit_name: "የሚታይ ስም *",
    edit_contact: "አድራሻ (Telegram / ስልክ)",
    edit_pay_title: "💳 ነባሪ ክፍያ — ገዢዎች እንዴት ይከፍሉዎታል",
    pay_none: "— አልተቀመጠም —",
    edit_hint: "የተቀመጡ ነባሪዎች የሽያጭ ቅጹን ይሞላሉ — ገዢዎች በቀጥታ ወደ አካውንትዎ ይከፍላሉ።",
    save_profile: "ፕሮፋይል አስቀምጥ", settings_title: "⚙️ ቅንብሮች",
    set_notif: "🔔 የስልክ ማሳወቂያዎች", set_sound: "🔊 የማሳወቂያ ድምፅ",
    set_sound_hint: "CodeMen ክፍት ሆኖ ሳለ ማስጠንቅቂያ ሲደርስ ድምፅ።",
    set_lang: "🌐 ቋንቋ / Language", set_lang_hint: "የእንግሊዝኛ ወይም የአማርኛ በይነገጽ።",
    set_install: "📱 የCodeMen መተግበሪያ",
    set_install_hint: "ለፈጣን መዳረሻ፣ የድምፅ ማስጠንቅቂያ እና offline ይጫኑ።",
    install_btn: "መተግበሪያ ጫን", logout_btn: "ውጣ",
    set_theme: "🌓 ገጽታ", set_theme_hint: "ጨለማ ወይም ብርሃን ገጽታ።",
    theme_dark: "🌙 ጨለማ", theme_light: "☀️ ብርሃን",
    member_since: "አባል ከ",
    badge_verified: "✓ የተረጋገጠ ሻጭ", badge_pending: "⏳ ማረጋገጫ በመጠባበቅ ላይ",
    badge_rejected: "❌ ማረጋገጫ ተቀባይነት አላገኘም", badge_not_verified: "🪪 አልተረጋገጠም",
    badge_admin: "👑 Admin", pinned_badge: "📌 ተሰክቷል",
    verify_btn: "🪪 ለማረጋገጥ ID አስገባ", reapply_btn: "እንደገና አመልክት",
    push_on: "✅ በርቷል — CodeMen ዝግ ቢሆንም ማስጠንቅቂያዎች በድምፅ ይደርሳሉ",
    push_off: "⭕ ጠፍቷል — የትዕዛዝ እና የጽድቅ ማስጠንቅቂያ ለማግኘት Enable ንካ",
    push_blocked: "🔕 በብራውዘር ቅንብር ታግዷል — ለcodemen.cv ማሳወቂያ ፍቃድ ስጥ",
    push_unsupported: "📱 ይህ ብራውዘር push አይደግፍም (iPhone ላይ መጀመሪያ CodeMen ወደ Home Screen ጨምር)",
    push_enable: "አብራ", push_disable: "አጥፋ",
    profile_saved: "✅ ፕሮፋይል ተቀምጧል",
    profile_save_fail: "ፕሮፋይል ማስቀመጥ አልተቻለም — እንደገና ሞክር",
    logged_out: "ወጥተዋል። ቶሎ እንገናኛለን 👋",
    signin_first: "መጀመሪያ በGoogle ግባ",
    reviews_title: "⭐ አስተያየቶች", reviews_none: "እስካሁን አስተያየት የለም — ይህን product መጀመሪያ ደረጃ ስጠው።",
    rate_title: "ለዚህ product ደረጃ ስጥ", rate_comment_ph: "አስተያየት ጻፍ (አማራጭ)…",
    rate_post: "አስተያየት ለጥፍ", rate_update: "አስተያየት አዘምን",
    rate_thanks: "✅ ስለ አስተያየትህ አመሰግናለሁ!",
    rate_own: "⭐ ይህ የራስህ product ነው — የገዢዎች አስተያየት እዚህ ይታያል።",
    rate_signin: "ለዚህ product ደረጃ ለመስጠት በGoogle ግባ ⭐",
    rate_pick: "1–5 ደረጃ ለመስጠት ኮከቦቹን ንካ",
    reviews_count: "አስተያየቶች",
    seller_eyebrow: "የሻጭ ሱቅ", seller_listings_h: "የዚህ ሻጭ products",
    seller_reviews_h: "⭐ የተቀበሉ አስተያየቶች",
    seller_no_listings: "እስካሁን product የለም — ቶሎ ተመልሰህ እይ።",
    seller_no_reviews: "እስካሁን አስተያየት የለም።",
    seller_not_found: "ይህ ሻጭ አሁን የለም።",
    back_market: "← ወደ ገበያው ተመለስ",
    follow_btn: "＋ ተከተል", following_btn: "✓ እየተከተልክ ነው",
    follow_signin: "ይህን ሻጭ ለመከተል በGoogle ግባ 👥",
    followers_stat: "ተከታዮች", sales_stat: "ሽያጮች",
    listings_stat: "ዝርዝሮች", views_stat: "ዕይታዎች", views_word: "ዕይታዎች",
    share_btn: "↗ አጋራ", link_copied: "🔗 Link ተቀድቷል — የፈለግከው ቦታ አጋራ",
    fav_filter: "♥ ተወዳጆች", fav_title: "♥ የእኔ ተወዳጆች",
    fav_none: "እስካሁን ተወዳጅ የለም — ለማስቀመጥ በማንኛውም product ላይ ♡ ንካ።",
    fav_added: "♥ ወደ ተወዳጆች ተቀምጧል", fav_removed: "ከተወዳጆች ተወግዷል",
    fav_signin: "ተወዳጆችን ለማስቀመጥ በGoogle ግባ ♥",
    bio_label: "Bio — በሻጭ ገጽህ ላይ ይታያል",
    bio_ph: "ስለ ራስህ እና ስለ ኮድህ ለገዢዎች ንገራቸው… (እስከ 300 ፊደል)",
    my_seller_page: "🏪 የሻጭ ገጼን እይ →",
    kedre_bio: "የKEDRE TECH መነሻ ሱቅ — የዌብሳይት ኮድ፣ አፕ፣ ፕለጊን እና መሣሪያዎች፤ መጀመሪያ screenshots፣ ከጽድቅ በኋላ ZIP ማውረጃ። ኮድዎ። ዋጋዎ። ገበያዎ።"
  }
};

/* ---------- image compression (screenshots + ID/selfie) ---------- */
window.CODEMEN_IMAGE = (function () {
  /* Memory-safe image compression. Full-res camera photos (12MP+)
     decoded at native size crash low-memory Android Chrome ("Unable
     to complete previous operation due to low memory"), so decode
     DOWNSCALED via createImageBitmap resize options when available —
     the full bitmap never enters memory. Fallback: Image+objectURL.
     Screenshots: max width 1280, JPEG 0.82, cap 600KB (server cap).
     ID/selfie:  max width 1024, JPEG 0.8,  cap 900KB. */
  async function compressImage(file, opts) {
    const o = Object.assign({ maxDim: 1280, quality: 0.82, capKB: 600 }, opts || {});
    const attempts = [
      [o.maxDim, o.quality],
      [Math.round(o.maxDim * 0.8), Math.max(0.6, o.quality - 0.1)],
      [Math.round(o.maxDim * 0.625), Math.max(0.5, o.quality - 0.2)]
    ];
    let source = null, srcW = 0, srcH = 0, objectUrl = null;
    try {
      if (window.createImageBitmap) {
        try {
          source = await createImageBitmap(file, {
            resizeWidth: o.maxDim, resizeQuality: "medium"
          });
        } catch (e) { source = null; /* fall through to Image */ }
      }
      if (!source) {
        objectUrl = URL.createObjectURL(file);
        source = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error("bad image"));
          img.src = objectUrl;
        });
      }
      srcW = source.width || source.naturalWidth;
      srcH = source.height || source.naturalHeight;
      if (!srcW || !srcH) throw new Error("bad image");
      let out = null;
      for (const [maxW, quality] of attempts) {
        const scale = Math.min(1, maxW / srcW);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(srcW * scale));
        canvas.height = Math.max(1, Math.round(srcH * scale));
        canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
        out = canvas.toDataURL("image/jpeg", quality);
        canvas.width = 0; canvas.height = 0; /* release bitmap memory */
        if (out.length <= o.capKB * 1024) break;
      }
      return out;
    } finally {
      if (source && source.close) source.close(); /* ImageBitmap */
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  /* Small 640px cover thumbnail from the first screenshot's data URL,
     so the marketplace grid downloads a light image instead of the
     full screenshot for every card. Best-effort: null on any failure,
     the server then falls back to the first screenshot. */
  function makeCoverThumb(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const attempts = [[640, 0.75], [480, 0.65], [360, 0.55]];
          let out = null;
          for (const [maxW, quality] of attempts) {
            const scale = Math.min(1, maxW / img.naturalWidth);
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            out = canvas.toDataURL("image/jpeg", quality);
            if (out.length <= 150 * 1024) break;
          }
          resolve(out && out.length <= 150 * 1024 ? out : null);
        } catch (err) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }
  return { compressImage: compressImage, makeCoverThumb: makeCoverThumb };
})();

/* ---------- notifications (bell) + phone push + top toast ----------
   deps: { $, esc, on, signedIn, authHeaders, loadOrders, loadVerify,
           toast, updateProfilePushUI, getCurrentUser,
           VAPID_PUBLIC_KEY, state }
   state: shared mutable { notifications, unreadCount, lastNotifId,
          notifTimer, swRegistration, pushSyncUserId, audioCtx } */
window.CODEMEN_NOTIFICATIONS = function (deps) {
  const $ = deps.$, esc = deps.esc, on = deps.on;
  const signedIn = deps.signedIn, authHeaders = deps.authHeaders;
  const loadOrders = deps.loadOrders, loadVerify = deps.loadVerify;
  const toast = deps.toast, VAPID_PUBLIC_KEY = deps.VAPID_PUBLIC_KEY;
  const state = deps.state;
  /* ---------- state.notifications (bell) ---------- */
  function timeAgo(iso) {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    return Math.floor(s / 86400) + "d ago";
  }
  function renderBell() {
    const badge = $("#bellBadge"); if (!badge) return;
    badge.textContent = state.unreadCount > 99 ? "99+" : String(state.unreadCount);
    badge.classList.toggle("hidden", state.unreadCount === 0);
  }
  function renderNotifications() {
    renderBell();
    if (!$("#notifList")) return;
    $("#notifEmpty").classList.toggle("hidden", state.notifications.length > 0);
    $("#notifList").innerHTML = state.notifications.map((n) =>
      '<button class="notif-item' + (n.is_read ? "" : " unread") + '" data-notif="' + esc(n.id) +
      '" data-type="' + esc(n.type) + '" data-listing="' +
      esc(n.listing_id == null ? "" : n.listing_id) + '" type="button">' +
      '<span class="notif-title">' + esc(n.title) +
      '<small>' + esc(timeAgo(n.created_at)) + "</small></span>" +
      '<span class="notif-body">' + esc(n.body) + "</span></button>").join("");
    $("#notifList").querySelectorAll("[data-notif]").forEach((el) =>
      el.addEventListener("click", () => openNotification(el.dataset.notif, el.dataset.type, el.dataset.listing)));
  }
  async function loadNotifications(announce) {
    if (!signedIn()) return;
    try {
      const r = await fetch("/api/notifications", { headers: authHeaders() });
      if (!r.ok) return;
      const data = await r.json();
      const list = data.notifications || [];
      const newest = list.length ? list[0] : null;
      if (announce && newest && state.lastNotifId != null && Number(newest.id) > Number(state.lastNotifId)
          && !newest.is_read) {
        /* Pop in from the top with a chime — not buried at the bottom. */
        toastTop(newest.title, newest.body);
        chime();
        loadOrders(); /* order/approval state may have changed too */
        loadVerify(); /* verification decision / new request may have landed */
      }
      if (newest) state.lastNotifId = newest.id;
      state.notifications = list;
      state.unreadCount = Number(data.unread || 0);
      renderNotifications();
    } catch (e) { /* keep last known */ }
  }
  function startNotifPolling() {
    if (state.notifTimer) return;
    state.notifTimer = setInterval(() => loadNotifications(true), 30000);
  }
  function stopNotifPolling() {
    if (state.notifTimer) { clearInterval(state.notifTimer); state.notifTimer = null; }
  }
  async function markNotifRead(id) {
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
        body: JSON.stringify(id ? { action: "read", id: Number(id) } : { action: "read" })
      });
    } catch (e) {}
    loadNotifications();
  }
  function openNotification(id, type, listingId) {
    markNotifRead(id);
    $("#notifPanel").classList.add("hidden");
    const target = type === "new_order" ? "/orders"
      : (type === "order_approved" || type === "order_rejected") ? "/orders"
      : type === "verification_request" ? "/sell"
      : (type === "verification_approved" || type === "verification_rejected") ? "/sell"
      : type === "listing_published" ? "/sell"
      : type === "new_follower" ? "/profile"
      : (type === "new_listing" || type === "review") && listingId
        ? "/market?listing=" + encodeURIComponent(listingId)
      : "/market";
    loadOrders(); loadVerify();
    if (window.location.pathname !== target) window.location.href = target;
    else window.scrollTo({ top: 0, behavior: "smooth" });
  }
  on("#bellBtn", "click", (e) => {
    e.stopPropagation();
    const panel = $("#notifPanel");
    panel.classList.toggle("hidden");
    if (!panel.classList.contains("hidden")) { loadNotifications(); updatePushUI(); }
  });
  on("#notifReadAll", "click", () => markNotifRead(null));
  document.addEventListener("click", (e) => {
    const panel = $("#notifPanel");
    if (panel && !panel.classList.contains("hidden") && !panel.contains(e.target))
      panel.classList.add("hidden");
  });

  /* ---------- phone state.notifications (Web Push) + top toast ----------
     Owner direction: state.notifications must pop up from the top, not
     only inside the website, and must make a sound. Real Web Push
     (sw.js + /api/push) alerts the phone with sound/vibration even
     when CodeMen is closed; in-site, new arrivals slide in from
     the top (toastTop) with a two-tone chime. */
  const pushSupported = () =>
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return null;
    try {
      state.swRegistration = await navigator.serviceWorker.register("/sw.js");
      return state.swRegistration;
    } catch (e) { return null; }
  }

  async function currentPushSubscription() {
    const reg = state.swRegistration || await registerServiceWorker();
    if (!reg || !reg.pushManager) return null;
    try { return await reg.pushManager.getSubscription(); } catch (e) { return null; }
  }

  /* Subscribe this device (or reuse the existing subscription) and
     save it server-side for the signed-in user. Throws on failure. */
  async function subscribePush() {
    const reg = state.swRegistration || await registerServiceWorker();
    if (!reg || !reg.pushManager) throw new Error("push unavailable");
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      });
    }
    const r = await fetch("/api/push", {
      method: "POST",
      headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
      body: JSON.stringify({ subscription: sub.toJSON() })
    });
    if (!r.ok) throw new Error("push save failed: " + r.status);
    return sub;
  }

  /* Banner (under the topbar) + bell-panel hint, by permission state. */
  function updatePushUI() {
    const banner = $("#pushBanner");
    const hint = $("#notifPushHint");
    const btn = $("#pushEnableBtn");
    if (!banner || !hint || !btn) return;
    let dismissed = false;
    try { dismissed = localStorage.getItem("codemen_push_dismissed") === "1"; } catch (e) {}
    if (!signedIn()) { banner.classList.add("hidden"); return; }
    if (!pushSupported()) {
      banner.classList.add("hidden");
      hint.textContent = "📱 Phone state.notifications need a browser with push support — " +
        "on iPhone, add CodeMen to your Home Screen first, then enable them here.";
      btn.classList.add("hidden");
      return;
    }
    if (Notification.permission === "granted") {
      banner.classList.add("hidden");
      hint.textContent = "✅ Phone state.notifications are on — order & approval alerts " +
        "pop up with sound, even when CodeMen is closed.";
      btn.classList.add("hidden");
    } else if (Notification.permission === "denied") {
      banner.classList.add("hidden");
      hint.textContent = "🔕 Phone state.notifications are blocked in your browser settings. " +
        "Allow state.notifications for codemen.cv, then reopen this panel.";
      btn.classList.add("hidden");
    } else {
      hint.textContent = "📱 Enable phone state.notifications — order & approval alerts " +
        "pop up with sound, even when CodeMen is closed.";
      btn.classList.remove("hidden");
      banner.classList.toggle("hidden", dismissed);
    }
    if (deps.updateProfilePushUI) deps.updateProfilePushUI();
  }

  async function enablePush() {
    if (!pushSupported()) {
      toast("Phone state.notifications are not supported in this browser");
      updatePushUI();
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        toast(perm === "denied"
          ? "Notifications blocked — allow them in your browser settings"
          : "Notifications not enabled yet");
        updatePushUI();
        return;
      }
      await subscribePush();
      state.pushSyncUserId = deps.getCurrentUser() ? deps.getCurrentUser().id : null;
      try { localStorage.removeItem("codemen_push_dismissed"); } catch (e) {}
      toast("🔔 Phone state.notifications on — alerts will pop up with sound");
      chime();
    } catch (e) {
      toast("Could not enable phone state.notifications — please try again");
    }
    updatePushUI();
  }

  /* On sign-in: refresh the banner/hint, and if permission was
     already granted make sure this device's subscription is saved
     for the current account (once per user per page load). */
  function maybeSyncPush() {
    updatePushUI();
    if (!signedIn() || !pushSupported()) return;
    if (Notification.permission !== "granted") return;
    if (state.pushSyncUserId === deps.getCurrentUser().id) return;
    state.pushSyncUserId = deps.getCurrentUser().id;
    subscribePush().catch(() => { state.pushSyncUserId = null; });
  }

  /* Sign-out: delete this device's subscription server-side and
     unsubscribe locally, so alerts never reach the wrong account
     on a shared phone. Fire-and-forget with the captured token. */
  async function removePushOnSignOut(token) {
    try {
      const sub = await currentPushSubscription();
      if (!sub) return;
      if (token) {
        await fetch("/api/push", {
          method: "DELETE",
          headers: { "content-type": "application/json", authorization: "Bearer " + token },
          body: JSON.stringify({ endpoint: sub.endpoint })
        }).catch(() => {});
      }
      await sub.unsubscribe().catch(() => {});
    } catch (e) { /* best-effort */ }
    updatePushUI();
  }

  on("#pushEnableBtn", "click", enablePush);
  on("#pushBannerEnable", "click", enablePush);
  on("#pushBannerDismiss", "click", () => {
    try { localStorage.setItem("codemen_push_dismissed", "1"); } catch (e) {}
    $("#pushBanner").classList.add("hidden");
  });

  /* Short two-tone chime + vibration for in-site arrivals. Browsers
     only allow audio after a user gesture, so failures are silent. */
  function chime() {
    try {
      if (localStorage.getItem("codemen_sound") === "0") {
        if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
        return;
      }
    } catch (e) {}
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        if (!state.audioCtx) state.audioCtx = new AC();
        if (state.audioCtx.state === "suspended") state.audioCtx.resume().catch(() => {});
        const t0 = state.audioCtx.currentTime;
        [[880, 0], [1318.5, 0.16]].forEach(([freq, offset]) => {
          const osc = state.audioCtx.createOscillator();
          const gain = state.audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001, t0 + offset);
          gain.gain.exponentialRampToValueAtTime(0.22, t0 + offset + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.34);
          osc.connect(gain);
          gain.connect(state.audioCtx.destination);
          osc.start(t0 + offset);
          osc.stop(t0 + offset + 0.38);
        });
      }
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    } catch (e) { /* sound is best-effort */ }
  }

  /* Notification toast that slides in from the TOP of the screen. */
  let toastTopT;
  function toastTop(title, body) {
    const t = $("#toastTop"); if (!t) return;
    t.innerHTML = "<b>" + esc(title) + "</b>" +
      (body ? "<span>" + esc(body) + "</span>" : "");
    t.classList.remove("hidden");
    t.style.animation = "none";
    void t.offsetWidth; /* restart the slide-in animation */
    t.style.animation = "";
    clearTimeout(toastTopT);
    toastTopT = setTimeout(() => t.classList.add("hidden"), 6000);
  }
  return {
    loadNotifications: loadNotifications,
    startNotifPolling: startNotifPolling,
    stopNotifPolling: stopNotifPolling,
    renderBell: renderBell,
    updatePushUI: updatePushUI,
    enablePush: enablePush,
    maybeSyncPush: maybeSyncPush,
    removePushOnSignOut: removePushOnSignOut,
    registerServiceWorker: registerServiceWorker,
    chime: chime, pushSupported: pushSupported, timeAgo: timeAgo,
    currentPushSubscription: currentPushSubscription
  };
};

/* ---------- favorites ♥ + seller shop + follows + share deep link
   (Fulbek-style phase 1; factory split from app.js for push size,
   same pattern as CODEMEN_NOTIFICATIONS). app.js passes helpers and
   the shared state object; listing pool stays owned by app.js. */
window.CODEMEN_SOCIAL = function (deps) {
  const { $, tog, t, esc, cardHTML, bindCards, render, signedIn,
    authHeaders, saveSession, toast, verifiedCheck, starsHTML,
    reviewDate, paintDetailFav, openDetail, all, isFavorite, getDbMode,
    getCurrentUser, getCurrent, getListings, pushListing,
    getActiveCat, getLang, PAGE, state } = deps;

  /* ---------- favorites ♥ ---------- */
  async function loadFavorites() {
    if (!signedIn() || !getDbMode()) return;
    if (state.favoritesLoadedFor === getCurrentUser().id) return;
    state.favoritesLoadedFor = getCurrentUser().id;
    try {
      const r = await fetch("/api/favorites", { headers: authHeaders() });
      const data = await r.json().catch(() => ({}));
      if (r.ok && Array.isArray(data.favorites)) {
        state.favoriteIds = new Set(data.favorites.map(Number));
        state.favoriteListings = Array.isArray(data.listings) ? data.listings : [];
        /* Favorites outside the newest-100 still show in ♥ filter. */
        state.favoriteListings.forEach((fl) => {
          if (!getListings().some((x) => String(x.id) === String(fl.id)))
            pushListing(fl);
        });
        render(); renderFavorites();
        if (getCurrent()) paintDetailFav(getCurrent());
        if (state.sellerData) renderSeller();
      } else if (r.status === 401) {
        state.favoritesLoadedFor = null;
      }
    } catch (e) { state.favoritesLoadedFor = null; }
  }

  function paintFavButtons(l) {
    document.querySelectorAll('[data-fav="' + l.id + '"]').forEach((b) => {
      const onFav = isFavorite(l);
      b.textContent = onFav ? "♥" : "♡";
      b.classList.toggle("on", onFav);
      b.setAttribute("aria-pressed", onFav ? "true" : "false");
    });
    if (getCurrent() && String(getCurrent().id) === String(l.id)) paintDetailFav(l);
  }

  async function toggleFavorite(l) {
    if (!signedIn()) { toast(t("fav_signin")); return; }
    if (!getDbMode() || !Number.isInteger(Number(l.id))) return;
    const id = Number(l.id);
    const was = state.favoriteIds.has(id);
    /* Optimistic flip; server response reconciles, error rolls back. */
    if (was) state.favoriteIds.delete(id); else state.favoriteIds.add(id);
    paintFavButtons(l);
    try {
      const r = await fetch("/api/favorites", {
        method: "POST",
        headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
        body: JSON.stringify({ listing_id: id })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        if (data.favorite) state.favoriteIds.add(id); else state.favoriteIds.delete(id);
        state.favoriteListings = state.favoriteListings.filter((x) => Number(x.id) !== id);
        if (data.favorite) state.favoriteListings.unshift(l);
        toast(data.favorite ? t("fav_added") : t("fav_removed"));
      } else {
        if (was) state.favoriteIds.add(id); else state.favoriteIds.delete(id);
        if (r.status === 401) { saveSession(null, null); toast(t("fav_signin")); }
        else toast(data.error || "Could not update favorites.");
      }
    } catch (e) {
      if (was) state.favoriteIds.add(id); else state.favoriteIds.delete(id);
      toast("Could not update favorites — check your connection.");
    }
    paintFavButtons(l);
    if (getActiveCat() === "favorites") render();
    renderFavorites();
  }

  /* Profile ♥ section (profile page only). */
  function renderFavorites() {
    const box = $("#favGrid");
    if (!box) return;
    const list = state.favoriteListings.filter((l) => isFavorite(l));
    box.innerHTML = list.map(cardHTML).join("");
    tog("#favEmpty", list.length > 0);
    bindCards(box, list);
  }

  /* ---------- seller public profile (/seller?id=) ---------- */
  async function loadSeller() {
    if (PAGE !== "seller" || !$("#sellerHead")) return;
    const id = new URLSearchParams(window.location.search).get("id") || "0";
    try {
      const r = await fetch("/api/seller?id=" + encodeURIComponent(id),
        { headers: authHeaders() });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.seller) {
        state.sellerData = data;
        /* Shop listings join the pool so detail/favorites resolve. */
        (data.listings || []).forEach((sl) => {
          if (!getListings().some((x) => String(x.id) === String(sl.id)))
            pushListing(sl);
        });
        renderSeller();
        openDeepLink();
        return;
      }
      $("#sellerHead").innerHTML = '<p class="empty">' +
        esc(data.error || t("seller_not_found")) + "</p>";
      tog("#sellerEmpty", true);
    } catch (e) {
      $("#sellerHead").innerHTML = '<p class="empty">' +
        esc(t("seller_not_found")) + "</p>";
    }
  }

  function renderSeller() {
    const head = $("#sellerHead");
    if (!head || !state.sellerData) return;
    const s = state.sellerData.seller, st = state.sellerData.stats || {};
    const initial = esc(String(s.name || "?").trim().charAt(0).toUpperCase() || "?");
    const avatar = s.picture
      ? '<img class="seller-avatar" src="' + esc(s.picture) +
        '" alt="" referrerpolicy="no-referrer">'
      : '<span class="seller-avatar seller-initial">' + initial + "</span>";
    const since = s.created_at
      ? '<p class="hint">' + t("member_since") + " " +
        new Date(s.created_at).toLocaleDateString(
          getLang() === "am" ? "am-ET" : "en-GB",
          { day: "numeric", month: "short", year: "numeric" }) + "</p>"
      : "";
    const bio = s.bio || (s.is_kedre ? t("kedre_bio") : "");
    const followBtn = state.sellerData.is_self || s.follow_id == null ? ""
      : '<div class="seller-follow"><button class="btn follow-btn ' +
        (state.sellerData.is_following ? "following" : "btn-accent") +
        '" id="followBtn" type="button">' +
        (state.sellerData.is_following ? t("following_btn") : t("follow_btn")) +
        "</button></div>";
    const stat = (val, label) =>
      '<div class="seller-stat"><b>' + val + "</b><span>" + label + "</span></div>";
    head.innerHTML =
      '<div class="seller-card">' + avatar +
      '<div class="seller-id"><h2>' + esc(s.name) +
      verifiedCheck(s.is_verified_seller) + "</h2>" + since +
      (bio ? '<p class="seller-bio">' + esc(bio) + "</p>" : "") +
      "</div>" + followBtn + "</div>" +
      '<div class="seller-stats">' +
      stat(esc(st.listings || 0), t("listings_stat")) +
      stat(esc(st.sales || 0), t("sales_stat")) +
      stat(st.avg_rating != null
        ? "★ " + esc(Number(st.avg_rating).toFixed(1)) +
          ' <small>(' + esc(st.review_count || 0) + ")</small>"
        : "—", t("reviews_count")) +
      stat('<span id="followerCount">' + esc(st.followers || 0) + "</span>",
        t("followers_stat")) +
      stat("👁 " + esc(Number(st.views || 0).toLocaleString("en-US")),
        t("views_stat")) +
      "</div>";
    const fb = $("#followBtn");
    if (fb) fb.addEventListener("click", toggleFollow);

    const list = state.sellerData.listings || [];
    $("#sellerGrid").innerHTML = list.map(cardHTML).join("");
    tog("#sellerEmpty", list.length > 0);
    bindCards($("#sellerGrid"), list);

    const reviews = state.sellerData.reviews || [];
    $("#sellerReviews").innerHTML =
      '<h3 class="seller-h">' + t("seller_reviews_h") + "</h3>" +
      (reviews.length
        ? '<div class="reviews-list">' + reviews.map((r) =>
            '<div class="review">' +
            (r.picture
              ? '<img class="review-ava" src="' + esc(r.picture) + '" alt="" loading="lazy" decoding="async">'
              : '<span class="review-ava review-initial">' +
                esc(String(r.name || "?").trim().charAt(0).toUpperCase() || "?") + "</span>") +
            '<div class="review-body"><p class="review-head"><b>' + esc(r.name) + "</b>" +
            verifiedCheck(r.is_verified_seller) +
            ' <span class="muted">· ' + esc(reviewDate(r.created_at)) +
            (r.listing_title ? " · " + esc(r.listing_title) : "") + "</span></p>" +
            '<p class="review-stars">' + starsHTML(r.rating) + "</p>" +
            (r.comment ? '<p class="review-text">' + esc(r.comment) + "</p>" : "") +
            "</div></div>").join("") + "</div>"
        : '<p class="muted">' + t("seller_no_reviews") + "</p>");
  }

  async function toggleFollow() {
    if (!state.sellerData) return;
    if (!signedIn()) { toast(t("follow_signin")); return; }
    const s = state.sellerData.seller;
    const btn = $("#followBtn");
    if (btn) btn.disabled = true;
    try {
      const r = state.sellerData.is_following
        ? await fetch("/api/follow?seller_id=" + encodeURIComponent(s.follow_id),
            { method: "DELETE", headers: authHeaders() })
        : await fetch("/api/follow", {
            method: "POST",
            headers: Object.assign({ "content-type": "application/json" }, authHeaders()),
            body: JSON.stringify({ seller_id: s.follow_id })
          });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        state.sellerData.is_following = !!data.following;
        state.sellerData.stats.followers = data.followers;
        renderSeller();
      } else if (r.status === 401) {
        saveSession(null, null); toast(t("follow_signin"));
      } else {
        toast(data.error || "Could not update following.");
      }
    } catch (e) {
      toast("Could not update following — check your connection.");
    } finally {
      const b = $("#followBtn");
      if (b) b.disabled = false;
    }
  }

  /* Share deep link: /market?listing=<id> opens that product. */
  function openDeepLink() {
    if (state.deepLinkDone || !$("#detailModal")) return;
    const id = new URLSearchParams(window.location.search).get("listing");
    if (!id) { state.deepLinkDone = true; return; }
    const l = all().find((x) => String(x.id) === String(id));
    if (!l) return; /* seller listings may still be loading */
    state.deepLinkDone = true;
    openDetail(l);
  }

  return { loadFavorites, toggleFavorite, renderFavorites,
    loadSeller, renderSeller, toggleFollow, openDeepLink };
};
