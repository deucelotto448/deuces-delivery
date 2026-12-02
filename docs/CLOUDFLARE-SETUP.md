# Cloudflare: what's left (Git and KV are already connected)

In the Pages project → **Settings**:

1. **Bindings → Add → Workers AI**, variable name `AI` (this reads receipt photos).
2. **Variables and Secrets → Add → Secret**, name `HQ_PASSCODE`, value = your HQ password (8+ characters).
   Only you set it. Change it here any time.
3. **Deployments** → newest `feat/hq-receipts-live-log` → **⋯ → Retry deployment**. Open its address,
   tap the faint **HQ** link at the bottom, log in, snap a receipt.

Check that your KV binding is named exactly `DELIVERIES` and that the binding and secret are set for
**Preview** as well as **Production** (switch at the top of Settings), so the branch preview works.

When it looks right, tell Claude to merge into `main`.

If **Snap receipt** says the backup reader needs its license accepted, that's a one-time Meta license
for Cloudflare's backup vision model. Ask Claude to walk you through it. **Type it in** works meanwhile.
