/* CodeMen — language dictionary + shared frontend modules.
   Split out of app.js (2026-12-27) so each file stays under the
   GitHub push size limit. Loaded BEFORE phase3.js + app.js on
   every page.
   - window.CODEMEN_I18N: EN/AM UI strings (app.js reads it as I18N)
   - window.CODEMEN_IMAGE: memory-safe screenshot/ID compression
   - window.CODEMEN_NOTIFICATIONS(deps): bell + Web Push + top toast
   - window.CODEMEN_SOCIAL / CODEMEN_PHASE2(deps): community, chat,
     seller dashboard
   Phase 3 factories (CODEMEN_PHASE3/3B/3C) live in phase3.js;
   app.js passes its helpers/state and wires the results. */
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
    nav_community: "Community", nav_messages: "Messages",
    trending_h2: "🔥 Trending now", top_sellers_h2: "🏆 Top sellers",
    community_eyebrow: "Community", community_h2: "Builders talking shop",
    community_sub: "Share what you shipped, ask questions, show your product.",
    tab_all: "All", tab_following: "Following",
    composer_ph: "Share an update, a tip, a launch… (max 1000 characters)",
    composer_attach: "Attach my product (optional)",
    composer_none: "— No product —", post_btn: "Post →",
    post_signin: "Continue with Google to post in the community 💬",
    feed_empty: "No posts yet — be the first to share something.",
    feed_following_empty: "Nothing here yet — follow sellers and their posts will show up here.",
    feed_loading: "Loading community…",
    comment_ph: "Write a comment…", comment_btn: "Comment",
    comments_none: "No comments yet.",
    post_delete_title: "Are you sure you want to delete this post?",
    post_deleted: "Post deleted ✓", post_published: "✅ Posted to the community",
    like_signin: "Continue with Google to like posts ♥",
    messages_eyebrow: "Inbox", messages_h2: "Messages",
    messages_signin: "Continue with Google to use messages 💬",
    conv_empty: "No conversations yet — tap 💬 Message seller on any product.",
    thread_empty: "Say hello 👋 — ask about the product, price or delivery.",
    msg_ph: "Write a message…", msg_send: "Send →",
    msg_seller_btn: "💬 Message seller",
    msg_signin: "Continue with Google to message the seller 💬",
    msg_own: "This is your product",
    back_inbox: "← Inbox", you_word: "You: ",
    dash_eyebrow: "Seller dashboard", dash_h2: "💰 Earnings & reach",
    dash_earnings: "Approved earnings", dash_pending: "Pending orders",
    dash_views: "Product views", dash_followers: "Followers",
    dash_note: "Buyers pay your Telebirr / CBE / USDT account directly — CodeMen takes no cut.",
    quick_links: "Quick links",
    ql_listings: "🏪 My listings", ql_orders: "📦 Orders",
    ql_messages: "💬 Messages", ql_favorites: "♥ Favorites",
    ql_seller: "👤 My seller page", ql_community: "🌍 Community",
    sellers_none: "Sellers will appear here as the marketplace grows.",
    trending_none: "Trending products will appear here.",
    kedre_bio: "KEDRE TECH starter shop — website code, apps, plugins and tools, with screenshots first and ZIP delivery after approval. ኮድዎ። ዋጋዎ። ገበያዎ።",
    nav_explore: "Explore", search_ph: "Search code, people, @username…",
    explore_eyebrow: "Explore", explore_h2: "Discover code & creators",
    explore_sub: "Trending, fresh, top rated — and the creators behind them.",
    explore_trending: "🔥 Trending", explore_new: "🆕 New arrivals",
    explore_top_rated: "⭐ Top rated", explore_creators: "👥 Creators to follow",
    explore_categories: "Categories", explore_none: "Nothing here yet — check back soon.",
    people_h: "👥 People", people_none: "No people match that search yet.",
    trending_searches: "🔥 Trending searches",
    filters_h: "Filters", filter_price_min: "Min $", filter_price_max: "Max $",
    filter_verified: "✓ Verified sellers only", filter_min_rating: "Min rating",
    filter_any_rating: "Any rating", filter_clear: "Clear filters",
    sort_top_rated: "⭐ Top rated", sort_best_selling: "🏆 Best selling",
    sort_most_viewed: "👁 Most viewed",
    username_label: "Username — your @handle", username_hint: "3-20 chars: lowercase letters, numbers or _. Your shop: codemen.cv/seller?u=yourname",
    cover_label: "Cover photo — banner on your seller page",
    cover_upload: "🖼 Upload cover", cover_remove: "Remove cover",
    cover_hint: "Wide photo works best. Shown on your seller page + profile.",
    s_tags: "Tags (comma separated, max 8)", s_tags_ph: "e.g. telegram bot, python, automation",
    s_compare: "Compare-at price USD (optional, higher than price)",
    s_compare_ph: "e.g. 39 — shows strikethrough + % off",
    draft_btn: "📝 Save as draft", draft_saved: "📝 Draft saved — only you can see it. Publish it from My listings.",
    status_live: "🟢 Live", status_draft: "📝 Draft", status_archived: "🗄 Archived",
    publish_listing_btn: "🚀 Publish", archive_btn: "🗄 Archive",
    unarchive_btn: "↩ Unarchive", status_updated: "✅ Listing updated",
    off_badge: "off", report_btn: "🚩 Report",
    report_ph: "Why are you reporting this listing? (max 300 characters)",
    report_send: "Send report", report_sent: "🚩 Report sent — thank you. Admin will review it.",
    report_signin: "Continue with Google to report this listing 🚩",
    not_live_note: "This listing is not live — buyers cannot order it yet.",
    nav_notifications: "Notifications", notif_view_all: "View all →",
    notif_eyebrow: "Notifications", notif_h2: "🔔 Your notifications",
    notif_mark_all: "Mark all read",
    notif_empty: "No notifications yet — orders, approvals and earnings will appear here.",
    notif_signin: "Continue with Google to see your notifications 🔔",
    support_btn: "💬 Support",
    s_commission: "Affiliate commission % (0–50, optional)",
    s_commission_ph: "e.g. 10 — promoters earn 10% per sale",
    s_commission_hint: "Anyone signed in can share their affiliate link and earn this % of each sale. You pay the promoter directly.",
    aff_earn_note: "💸 Earn {pct}% promoting this — the seller pays you directly.",
    aff_copy_btn: "🔗 Copy affiliate link",
    aff_title: "💸 Affiliate earnings",
    aff_approved: "Approved commissions", aff_pending: "Pending commissions",
    aff_note: "Share affiliate links from any product with a commission %. When your referral's order is approved, the seller pays you directly (Telebirr / CBE / USDT).",
    boost_btn: "🚀 Boost",
    boost_note: "Admin will confirm price in chat — pinned to top when paid.",
    boost_sent: "🚀 Boost request sent — admin will confirm the price in chat.",
    boost_pending_btn: "🚀 Boost pending…",
    activity_live: "Live on CodeMen",
    act_sale: "{name} bought {title}",
    act_listing: "{name} listed {title}",
    act_follow: "{name} followed {target}",
    act_post: "{name} posted in the community",
    recent_eyebrow: "For you", recent_h2: "👀 Recently viewed",
    recent_clear: "Clear",
    trust_eyebrow: "Trust & safety", trust_h2: "Rules that protect everyone",
    seller_rules_h: "🏪 Seller rules",
    seller_rules_p: "Sell only code/software you own or may resell. Screenshots must show the real product, the ZIP must match the description, and prices/payment accounts must be yours. Approve orders promptly after payment arrives.",
    refund_h: "↩ Refund policy",
    refund_p: "Digital goods cannot be returned once downloaded, so check screenshots and ask the seller before paying. Seller approval protects you: the ZIP unlocks only after the seller approves — if a seller rejects or never delivers after payment, contact Support with your screenshot.",
    trust_safety_h: "🛡 Trust & safety",
    trust_safety_p: "Sellers are ID-verified (✓ badge) before publishing. Report any listing that looks wrong with 🚩 Report. Never pay outside the payment account shown on the product page, and never share your Google password or codes.",
    aff_rules_h: "💸 Affiliate rules",
    aff_rules_p: "Share your affiliate link (products with a commission %). You earn that % when a buyer's order is approved — the seller pays you directly, so keep your contact/payment details in your profile. Buying through your own link earns nothing.",
    boost_info_h: "🚀 Boost info",
    boost_info_p: "Tap 🚀 Boost on your live listing to request a paid pin. Admin confirms the price with you in chat; once paid, your listing is pinned above all others in the marketplace.",
    tab_groups: "👥 Groups",
    stories_add: "Add story", stories_yours: "Your story",
    story_ph: "Say it in 120 characters…", story_post_btn: "Post story →",
    story_delete: "🗑 Delete story", story_deleted: "Story deleted ✓",
    story_posted: "✅ Story posted — live for 24 hours",
    story_signin: "Continue with Google to add a story",
    story_need: "Write something or add a photo first.",
    story_views: "views", story_photo: "📷 Add photo",
    photo_add: "📷 Photo", photo_remove: "✕ Remove photo",
    photo_bad: "That photo could not be read — try another image.",
    poll_add: "📊 Poll", poll_option_ph: "Option {n}",
    poll_add_option: "+ Add option", poll_remove: "Remove poll",
    poll_votes: "votes", poll_signin: "Continue with Google to vote",
    poll_need_two: "A poll needs at least 2 filled options (max 4).",
    locked_toggle: "🔒 Locked (paid) post",
    locked_price_ph: "Unlock price USD, e.g. 5",
    locked_hint: "Everyone sees the first ~80 characters. Unlocking is manual: buyers message you, pay you directly, and you send the full text in chat.",
    locked_badge: "🔒 Locked post",
    locked_unlock: "💬 Message author to unlock",
    locked_draft: "Hi! I want to unlock your locked post ({price}). How do I pay you?",
    locked_need_body: "Locked posts need more than 80 characters — the first 80 are the public teaser.",
    locked_need_price: "Set an unlock price above $0.",
    groups_title: "👥 Groups", group_create_btn: "Create group →",
    group_name_ph: "Group name (3–40 characters)",
    group_desc_ph: "What is this group about? (max 200)",
    group_join: "Join", group_joined: "✓ Joined", group_leave: "Leave",
    group_members: "members", group_posts_word: "posts",
    group_open: "Open feed →", group_none: "No groups yet — create the first one.",
    group_signin: "Continue with Google to create or join a group",
    group_created: "✅ Group created — you are its first member",
    group_name_bad: "Group name must be 3–40 characters.",
    group_all_posts: "← All posts",
    composer_group: "Post in group (optional)",
    composer_group_none: "— Community feed —",
    group_feed_empty: "No posts in this group yet — be the first.",
    group_by: "by",
    listings_word: "listings"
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
    nav_community: "ማህበረሰብ", nav_messages: "መልእክቶች",
    trending_h2: "🔥 አሁን ትኩረት ያገኙ", top_sellers_h2: "🏆 ቀዳሚ ሻጮች",
    community_eyebrow: "ማህበረሰብ", community_h2: "ገንቢዎች እየተወያዩ ነው",
    community_sub: "የሠራኸውን አጋራ፣ ጥያቄ ጠይቅ፣ productህን አሳይ።",
    tab_all: "ሁሉም", tab_following: "የምከተላቸው",
    composer_ph: "ዝማኔ፣ ምክር፣ አዲስ product አጋራ… (እስከ 1000 ፊደል)",
    composer_attach: "Productዬን አያይዝ (አማራጭ)",
    composer_none: "— Product የለም —", post_btn: "ለጥፍ →",
    post_signin: "በማህበረሰቡ ለመለጠፍ በGoogle ግባ 💬",
    feed_empty: "እስካሁን post የለም — መጀመሪያ አንተ አጋራ።",
    feed_following_empty: "እስካሁን እዚህ ምንም የለም — ሻጮችን ተከተል፣ postዎቻቸው እዚህ ይታያሉ።",
    feed_loading: "ማህበረሰቡ እየተጫነ ነው…",
    comment_ph: "አስተያየት ጻፍ…", comment_btn: "አስተያየት ስጥ",
    comments_none: "እስካሁን አስተያየት የለም።",
    post_delete_title: "እርግጠኛ ነህ ይህን post መሰረዝ ትፈልጋለህ?",
    post_deleted: "Post ተሰርዟል ✓", post_published: "✅ ወደ ማህበረሰቡ ተለጥፏል",
    like_signin: "Post ለመውደድ በGoogle ግባ ♥",
    messages_eyebrow: "የገቢ መልእክት", messages_h2: "መልእክቶች",
    messages_signin: "መልእክት ለመጠቀም በGoogle ግባ 💬",
    conv_empty: "እስካሁን ውይይት የለም — በማንኛውም product ላይ 💬 ሻጩን አነጋግር ንካ።",
    thread_empty: "ሰላም በል 👋 — ስለ product፣ ዋጋ ወይም ማድረስ ጠይቅ።",
    msg_ph: "መልእክት ጻፍ…", msg_send: "ላክ →",
    msg_seller_btn: "💬 ሻጩን አነጋግር",
    msg_signin: "ሻጩን ለማነጋገር በGoogle ግባ 💬",
    msg_own: "ይህ የራስህ product ነው",
    back_inbox: "← መልእክቶች", you_word: "አንተ፦ ",
    dash_eyebrow: "የሻጭ ዳሽቦርድ", dash_h2: "💰 ገቢ እና ተደራሽነት",
    dash_earnings: "የጸደቀ ገቢ", dash_pending: "በመጠባበቅ ላይ ያሉ ትዕዛዞች",
    dash_views: "የproduct ዕይታዎች", dash_followers: "ተከታዮች",
    dash_note: "ገዢዎች በቀጥታ ወደ Telebirr / CBE / USDT አካውንትህ ይከፍላሉ — CodeMen ምንም አይቆርጥም።",
    quick_links: "ፈጣን አገናኞች",
    ql_listings: "🏪 የእኔ ዝርዝሮች", ql_orders: "📦 ትዕዛዞች",
    ql_messages: "💬 መልእክቶች", ql_favorites: "♥ ተወዳጆች",
    ql_seller: "👤 የሻጭ ገጼ", ql_community: "🌍 ማህበረሰብ",
    sellers_none: "ገበያው ሲያድግ ሻጮች እዚህ ይታያሉ።",
    trending_none: "ትኩረት ያገኙ products እዚህ ይታያሉ።",
    kedre_bio: "የKEDRE TECH መነሻ ሱቅ — የዌብሳይት ኮድ፣ አፕ፣ ፕለጊን እና መሣሪያዎች፤ መጀመሪያ screenshots፣ ከጽድቅ በኋላ ZIP ማውረጃ። ኮድዎ። ዋጋዎ። ገበያዎ።",
    nav_explore: "አስስ", search_ph: "ኮድ፣ ሰዎች፣ @username ፈልግ…",
    explore_eyebrow: "አስስ", explore_h2: "ኮድ እና ፈጣሪዎችን አግኝ",
    explore_sub: "ትኩረት ያገኙ፣ አዳዲስ፣ ከፍተኛ ደረጃ — እና ከኋላቸው ያሉ ፈጣሪዎች።",
    explore_trending: "🔥 ትኩረት ያገኙ", explore_new: "🆕 አዳዲስ የደረሱ",
    explore_top_rated: "⭐ ከፍተኛ ደረጃ", explore_creators: "👥 የሚከተሏቸው ፈጣሪዎች",
    explore_categories: "ምድቦች", explore_none: "እስካሁን እዚህ ምንም የለም — ቶሎ ተመልሰህ እይ።",
    people_h: "👥 ሰዎች", people_none: "ለዚህ ፍለጋ የሚስማማ ሰው እስካሁን የለም።",
    trending_searches: "🔥 ትኩረት ያገኙ ፍለጋዎች",
    filters_h: "ማጣሪያዎች", filter_price_min: "ዝቅተኛ $", filter_price_max: "ከፍተኛ $",
    filter_verified: "✓ የተረጋገጡ ሻጮች ብቻ", filter_min_rating: "ዝቅተኛ ደረጃ",
    filter_any_rating: "ማንኛውም ደረጃ", filter_clear: "ማጣሪያዎችን አጽዳ",
    sort_top_rated: "⭐ ከፍተኛ ደረጃ", sort_best_selling: "🏆 በጣም የሚሸጡ",
    sort_most_viewed: "👁 በጣም የታዩ",
    username_label: "Username — የ@handle ስምህ", username_hint: "3-20 ፊደል፦ ትናንሽ ፊደላት፣ ቁጥሮች ወይም _። ሱቅህ፦ codemen.cv/seller?u=yourname",
    cover_label: "የሽፋን ፎቶ — በሻጭ ገጽህ ላይ banner",
    cover_upload: "🖼 ሽፋን ጫን", cover_remove: "ሽፋኑን አስወግድ",
    cover_hint: "ሰፊ ፎቶ የተሻለ ነው። በሻጭ ገጽህ + ፕሮፋይልህ ላይ ይታያል።",
    s_tags: "Tags (በኮማ ለይ፣ እስከ 8)", s_tags_ph: "ለምሳሌ telegram bot, python, automation",
    s_compare: "የንጽጽር ዋጋ USD (አማራጭ፣ ከዋጋው ከፍ ያለ)",
    s_compare_ph: "ለምሳሌ 39 — የተሰረዘ ዋጋ + % ቅናሽ ያሳያል",
    draft_btn: "📝 እንደ draft አስቀምጥ", draft_saved: "📝 Draft ተቀምጧል — አንተ ብቻ ታየዋለህ። ከMy listings አትመው።",
    status_live: "🟢 Live", status_draft: "📝 Draft", status_archived: "🗄 Archived",
    publish_listing_btn: "🚀 አትም", archive_btn: "🗄 Archive አድርግ",
    unarchive_btn: "↩ Archive አንሳ", status_updated: "✅ ዝርዝሩ ተዘምኗል",
    off_badge: "ቅናሽ", report_btn: "🚩 ሪፖርት አድርግ",
    report_ph: "ይህን ዝርዝር ለምን ሪፖርት ታደርጋለህ? (እስከ 300 ፊደል)",
    report_send: "ሪፖርት ላክ", report_sent: "🚩 ሪፖርቱ ተልኳል — አመሰግናለሁ። Admin ይመረምረዋል።",
    report_signin: "ይህን ዝርዝር ሪፖርት ለማድረግ በGoogle ግባ 🚩",
    not_live_note: "ይህ ዝርዝር live አይደለም — ገዢዎች እስካሁን ማዘዝ አይችሉም።",
    nav_notifications: "ማሳወቂያዎች", notif_view_all: "ሁሉንም ይመልከቱ →",
    notif_eyebrow: "ማሳወቂያዎች", notif_h2: "🔔 የማሳወቂያዎችዎ",
    notif_mark_all: "ሁሉንም እንደተነበበ ምልክት አድርግ",
    notif_empty: "እስካሁን ማሳወቂያ የለም — ትዕዛዞች፣ ጽድቆች እና ገቢዎች እዚህ ይታያሉ።",
    notif_signin: "ማሳወቂያዎችዎን ለማየት በGoogle ግባ 🔔",
    support_btn: "💬 ድጋፍ",
    s_commission: "የአፊሊየት ኮሚሽን % (0–50፣ አማራጭ)",
    s_commission_ph: "ለምሳሌ 10 — አስተዋዋቂዎች ከሽያጭ 10% ያገኛሉ",
    s_commission_hint: "የገባ ማንኛውም ሰው የአፊሊየት linkውን አጋርቶ ከእያንዳንዱ ሽያጭ ይህን % ማግኘት ይችላል። ለአስተዋዋቂው በቀጥታ እርስዎ ይከፍላሉ።",
    aff_earn_note: "💸 ይህን በማስተዋወቅ {pct}% ያግኙ — ሻጩ በቀጥታ ይከፍልዎታል።",
    aff_copy_btn: "🔗 የአፊሊየት link ቅዳ",
    aff_title: "💸 የአፊሊየት ገቢ",
    aff_approved: "የጸደቁ ኮሚሽኖች", aff_pending: "በመጠባበቅ ላይ ያሉ ኮሚሽኖች",
    aff_note: "ኮሚሽን % ካላቸው products የአፊሊየት link ያጋሩ። የተላከው ሰው ትዕዛዝ ሲጸድቅ ሻጩ በቀጥታ ይከፍልዎታል (Telebirr / CBE / USDT)።",
    boost_btn: "🚀 Boost",
    boost_note: "Admin ዋጋውን በchat ያረጋግጣል — ሲከፈል ከላይ ይሰካል።",
    boost_sent: "🚀 የBoost ጥያቄ ተልኳል — Admin ዋጋውን በchat ያረጋግጣል።",
    boost_pending_btn: "🚀 Boost በመጠባበቅ ላይ…",
    activity_live: "በCodeMen ላይ live",
    act_sale: "{name} {title} ገዝቷል",
    act_listing: "{name} {title} ለጥፏል",
    act_follow: "{name} {target} ተከትሏል",
    act_post: "{name} በማህበረሰቡ ለጥፏል",
    recent_eyebrow: "ለእርስዎ", recent_h2: "👀 በቅርብ የታዩ",
    recent_clear: "አጽዳ",
    trust_eyebrow: "እምነት እና ደህንነት", trust_h2: "ሁሉንም የሚጠብቁ ህጎች",
    seller_rules_h: "🏪 የሻጭ ህጎች",
    seller_rules_p: "የራስዎን ወይም መሸጥ የሚችሉትን ኮድ/ሶፍትዌር ብቻ ይሽጡ። Screenshots እውነተኛውን product ማሳየት አለባቸው፣ ZIP ከመግለጫው ጋር መስማማት አለበት፣ ዋጋዎች/የክፍያ አካውንቶች የእርስዎ መሆን አለባቸው። ክፍያ ከደረሰ በኋላ ትዕዛዞችን በፍጥነት ያጽድቁ።",
    refund_h: "↩ የገንዘብ መመለስ ፖሊሲ",
    refund_p: "ዲጂታል እቃዎች ከወረዱ በኋላ መመለስ አይቻልም፣ ስለዚህ ከመክፈልዎ በፊት screenshots ይመልከቱ እና ሻጩን ይጠይቁ። የሻጭ ጽድቅ ይጠብቅዎታል፦ ZIP የሚከፈተው ሻጩ ካጸደቀ በኋላ ብቻ ነው — ሻጩ ከከለከለ ወይም ከክፍያ በኋላ ካላደረሰ፣ screenshotዎን ይዘው ድጋፍን ያነጋግሩ።",
    trust_safety_h: "🛡 እምነት እና ደህንነት",
    trust_safety_p: "ሻጮች ከማተም በፊት በማንነት ይረጋገጣሉ (✓ ምልክት)። ትክክል ያልሆነ የሚመስል ዝርዝር በ🚩 ሪፖርት ያሳውቁ። በproduct ገጹ ላይ ከሚታየው የክፍያ አካውንት ውጭ በፍጹም አይክፈሉ፣ የGoogle ይለፍ ቃልዎን ወይም ኮዶችዎን አያጋሩ።",
    aff_rules_h: "💸 የአፊሊየት ህጎች",
    aff_rules_p: "የአፊሊየት linkዎን ያጋሩ (ኮሚሽን % ካላቸው products)። የገዢ ትዕዛዝ ሲጸድቅ ያን % ያገኛሉ — ሻጩ በቀጥታ ይከፍልዎታል፣ ስለዚህ አድራሻ/የክፍያ ዝርዝርዎን በፕሮፋይልዎ ያስቀምጡ። በራስዎ link መግዛት ምንም አያስገኝም።",
    boost_info_h: "🚀 ስለ Boost",
    boost_info_p: "የተከፈለ pin ለመጠየቅ በlive ዝርዝርዎ ላይ 🚀 Boost ንካ። Admin ዋጋውን በchat ከእርስዎ ጋር ያረጋግጣል፤ ከተከፈለ በኋላ ዝርዝርዎ በገበያው ከሁሉም በላይ ይሰካል።",
    tab_groups: "👥 ቡድኖች",
    stories_add: "Story ጨምር", stories_yours: "የእርስዎ story",
    story_ph: "በ120 ፊደል ይናገሩ…", story_post_btn: "Story ለጥፍ →",
    story_delete: "🗑 Story ሰርዝ", story_deleted: "Story ተሰርዟል ✓",
    story_posted: "✅ Story ተለጥፏል — ለ24 ሰዓት ይኖራል",
    story_signin: "Story ለመጨመር በGoogle ግባ",
    story_need: "መጀመሪያ አንድ ነገር ይጻፉ ወይም ፎቶ ይጨምሩ።",
    story_views: "እይታዎች", story_photo: "📷 ፎቶ ጨምር",
    photo_add: "📷 ፎቶ", photo_remove: "✕ ፎቶ አስወግድ",
    photo_bad: "ያ ፎቶ ሊነበብ አልቻለም — ሌላ ምስል ይሞክሩ።",
    poll_add: "📊 Poll", poll_option_ph: "አማራጭ {n}",
    poll_add_option: "+ አማራጭ ጨምር", poll_remove: "Poll አስወግድ",
    poll_votes: "ድምጾች", poll_signin: "ለመምረጥ በGoogle ግባ",
    poll_need_two: "Poll ቢያንስ 2 የተሞሉ አማራጮች ያስፈልጉታል (እስከ 4)።",
    locked_toggle: "🔒 የተቆለፈ (የሚከፈልበት) post",
    locked_price_ph: "የመክፈቻ ዋጋ USD፣ ለምሳሌ 5",
    locked_hint: "ሁሉም ሰው የመጀመሪያዎቹን ~80 ፊደላት ያያል። መክፈቱ በእጅ ነው፦ ገዢዎች ይልኩልዎታል፣ በቀጥታ ይከፍሉዎታል፣ ሙሉውን ጽሑፍ በchat ይልካሉ።",
    locked_badge: "🔒 የተቆለፈ post",
    locked_unlock: "💬 ለመክፈት ለጸሐፊው ላክ",
    locked_draft: "ሰላም! የተቆለፈውን postዎን ({price}) መክፈት እፈልጋለሁ። እንዴት ልክፈልዎት?",
    locked_need_body: "የተቆለፉ postዎች ከ80 ፊደል በላይ ያስፈልጋቸዋል — የመጀመሪያዎቹ 80 የህዝብ teaser ናቸው።",
    locked_need_price: "ከ$0 በላይ የመክፈቻ ዋጋ ያስገቡ።",
    groups_title: "👥 ቡድኖች", group_create_btn: "ቡድን ፍጠር →",
    group_name_ph: "የቡድን ስም (3–40 ፊደል)",
    group_desc_ph: "ቡድኑ ስለ ምንድን ነው? (እስከ 200)",
    group_join: "ተቀላቀል", group_joined: "✓ ተቀላቅለዋል", group_leave: "ውጣ",
    group_members: "አባላት", group_posts_word: "postዎች",
    group_open: "Feed ክፈት →", group_none: "እስካሁን ቡድን የለም — የመጀመሪያውን ፍጠር።",
    group_signin: "ቡድን ለመፍጠር ወይም ለመቀላቀል በGoogle ግባ",
    group_created: "✅ ቡድን ተፈጥሯል — የመጀመሪያ አባሉ እርስዎ ነዎት",
    group_name_bad: "የቡድን ስም 3–40 ፊደል መሆን አለበት።",
    group_all_posts: "← ሁሉም postዎች",
    composer_group: "በቡድን ውስጥ ለጥፍ (አማራጭ)",
    composer_group_none: "— የማህበረሰብ feed —",
    group_feed_empty: "በዚህ ቡድን እስካሁን post የለም — መጀመሪያ ይሁኑ።",
    group_by: "በ",
    listings_word: "ዝርዝሮች"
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
    const badge = $("#bellBadge");
    if (badge) {
      badge.textContent = state.unreadCount > 99 ? "99+" : String(state.unreadCount);
      badge.classList.toggle("hidden", state.unreadCount === 0);
    }
    const drawerBadge = $("#drawerNotifBadge");
    if (drawerBadge) {
      drawerBadge.textContent = state.unreadCount > 99 ? "99+" : String(state.unreadCount);
      drawerBadge.classList.toggle("hidden", state.unreadCount === 0);
    }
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
      : (type === "affiliate_commission" ||
         type === "affiliate_due") ? "/profile"
      : (type === "boost_approved" || type === "boost_rejected" ||
         type === "boost_request" || type === "listing_pinned") ? "/sell"
      : type === "message" ? "/messages"
      : (type === "post_like" || type === "post_comment") ? "/community"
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
    openNotification: openNotification, markNotifRead: markNotifRead,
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
    const params = new URLSearchParams(window.location.search);
    const u = params.get("u");
    const id = params.get("id") || "0";
    try {
      const r = await fetch(u
        ? "/api/seller?u=" + encodeURIComponent(u)
        : "/api/seller?id=" + encodeURIComponent(id),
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
      (s.cover ? '<div class="cover-banner"><img src="' + esc(s.cover) +
        '" alt=""></div>' : "") +
      '<div class="seller-card' + (s.cover ? " has-cover" : "") + '">' + avatar +
      '<div class="seller-id"><h2>' + esc(s.name) +
      verifiedCheck(s.is_verified_seller) + "</h2>" +
      (s.username ? '<p class="handle">@' + esc(s.username) + "</p>" : "") +
      since +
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
    /* 💬 Message seller (phase 2 inbox) — not on your own shop. */
    if (!state.sellerData.is_self && s.follow_id != null) {
      const wrap = head.querySelector(".seller-follow") || head.querySelector(".seller-card");
      if (wrap && !$("#sellerMsgBtn")) {
        const mb = document.createElement("a");
        mb.id = "sellerMsgBtn";
        mb.className = "btn btn-ghost follow-btn";
        mb.href = "/messages?to=" + Number(s.follow_id);
        mb.textContent = t("msg_seller_btn");
        wrap.appendChild(mb);
      }
    }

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

/* ---------- phase 2: community feed, inbox chat, seller dashboard,
   trending/top sellers, unread badges (Fulbek-style structure, own
   CodeMen style/content). Factory in lang.js for push size. ---------- */
window.CODEMEN_PHASE2 = function (deps) {
  const { $, tog, t, esc, cardHTML, bindCards, signedIn, authHeaders,
    saveSession, toast, verifiedCheck, price, birr, openDetail, all,
    getCurrentUser, isAdminUser, getProfileData, copyText, PAGE,
    getLang, extras } = deps; /* extras = phase 3C community factory */
  const st = { tab: "all", posts: [], expanded: {}, comments: {},
    conversations: [], activeWith: null, activeListing: null,
    thread: [], other: null, poll: null, unread: 0, homeDone: false };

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

  /* ---------- unread message badges (drawer + bottom nav) ---------- */
  function paintUnread(n) {
    st.unread = n;
    [["#drawerMsgBadge", n > 99 ? "99+" : String(n)],
     ["#profileMsgBadge", n > 99 ? "99+" : String(n)]].forEach(([sel, txt]) => {
      const el = $(sel);
      if (el) { el.textContent = txt; el.classList.toggle("hidden", n === 0); }
    });
    const dot = $("#bottomMsgDot");
    if (dot) dot.classList.toggle("hidden", n === 0);
  }
  async function loadUnread() {
    if (!signedIn()) { paintUnread(0); return; }
    try {
      const { ok, data } = await api("/api/messages?unread=1");
      if (ok) paintUnread(Number(data.unread || 0));
    } catch (e) {}
  }

  /* ---------- home: trending row + top sellers ---------- */
  function renderTrending() {
    const row = $("#trendingRow");
    if (!row) return;
    const list = all().filter((l) => !l.status || l.status === "live").slice()
      .sort((a, b) => ((Number(b.views) || 0) + (Number(b.sales) || 0) * 20) -
                      ((Number(a.views) || 0) + (Number(a.sales) || 0) * 20))
      .slice(0, 10);
    row.innerHTML = list.length ? list.map(cardHTML).join("")
      : '<p class="empty">' + t("trending_none") + "</p>";
    bindCards(row, list);
  }
  async function loadTopSellers() {
    const row = $("#topSellersRow");
    if (!row) return;
    try {
      const { ok, data } = await api("/api/topsellers");
      const sellers = ok && Array.isArray(data.sellers) ? data.sellers : [];
      row.innerHTML = sellers.length ? sellers.map((s) =>
        '<div class="seller-chip">' + ava(s.name, s.picture, "seller-chip-ava") +
        '<div class="seller-chip-body"><a href="' +
        (s.username ? "/seller?u=" + encodeURIComponent(s.username)
          : "/seller?id=" + s.id) + '"><b>' +
        esc(s.name) + "</b></a>" + verifiedCheck(s.is_verified_seller) +
        (s.username ? '<p class="handle">@' + esc(s.username) + "</p>" : "") +
        '<p class="hint">' + esc(s.followers) + " " + t("followers_stat") +
        " · " + esc(s.sales) + " " + t("sales_stat") + "</p></div>" +
        (s.is_self ? "" :
          '<button class="btn btn-sm follow-btn ' +
          (s.is_following ? "following" : "btn-accent") +
          '" type="button" data-top-follow="' + s.id + '">' +
          (s.is_following ? t("following_btn") : t("follow_btn")) + "</button>") +
        "</div>").join("")
        : '<p class="empty">' + t("sellers_none") + "</p>";
      row.querySelectorAll("[data-top-follow]").forEach((b) =>
        b.addEventListener("click", async () => {
          if (!signedIn()) { toast(t("follow_signin")); return; }
          b.disabled = true;
          const following = b.classList.contains("following");
          const { ok: ok2, data: d2 } = following
            ? await api("/api/follow?seller_id=" + b.dataset.topFollow, { method: "DELETE" })
            : await postJSON("/api/follow", { seller_id: Number(b.dataset.topFollow) });
          if (ok2) loadTopSellers();
          else { toast(d2.error || "Could not update following."); b.disabled = false; }
        }));
    } catch (e) { row.innerHTML = '<p class="empty">' + t("sellers_none") + "</p>"; }
  }
  function renderHome() { renderTrending(); loadTopSellers(); }

  /* ---------- seller dashboard (profile) ---------- */
  function renderDashboard() {
    const box = $("#sellerDashboard");
    if (!box) return;
    const pd = getProfileData && getProfileData();
    const c = (pd && pd.counts) || {};
    const earn = Number(c.earnings_usd || 0);
    const pend = Number(c.pending_value_usd || 0);
    const money = (v) => "$" + (Number.isInteger(v) ? v : v.toFixed(2)) +
      " <small>· " + Math.round(v * 160).toLocaleString("en-US") + " ብር</small>";
    const cell = (val, label) =>
      '<div class="dash-cell"><b>' + val + "</b><span>" + label + "</span></div>";
    box.innerHTML =
      '<div class="dash-grid">' +
      cell(money(earn), t("dash_earnings")) +
      cell(esc(c.orders_pending || 0) + " <small>· " + money(pend) + "</small>", t("dash_pending")) +
      cell("👁 " + esc(Number(c.total_views || 0).toLocaleString("en-US")), t("dash_views")) +
      cell(esc(c.followers || 0), t("dash_followers")) +
      "</div><p class=\"hint\">" + t("dash_note") + "</p>";
    if (c.unread_messages != null) paintUnread(Number(c.unread_messages));
  }

  /* ---------- community ---------- */
  function listingCardHTML(l) {
    if (!l) return "";
    return '<button class="post-listing" type="button" data-post-listing="' + l.id + '">' +
      (l.cover_image
        ? '<img src="' + esc(l.cover_image) + '" alt="" loading="lazy">'
        : '<span class="post-listing-noimg">&lt;/&gt;</span>') +
      '<span class="post-listing-body"><b>' + esc(l.title) + "</b>" +
      '<small>' + esc(l.seller_name) + "</small></span>" +
      '<span class="post-listing-price">' + price(l) +
      "<small>" + birr(l) + "</small></span></button>";
  }
  function postHTML(p) {
    const mine = signedIn() && Number(p.user_id) === Number(getCurrentUser().id);
    const comments = st.comments[p.id];
    return '<article class="post-card" id="post-' + p.id + '">' +
      '<div class="post-head">' + ava(p.author_name, p.author_picture, "post-ava") +
      '<div class="post-who"><a href="' +
      (p.author_username ? "/seller?u=" + encodeURIComponent(p.author_username)
        : "/seller?id=" + p.user_id) + '"><b>' +
      esc(p.author_name) + "</b></a>" + verifiedCheck(p.author_verified) +
      (p.author_username
        ? ' <span class="handle">@' + esc(p.author_username) + "</span>" : "") +
      '<p class="hint">' + ago(p.created_at) + " · 👁 " + esc(p.views) +
      (extras ? extras.groupBadgeHTML(p) : "") + "</p></div>" +
      ((mine || isAdminUser())
        ? '<button class="post-del" type="button" data-post-del="' + p.id +
          '" aria-label="Delete post">🗑</button>' : "") +
      "</div>" +
      (extras ? extras.postBodyHTML(p)
        : (p.body ? '<p class="post-body">' + esc(p.body) + "</p>" : "")) +
      (extras ? extras.postExtrasHTML(p) : "") +
      listingCardHTML(p.listing) +
      '<div class="post-actions">' +
      '<button type="button" class="post-act' + (p.liked_by_me ? " on" : "") +
      '" data-post-like="' + p.id + '">' + (p.liked_by_me ? "♥" : "♡") +
      " " + esc(p.likes) + "</button>" +
      '<button type="button" class="post-act" data-post-comments="' + p.id +
      '">💬 ' + esc(p.comments) + "</button>" +
      '<button type="button" class="post-act" data-post-share="' + p.id +
      '">↗ ' + t("share_btn").replace("↗ ", "") + "</button></div>" +
      (st.expanded[p.id]
        ? '<div class="post-comments">' +
          (comments == null ? '<p class="hint">…</p>'
            : comments.length ? comments.map((c) =>
                '<div class="post-comment">' + ava(c.name, c.picture, "comment-ava") +
                '<div><b>' + esc(c.name) + "</b>" + verifiedCheck(c.is_verified_seller) +
                (c.username ? ' <span class="handle">@' + esc(c.username) + "</span>" : "") +
                ' <span class="hint">' + ago(c.created_at) + "</span>" +
                "<p>" + esc(c.body) + "</p></div></div>").join("")
            : '<p class="hint">' + t("comments_none") + "</p>") +
          (signedIn()
            ? '<form class="comment-form" data-comment-form="' + p.id + '">' +
              '<input maxlength="1000" placeholder="' + esc(t("comment_ph")) + '" required>' +
              '<button class="btn btn-accent btn-sm" type="submit">' +
              t("comment_btn") + "</button></form>"
            : '<p class="hint">' + t("post_signin") + "</p>") +
          "</div>"
        : "") +
      "</article>";
  }
  function renderFeed() {
    const feed = $("#feed");
    if (!feed) return;
    feed.innerHTML = st.posts.length ? st.posts.map(postHTML).join("")
      : '<p class="empty">' +
        ((extras && extras.emptyFeedText && extras.emptyFeedText()) ||
          t(st.tab === "following" ? "feed_following_empty" : "feed_empty")) + "</p>";
    if (extras) extras.bindFeed(feed, st.posts, (post, poll) => {
      post.poll = poll; renderFeed();
    });
    feed.querySelectorAll("[data-post-like]").forEach((b) =>
      b.addEventListener("click", () => likePost(Number(b.dataset.postLike))));
    feed.querySelectorAll("[data-post-comments]").forEach((b) =>
      b.addEventListener("click", () => toggleComments(Number(b.dataset.postComments))));
    feed.querySelectorAll("[data-post-share]").forEach((b) =>
      b.addEventListener("click", () => {
        const url = window.location.origin + "/community?post=" + b.dataset.postShare;
        if (navigator.share) navigator.share({ title: "CodeMen", url }).catch(() => {});
        else copyText(url, t("link_copied"));
      }));
    feed.querySelectorAll("[data-post-del]").forEach((b) =>
      b.addEventListener("click", () => deletePost(Number(b.dataset.postDel))));
    feed.querySelectorAll("[data-post-listing]").forEach((b) =>
      b.addEventListener("click", () => {
        const id = Number(b.dataset.postListing);
        const l = all().find((x) => Number(x.id) === id);
        if (l) openDetail(l);
        else window.location.href = "/market?listing=" + id;
      }));
    feed.querySelectorAll("[data-comment-form]").forEach((f) =>
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        commentPost(Number(f.dataset.commentForm), f.querySelector("input"));
      }));
    /* View counts: once per post per browser session. */
    let seen = [];
    try { seen = JSON.parse(sessionStorage.getItem("codemen_post_views") || "[]"); } catch (e) {}
    st.posts.forEach((p) => {
      if (seen.includes(p.id)) return;
      seen.push(p.id);
      postJSON("/api/posts", { action: "view", post_id: p.id }).catch(() => {});
    });
    try { sessionStorage.setItem("codemen_post_views", JSON.stringify(seen.slice(-200))); } catch (e) {}
  }
  async function loadFeed() {
    const feed = $("#feed");
    if (!feed) return;
    if (extras && extras.handleTab(st.tab)) return; /* groups tab */
    if (st.tab === "following" && !signedIn()) {
      feed.innerHTML = '<p class="empty">' + t("post_signin") + "</p>";
      return;
    }
    try {
      const { ok, data } = await api("/api/posts?tab=" + st.tab +
        (extras ? extras.feedQuery() : ""));
      st.posts = ok && Array.isArray(data.posts) ? data.posts : [];
    } catch (e) { st.posts = []; }
    renderFeed();
    const focus = new URLSearchParams(window.location.search).get("post");
    if (focus) {
      const el = document.getElementById("post-" + focus);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
  async function likePost(id) {
    if (!signedIn()) { toast(t("like_signin")); return; }
    const { ok, data } = await postJSON("/api/posts", { action: "like", post_id: id });
    if (!ok) { toast(data.error || "Could not like."); return; }
    const p = st.posts.find((x) => x.id === id);
    if (p) { p.liked_by_me = !!data.liked; p.likes = data.likes; }
    renderFeed();
  }
  async function toggleComments(id) {
    st.expanded[id] = !st.expanded[id];
    if (st.expanded[id] && st.comments[id] == null) {
      renderFeed();
      const { ok, data } = await api("/api/posts?comments=1&post_id=" + id);
      st.comments[id] = ok && Array.isArray(data.comments) ? data.comments : [];
    }
    renderFeed();
  }
  async function commentPost(id, input) {
    const body = input.value.trim();
    if (!body) return;
    input.disabled = true;
    const { ok, data } = await postJSON("/api/posts",
      { action: "comment", post_id: id, body });
    if (ok) {
      (st.comments[id] = st.comments[id] || []).push(data.comment);
      const p = st.posts.find((x) => x.id === id);
      if (p) p.comments = data.comments;
      renderFeed();
    } else { toast(data.error || "Could not comment."); input.disabled = false; }
  }
  function deletePost(id) {
    if (!window.confirm(t("post_delete_title"))) return;
    api("/api/posts?id=" + id, { method: "DELETE" }).then(({ ok, data }) => {
      if (ok) {
        st.posts = st.posts.filter((p) => p.id !== id);
        renderFeed(); toast(t("post_deleted"));
      } else toast(data.error || "Could not delete.");
    });
  }
  function renderComposer() {
    const box = $("#composer");
    if (!box) return;
    tog("#composerGate", signedIn());
    box.classList.toggle("hidden", !signedIn());
    const sel = $("#composerListing");
    if (sel && signedIn()) {
      const me = getCurrentUser();
      const mine = all().filter((l) =>
        (!l.status || l.status === "live") &&
        ((l.user_id != null && Number(l.user_id) === Number(me.id)) ||
        (isAdminUser() && l.user_id == null)));
      const cur = sel.value;
      sel.innerHTML = '<option value="">' + t("composer_none") + "</option>" +
        mine.map((l) => '<option value="' + l.id + '">' + esc(l.title) + "</option>").join("");
      sel.value = cur;
    }
    if (extras) extras.renderComposerExtras();
  }
  function initCommunity() {
    if (PAGE !== "community") return;
    document.querySelectorAll("[data-feed-tab]").forEach((b) =>
      b.addEventListener("click", () => {
        st.tab = b.dataset.feedTab;
        document.querySelectorAll("[data-feed-tab]").forEach((x) =>
          x.classList.toggle("active", x === b));
        loadFeed();
      }));
    const form = $("#composerForm");
    if (form) form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = $("#composerBody").value.trim();
      const listingId = $("#composerListing").value;
      const extra = extras ? extras.composerPayload() : {};
      if (extras) {
        const err = extras.validateComposer(body, listingId);
        if (err) { toast(err); return; }
      }
      if (!body && !listingId && !extra.image && !extra.poll_options) return;
      const btn = $("#composerBtn");
      btn.disabled = true;
      const { ok, data } = await postJSON("/api/posts",
        Object.assign({ body,
          listing_id: listingId ? Number(listingId) : null }, extra));
      btn.disabled = false;
      if (ok) {
        $("#composerBody").value = ""; $("#composerListing").value = "";
        if (extras) { extras.resetComposer(); extras.afterPost(extra); }
        st.tab = "all";
        document.querySelectorAll("[data-feed-tab]").forEach((x) =>
          x.classList.toggle("active", x.dataset.feedTab === "all"));
        toast(t("post_published"));
        loadFeed();
      } else toast(data.error || "Could not post.");
    });
    renderComposer();
    loadFeed();
  }

  /* ---------- messages / inbox ---------- */
  function renderConversations() {
    const box = $("#convList");
    if (!box) return;
    box.innerHTML = st.conversations.length ? st.conversations.map((c) =>
      '<button type="button" class="conv' +
      (st.activeWith === c.other_id ? " active" : "") +
      '" data-conv="' + c.other_id + '">' +
      ava(c.name, c.picture, "conv-ava") +
      '<span class="conv-body"><b>' + esc(c.name) + "</b>" +
      verifiedCheck(c.is_verified_seller) +
      '<small>' + (c.last_mine ? t("you_word") : "") + esc(c.last_body) + "</small></span>" +
      '<span class="conv-meta"><small>' + ago(c.last_at) + "</small>" +
      (c.unread ? '<span class="conv-unread">' + esc(c.unread) + "</span>" : "") +
      "</span></button>").join("")
      : '<p class="empty">' + t("conv_empty") + "</p>";
    box.querySelectorAll("[data-conv]").forEach((b) =>
      b.addEventListener("click", () => openThread(Number(b.dataset.conv), null)));
  }
  function renderThread() {
    const head = $("#threadHead"), box = $("#threadMsgs");
    if (!head || !box) return;
    if (!st.other) {
      head.innerHTML = "";
      box.innerHTML = '<p class="empty">' + t("conv_empty") + "</p>";
      tog("#threadForm", true);
      return;
    }
    head.innerHTML =
      '<button type="button" class="btn btn-ghost btn-sm thread-back" id="threadBack">' +
      t("back_inbox") + "</button>" +
      ava(st.other.name, st.other.picture, "conv-ava") +
      '<a href="/seller?id=' + st.other.id + '"><b>' + esc(st.other.name) +
      "</b></a>" + verifiedCheck(st.other.is_verified_seller);
    const back = $("#threadBack");
    if (back) back.addEventListener("click", () => {
      document.body.classList.remove("thread-open");
    });
    const ctx = st.activeListing
      ? '<button type="button" class="post-listing" data-thread-listing="' +
        st.activeListing.id + '">' +
        (st.activeListing.cover_image
          ? '<img src="' + esc(st.activeListing.cover_image) + '" alt="">'
          : '<span class="post-listing-noimg">&lt;/&gt;</span>') +
        '<span class="post-listing-body"><b>' + esc(st.activeListing.title) +
        "</b><small>" + esc(st.activeListing.seller_name || "") + "</small></span>" +
        '<span class="post-listing-price">' + price(st.activeListing) +
        "<small>" + birr(st.activeListing) + "</small></span></button>"
      : "";
    box.innerHTML = ctx + (st.thread.length ? st.thread.map((m) =>
      '<div class="bubble' + (m.mine ? " mine" : "") + '"><p>' + esc(m.body) +
      '</p><small>' + ago(m.created_at) + "</small></div>").join("")
      : '<p class="empty">' + t("thread_empty") + "</p>");
    const lc = box.querySelector("[data-thread-listing]");
    if (lc) lc.addEventListener("click", () => {
      window.location.href = "/market?listing=" + lc.dataset.threadListing;
    });
    tog("#threadForm", false);
    box.scrollTop = box.scrollHeight;
  }
  async function loadConversations() {
    if (PAGE !== "messages" || !signedIn()) return;
    const { ok, data } = await api("/api/messages");
    if (ok) {
      st.conversations = data.conversations || [];
      paintUnread(Number(data.unread || 0));
      renderConversations();
    }
  }
  async function openThread(withId, listingId) {
    st.activeWith = withId;
    document.body.classList.add("thread-open");
    const url = "/api/messages?with=" + encodeURIComponent(withId) +
      (listingId ? "&listing=" + encodeURIComponent(listingId) : "");
    const { ok, data } = await api(url);
    if (ok) {
      st.other = data.other; st.thread = data.messages || [];
      st.activeListing = data.listing || null;
      renderThread(); loadConversations(); loadUnread();
    } else {
      toast(data.error || "Could not open conversation.");
      document.body.classList.remove("thread-open");
    }
  }
  function initMessages() {
    if (PAGE !== "messages") return;
    tog("#messagesGate", signedIn());
    tog("#messagesMain", !signedIn());
    if (!signedIn()) return;
    const form = $("#threadForm");
    if (form && !form.dataset.wired) {
      form.dataset.wired = "1";
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = $("#threadInput");
        const body = input.value.trim();
        if (!body || !st.activeWith) return;
        input.disabled = true;
        const { ok, data } = await postJSON("/api/messages", {
          to: st.activeWith, body,
          listing_id: st.activeListing ? st.activeListing.id : null
        });
        input.disabled = false;
        if (ok) {
          input.value = "";
          st.thread.push(data.message);
          renderThread(); loadConversations();
        } else toast(data.error || "Could not send.");
      });
    }
    loadConversations().then(() => {
      const q = new URLSearchParams(window.location.search);
      const to = q.get("to");
      if (to != null && to !== "") {
        openThread(Number(to), q.get("listing")).then(() => {
          const draft = q.get("draft");
          const input = $("#threadInput");
          if (draft && input && !input.value) input.value = draft.slice(0, 500);
        });
      }
    });
    if (!st.poll) st.poll = setInterval(() => {
      if (!signedIn()) return;
      loadConversations();
      if (st.activeWith) {
        api("/api/messages?with=" + st.activeWith).then(({ ok, data }) => {
          if (ok && (data.messages || []).length !== st.thread.length) {
            st.thread = data.messages; renderThread(); loadUnread();
          }
        }).catch(() => {});
      }
    }, 15000);
  }

  /* Message-seller button inside the detail modal (injected once,
     target updated per listing by paintDetailMessage). */
  function paintDetailMessage(l) {
    let btn = $("#dMessage");
    const share = $("#dShare");
    if (!share) return;
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "dMessage"; btn.type = "button";
      btn.className = "btn btn-ghost";
      share.parentNode.insertBefore(btn, share);
    }
    const mine = signedIn() && l.user_id != null &&
      Number(l.user_id) === Number(getCurrentUser().id);
    btn.textContent = mine ? t("msg_own") : t("msg_seller_btn");
    btn.disabled = !!mine;
    btn.onclick = () => {
      if (!signedIn()) { toast(t("msg_signin")); return; }
      window.location.href = "/messages?to=" +
        (l.user_id == null ? 0 : Number(l.user_id)) + "&listing=" + l.id;
    };
  }

  function onAuth() {
    loadUnread();
    if (PAGE === "community") {
      renderComposer();
      if (extras) extras.onAuth();
      loadFeed();
    }
    if (PAGE === "messages") initMessages();
    if (PAGE === "profile") renderDashboard();
    if (PAGE === "home") loadTopSellers();
  }
  function init() {
    loadUnread();
    initCommunity();
    initMessages();
    if (PAGE === "profile") renderDashboard();
  }
  function setTab(tab) {
    st.tab = tab;
    document.querySelectorAll("[data-feed-tab]").forEach((x) =>
      x.classList.toggle("active", x.dataset.feedTab === tab));
    loadFeed();
  }
  return { init, onAuth, renderHome, renderDashboard, paintDetailMessage,
    loadUnread, renderComposer, loadTopSellers, loadFeed, setTab };
};
