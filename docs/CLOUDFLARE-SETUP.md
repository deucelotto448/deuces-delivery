# Deuce's Delivery: Cloudflare setup (one time, about 20 minutes)

You do every step here yourself: accounts, passwords and terms are yours to accept.
Everything is on Cloudflare's free plan. No card is needed.

**Plan:** connect the GitHub repo to Cloudflare Pages. `main` becomes the live site.
Every other branch (like `feat/hq-receipts-live-log`) gets its own **preview address**,
so you can test HQ with your own password before anything reaches `main`.

---

## 1. Create the Cloudflare account

1. Go to <https://dash.cloudflare.com/sign-up> and sign up with the business email.
2. Turn on two-factor login: profile icon → **My Profile** → **Authentication**.

## 2. Connect the repo (Cloudflare Pages)

1. Left menu → **Workers & Pages** → **Create** → choose the **Pages** tab → **Connect to Git**.
   (If you only see Workers options, look for the link "Looking to deploy Pages? Get started".)
2. Authorize GitHub as **deucelotto448**. Give access to the `deuces-delivery` repo only.
3. Pick `deuces-delivery` → **Begin setup**, then enter:
   - **Project name:** `deuces-delivery` (live address: `deuces-delivery.pages.dev`)
   - **Production branch:** `main`
   - **Framework preset:** None
   - **Build command:** leave empty
   - **Build output directory:** leave empty (the site is at the top of the repo)
4. **Save and Deploy.** The first deploy is the current `main` site. That's expected.
5. Project → **Settings** → **Builds** → **Branch control:** keep Production = `main` and
   preview deployments = **All non-Production branches**.

## 3. Create the delivery log storage (KV)

Left menu → **Storage & Databases** → **KV** → **Create**, and make two namespaces:
- `deuces-deliveries` (the real log)
- `deuces-deliveries-preview` (test data, so preview tests never land on the public log)

## 4. Connect storage and AI to the site (bindings)

Project `deuces-delivery` → **Settings** → **Bindings**. Bindings are set per environment.
Use the Production / Preview switch at the top and do both:

| Add | Variable name | Production | Preview |
|---|---|---|---|
| KV namespace | `DELIVERIES` | `deuces-deliveries` | `deuces-deliveries-preview` |
| Workers AI | `AI` | (no choice needed) | (no choice needed) |

The names must be exactly `DELIVERIES` and `AI`, in capitals.

## 5. Set the HQ password (only you)

Project → **Settings** → **Variables and Secrets** → **Add**:
- **Type:** Secret
- **Variable name:** `HQ_PASSCODE`
- **Value:** your HQ password, at least 8 characters. A short phrase is good, like `fries-at-four-thirty`.

Add it for **Production** and **Preview**. They can be different passwords.
To change it later, edit the secret here and redeploy. Never put the password in the code or in a chat.

## 6. Preview the branch before it goes live

Bindings and secrets only apply to new deploys:
1. Project → **Deployments**. Find the newest `feat/hq-receipts-live-log` deployment → **⋯** → **Retry deployment**.
2. When it finishes, open its address. It looks like
   `https://feat-hq-receipts-live-log.deuces-delivery.pages.dev`.
3. Check:
   - [ ] Rates: drag the miles and see $6 / $12 / $20 / Quote. Turn catering on for +$15.
   - [ ] **Vs. the apps**: slide the order and turn catering on.
   - [ ] **Printable rate sheet**: print preview should be one page.
   - [ ] Faint **HQ** link at the bottom → log in with your Preview password.
   - [ ] **Snap receipt** with a real receipt. The fields fill in and miles show.
   - [ ] Change the fee if needed (e.g. $11), tick **Paid already**, **Save & invoice**, print the invoice.
   - [ ] Home page **Just delivered** shows it within about a minute (only restaurant, town, miles, time).
   - [ ] Delete the test delivery in HQ.

**If Snap receipt says "backup reader needs its license accepted":** the main reader couldn't read
that photo, and the backup model needs Meta's Llama license accepted once for your account.
Read the license (linked from
<https://developers.cloudflare.com/workers-ai/models/llama-3.2-11b-vision-instruct/>) and,
if you accept, follow Cloudflare's one-time "agree" step on that page. Or ask Claude to walk you through it.
**Type it in** always works meanwhile.

## 7. Go live

When the preview looks right, tell Claude to merge the branch into `main`.
Cloudflare deploys `main` to `https://deuces-delivery.pages.dev` on its own.
Then do the **Production** check from step 6 once, with your Production password.

## 8. Own the address (recommended before printing flyers)

1. Left menu → **Domain Registration** → **Register Domains**. Search for a name like `deucesdelivery.com`
   (Cloudflare sells at cost, roughly the price of a lunch per year).
2. Project → **Custom domains** → **Set up a custom domain** → enter it. Cloudflare sets up DNS and HTTPS.
3. Tell Claude the final address. Claude updates the QR code link (`CONFIG.siteUrl` in `app.js`).
   The rate sheet's QR code dials the phone, so it never changes.

## 9. Retire the old GitHub Pages site

Once the Cloudflare address works: GitHub → repo **Settings** → **Pages** → **Source: None**.
This keeps one site online, not two.

---

## What it costs (free plan)

- Pages hosting: free.
- KV storage: free plan covers 100,000 reads and 1,000 writes a day. Each saved delivery is one write.
- Workers AI: free daily allowance, plenty for one driver's receipts. Usage shows under **Workers AI** in the dashboard.

## Growing into Wilmington (no code changes needed)

- **Same rate card everywhere.** One price list is easier to sell and to remember.
- The live log shows the town from each receipt, so Wilmington runs appear on their own as they happen.
- Print `rate-sheet.html` and hand it to each new restaurant with the QR code.
- If a second driver joins, they can share the HQ password today. Separate logins per driver
  are a later step (see "Proposed" in Claude's notes).
