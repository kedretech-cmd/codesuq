# CodeSuq — Buy & Sell Website Code

Code marketplace by **KEDRE TECH** — Turning Ideas Into Digital Solutions.

- Buy ready-made website code (HTML + CSS + JS) with a **live demo** before you pay
- Every listing shows a screenshot-style live preview (the demo really runs)
- Sellers set their **own price** and publish instantly from the Sell form
- Payments via **Stripe** (Payment Links)

## Live site

Target: **https://codesuq.vercel.app** (Vercel project `codesuq`)

## Deploy on Vercel

1. Vercel Dashboard → Add New → Project → Import this repo (`kedretech-cmd/codesuq`)
2. Framework: **Other** (static site, no build step) — root files `index.html`, `styles.css`, `app.js`
3. Deploy. The project name `codesuq` gives `codesuq.vercel.app`.

## Stripe setup (2 minutes, in the Stripe Dashboard)

Stripe Dashboard → **Payment Links** → Create payment link → pick the product
and price → Copy link → paste it:

- For a seed listing: add it in `app.js` → `STRIPE_LINKS` (e.g. `"landing-business": "https://buy.stripe.com/..."`), redeploy.
- For a seller listing: paste the link in the **Sell form** field “Stripe Payment Link”.

Until a link is set, the Buy button shows the buyer how to contact the seller /
KEDRE TECH (Telegram @kedres, 0982923434) instead of a dead checkout.

## Files

- `index.html` — marketplace, playground, sell form, Stripe + FAQ sections
- `styles.css` — white / green / black KEDRE TECH theme
- `app.js` — listings, live-demo iframes, search/filter/sort, sell form (localStorage)

## Contacts

- Website: https://kedre.tech
- Phone: 0982923434
- Telegram: @kedres
- Email: kedretech@gmail.com
