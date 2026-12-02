# Cloudflare: how Deuce's is set up

The site runs as the Cloudflare **Worker** `deuces-delivery`, connected to this GitHub repo.
Every push to `main` deploys the live site. Other branches get a preview build.

All settings live in **`wrangler.jsonc`** in the repo, so there is nothing to click for them:
- static site files (everything not listed in `.assetsignore`)
- KV log storage `DELIVERIES` (namespace `deuces-deliveries`)
- Workers AI `AI` (reads receipt photos)

## The one thing only you do: the HQ password

Worker `deuces-delivery` → **Settings** → **Variables and Secrets** → **Add**:
- **Type:** Secret
- **Name:** `HQ_PASSCODE`
- **Value:** your password, 8 or more characters

Save it (Cloudflare redeploys on its own). Until it's set, HQ stays locked: it answers "HQ is not set up yet".
To change the password later, edit the same secret.

## Check it

Open the site → tap the faint **HQ** link at the bottom → log in → **Snap receipt**.

If Snap receipt ever says the backup reader needs its license accepted, that's a one-time Meta license
for Cloudflare's backup vision model. Ask Claude to walk you through it. **Type it in** always works meanwhile.

## Local preview

`./preview.sh` asks for a test password and runs the site at http://localhost:8788, without AI.
