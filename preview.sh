#!/usr/bin/env bash
# Preview the full site (home page, HQ, live log) on this computer.
# Asks for the HQ password without showing it; nothing is saved to disk.
# Data you log here is test data and stays on this computer (.wrangler/, not uploaded).
set -euo pipefail
cd "$(dirname "$0")"

printf "Set an HQ password for this preview: "
read -rs HQ_PASS; echo
if [ ${#HQ_PASS} -lt 8 ]; then echo "Use at least 8 characters."; exit 1; fi

echo "Starting preview at http://localhost:8788  (HQ: http://localhost:8788/hq.html)  · Ctrl+C to stop"
exec npx --yes wrangler@4 pages dev . --kv DELIVERIES --port 8788 --binding "HQ_PASSCODE=$HQ_PASS"
