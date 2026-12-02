# Deuce's Delivery

One-page site for Deuce's Delivery, Wilmington, NC, plus an owner-only HQ for logging deliveries.

Plain static files, no build step: `index.html`, `style.css`, `app.js`, `assets/`.
Owner HQ: `hq.html`, `hq.css`, `hq.js`. Backend: Cloudflare Worker `src/worker.js` (routes `/api/*` to the handlers in `functions/`, using `lib/`). Config: `wrangler.jsonc`.

- **Phone number:** set `CONFIG.phone` at the top of `app.js` (and `lib/biz.js` for invoices and the rate sheet).
- **Rates (one card for restaurants and customers):** $6 up to 5 mi · $12 for 5–10 mi · $20 for 10–20 mi · over 20 mi is a quote.
  Add-ons: +$5 per extra stop · +$11 catering / large order · $100/hr reserved driver. No commission, service fee or markup.
  Edit `TIERS`/add-ons in `app.js` (public page) **and** `lib/rates.js` (HQ, server, rate sheet) together. App comparison figures (`APPS`) live in both too.
- **Printable rate sheet:** `rate-sheet.html` (one letter page, linked from the Rates section).
- **Hosting:** Cloudflare Worker `deuces-delivery` with static assets, deployed from GitHub on every push to `main`.

## Owner HQ

The faint **HQ** link at the very bottom of the home page opens `hq.html`. After the passcode:

1. **Snap receipt** (camera) or **Upload photo**. The receipt is read for the restaurant, order and customer address.
2. Miles are worked out from the restaurant to the customer (US Census address lookup, OpenStreetMap as backup, driving route from OSRM).
3. Check the fields. The fee fills from the rate card; type a different fee if the restaurant paid something else
   (e.g. $11). Tick **Paid already** or mark it paid later from the invoice. **Save & invoice** prints or saves as PDF.
4. Every saved delivery shows in the HQ log, and on the home page's **Just delivered** live log
   (restaurant name, customer town, miles and time only: never a phone, street address or price).

The receipt photo is not stored. Customer details are kept only in the owner's log.

## Cloudflare setup

Everything is in `wrangler.jsonc` except the HQ password: see **[docs/CLOUDFLARE-SETUP.md](docs/CLOUDFLARE-SETUP.md)**.

## Preview locally

```bash
./preview.sh
```

It asks for an HQ password (hidden, 8+ characters, not saved) and serves http://localhost:8788 (HQ at /hq.html).
Deliveries logged in a preview stay on this computer. The receipt reader needs Cloudflare's AI,
so locally you type the fields in; everything else works.
