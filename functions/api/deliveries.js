/* GET /api/deliveries — public live log for the home page.
   Only restaurant name, customer town, miles and time ever leave here: never a phone, street address or price. */
import { json } from "../../lib/http.js";

export async function onRequestGet({ env }) {
  if (!env.DELIVERIES) return json({ deliveries: [], error: "not set up" }, 503);
  const { keys } = await env.DELIVERIES.list({ prefix: "d:", limit: 20 });
  const deliveries = keys.map(k => k.metadata).filter(m => m && m.t);
  return json({ deliveries }, 200, { "cache-control": "public, max-age=30" });
}
