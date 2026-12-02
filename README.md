# Deuce's Delivery

One-page site for Deuce's Delivery, Wilmington, NC, plus an owner-only HQ for logging deliveries.

Plain static files, no build step: `index.html`, `style.css`, `app.js`, `assets/`.
Owner HQ: `hq.html`, `hq.css`, `hq.js`. Backend: `functions/` (Cloudflare Pages Functions) using `lib/`.

- **Phone number:** set `CONFIG.phone` at the top of `app.js` (and `lib/biz.js` for invoices and the rate sheet).
- **Rates:** $6 up to 5 mi · $12 for 5–10 mi · $20 for 10–20 mi · over 20 mi is a custom quote.
  Edit `TIERS` in `app.js` (public page) **and** `RATES` in `lib/rates.js` (HQ invoices) together.
- **Printable rate sheet:** `rate-sheet.html` (one letter page, linked from the Rates section).
- **Hosting:** Cloudflare Pages. Build command: none. Output directory: `/`.

## Owner HQ

The faint **HQ** link at the very bottom of the home page opens `hq.html`. After the passcode:

1. **Snap receipt** (camera) or **Upload photo**. The receipt is read for the restaurant, order and customer address.
2. Miles are worked out from the restaurant to the customer (US Census address lookup, OpenStreetMap as backup, driving route from OSRM).
3. Check the fields. The fee fills from the rate card; type a different fee if the restaurant paid something else
   (e.g. $11). Tick **Paid already** or mark it paid later from the invoice. **Save & invoice** prints or saves as PDF.
4. Every saved delivery shows in the HQ log, and on the home page's **Just delivered** live log
   (restaurant name, customer town, miles and time only: never a phone, street address or price).

The receipt photo is not stored. Customer details are kept only in the owner's log.

## One-time Cloudflare setup (owner does this)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → connect GitHub repo `deucelotto448/deuces-delivery`.
   Build command: none. Output directory: `/`.
2. Storage & Databases → KV → create a namespace (e.g. `deuces-deliveries`).
3. The Pages project → Settings → Bindings:
   - **KV namespace**: variable name `DELIVERIES` → the namespace from step 2.
   - **Workers AI**: variable name `AI`.
4. Settings → Variables and Secrets → add a **Secret** named `HQ_PASSCODE` (your HQ password, 8+ characters),
   for both Production and Preview. Change it there any time; HQ uses the new one after the next deploy.
5. Redeploy. Then set `CONFIG.siteUrl` in `app.js` to the new Cloudflare address so the QR points there.

Optional: a variable `AI_MODEL` picks a different Workers AI vision model
(default `@cf/meta/llama-4-scout-17b-16e-instruct`).

## Preview locally

```bash
./preview.sh
```

It asks for an HQ password (hidden, 8+ characters, not saved) and serves http://localhost:8788 (HQ at /hq.html).
Deliveries logged in a preview stay on this computer. The receipt reader needs Cloudflare's AI,
so locally you type the fields in; everything else works.
