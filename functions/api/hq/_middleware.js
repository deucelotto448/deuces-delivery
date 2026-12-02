/* Every /api/hq/* request must carry the owner passcode (Cloudflare secret HQ_PASSCODE).
   10 wrong tries from one address locks that address out for 15 minutes. */
import { json } from "../../../lib/http.js";

const MAX_FAILS = 10, LOCK_SECONDS = 900;

export async function onRequest({ request, env, next }) {
  if (!env.HQ_PASSCODE) return json({ error: "HQ is not set up yet: add the HQ_PASSCODE secret in Cloudflare." }, 503);
  if (env.HQ_PASSCODE.length < 8) return json({ error: "HQ password is too short: set HQ_PASSCODE to 8 or more characters." }, 503);
  if (!env.DELIVERIES) return json({ error: "HQ is not set up yet: bind the DELIVERIES KV namespace in Cloudflare." }, 503);

  const lockKey = "lock:" + (request.headers.get("cf-connecting-ip") || "local");
  const fails = Number(await env.DELIVERIES.get(lockKey)) || 0;
  if (fails >= MAX_FAILS) return json({ error: "Too many wrong passcodes. Try again in 15 minutes." }, 429);

  const given = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!given || !(await sameText(given, env.HQ_PASSCODE))) {
    await env.DELIVERIES.put(lockKey, String(fails + 1), { expirationTtl: LOCK_SECONDS });
    return json({ error: "Wrong passcode." }, 401);
  }
  return next();
}

async function sameText(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest("SHA-256", enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}
