/* Deuce's Delivery — Cloudflare Worker entry.
   Static files (the site, HQ page, rate sheet) are served straight from assets.
   Only /api/* reaches this code (see run_worker_first in wrangler.jsonc). */
import * as publicLog from "../functions/api/deliveries.js";
import * as hqGuard from "../functions/api/hq/_middleware.js";
import * as hqCheck from "../functions/api/hq/check.js";
import * as hqRead from "../functions/api/hq/read.js";
import * as hqDeliveries from "../functions/api/hq/deliveries.js";
import { json } from "../lib/http.js";

const ROUTES = {
  "/api/deliveries": publicLog,
  "/api/hq/check": hqCheck,
  "/api/hq/read": hqRead,
  "/api/hq/deliveries": hqDeliveries,
};
const HANDLER = { GET: "onRequestGet", POST: "onRequestPost", PATCH: "onRequestPatch", DELETE: "onRequestDelete" };

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const mod = ROUTES[pathname.replace(/\/+$/, "")];
    if (!mod) return pathname.startsWith("/api/") ? json({ error: "Not found." }, 404) : env.ASSETS.fetch(request);

    const fn = mod[HANDLER[request.method]];
    if (!fn) return json({ error: "Method not allowed." }, 405);

    const context = { request, env, waitUntil: p => ctx.waitUntil(p), params: {} };
    const run = () => fn(context);
    const res = pathname.startsWith("/api/hq/")
      ? await hqGuard.onRequest({ ...context, next: run })   // passcode check first
      : await run();
    return withSecurityHeaders(res);
  },
};

function withSecurityHeaders(res) {
  const out = new Response(res.body, res);
  out.headers.set("x-content-type-options", "nosniff");
  out.headers.set("referrer-policy", "same-origin");
  return out;
}
