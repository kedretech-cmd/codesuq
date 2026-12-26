# CodeMen — Buy & Sell Code & Software

Code marketplace by **KEDRE TECH** — https://codemen.cv

- Buy any code & software — website code, mobile app code, plugins,
  software & tools, scripts & bots, UI kits — **screenshots first**, pay second
- Sellers (ID-verified) publish at **their own USD price** and deliver
  **one ZIP up to 30MB** (uploaded browser → Vercel Blob, unlocked after
  the seller approves payment)
- Buy via the seller's **Stripe Payment Link**, or send an order (name + phone)
- Playground: paste HTML/CSS/JS, run it live, download as one `.html`

## Stack

- **Frontend:** static `index.html` + `styles.css` + `app.js` (no build step)
- **Backend:** Vercel serverless functions in `api/`
  - `GET /api/listings` — list/search (`?q=`) / filter (`?category=`)
  - `POST /api/listings` — publish a listing (screenshots + ZIP ≤30MB)
  - `POST /api/upload` — Vercel Blob client-upload token (verified sellers)
  - `GET /api/code` — approval-gated ZIP/source delivery
  - `POST /api/orders` — buyer order/inquiry, saved to DB
- **Database:** Neon Postgres via `@neondatabase/serverless`
  - Tables `listings` and `orders` are created on first use
  - The 6 starter listings from `seed.json` are inserted if the table is empty
- **No DB yet?** `GET /api/listings` serves the seed listings read-only and
  writes return `503`; the frontend falls back gracefully (seller listings
  save to localStorage with a "publishing opens soon" notice).

## Deploy (Vercel)

1. Import the repo as project `codemen` (framework: Other, no build command).
2. Add the **Neon** integration (or set `DATABASE_URL` manually) in the
   Vercel project — this enables publishing + orders for everyone.
3. Attach domain `codemen.cv` and set the DNS records Vercel shows.
4. Redeploy. Tables + seed listings appear automatically on first API call.

## Stripe

Sellers paste their own Stripe Payment Link (`https://buy.stripe.com/…`)
in the Sell form — the Buy button then goes straight to Stripe checkout.
Listings without a link use the order form + Telegram/phone follow-up.
No fake checkout anywhere.

## Files

- `index.html` — hero, marketplace, how-it-works, playground, sell form, FAQ
- `styles.css` — premium dark theme (charcoal + lime), fully responsive
- `app.js` — marketplace logic, demo modals, buy/order flow, sell + playground
- `seed.json` — the 6 starter listings (also the API/DB seed source)
- `api/_db.js` — Neon connection, schema creation, seeding
- `api/listings.js`, `api/orders.js` — API routes
- `robots.txt`, `sitemap.xml` — SEO

## Contacts

- Website: https://kedre.tech
- Telegram: @kedres
- Email: kedretech@gmail.com
- Phone: 0982923434
