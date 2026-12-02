/* Owner's delivery log + invoices.
   GET    /api/hq/deliveries          -> every saved delivery, newest first (full detail)
   POST   /api/hq/deliveries          -> save a completed delivery and its invoice
   DELETE /api/hq/deliveries?key=...  -> remove one (it also leaves the public log) */
import { json, text, num, newestFirstKey } from "../../../lib/http.js";
import { parseReceipt } from "../../../lib/receipt.js";
import { feeFor, STOP_FEE } from "../../../lib/rates.js";

export async function onRequestGet({ env }) {
  const { keys } = await env.DELIVERIES.list({ prefix: "d:", limit: 200 });
  const rows = await Promise.all(keys.map(k => env.DELIVERIES.get(k.name, "json")));
  return json({ deliveries: rows.filter(Boolean) });
}

export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return json({ error: "Bad request." }, 400); }

  // Same cleaning as a receipt read, so typed and read fields look alike
  const d = parseReceipt({
    restaurant: b.restaurant, customer: b.customer, order_no: b.orderNo, ticket: b.ticket,
    date: b.date, time: b.time, items: b.items, total: b.orderTotal,
  });
  if (!d.restaurant.name) return json({ error: "Add the restaurant name." }, 400);

  const miles = b.miles === "" || b.miles == null ? NaN : num(b.miles);
  if (!Number.isFinite(miles) || miles < 0 || miles > 200) return json({ error: "Add the trip miles." }, 400);
  const extraStops = Math.max(0, Math.min(20, Math.round(num(b.extraStops))));
  const rateFee = feeFor(miles);
  const fee = rateFee ?? num(b.customFee);
  if (!fee) return json({ error: "Over 20 miles is a custom quote: enter the agreed fee." }, 400);

  const now = Date.now();
  const doneMs = Date.parse(b.completedAt);
  const completedAt = new Date(Number.isFinite(doneMs) && doneMs <= now + 60_000 ? doneMs : now).toISOString();
  const id = crypto.randomUUID();
  const key = newestFirstKey(Date.parse(completedAt), id);
  const ymd = completedAt.slice(2, 10).replace(/-/g, "");

  const record = {
    key, id,
    invoiceNo: `DD-${ymd}-${id.slice(0, 4).toUpperCase()}`,
    savedAt: new Date(now).toISOString(),
    completedAt,
    ...d,
    miles,
    milesSource: ["route", "estimate", "manual"].includes(b.milesSource) ? b.milesSource : "manual",
    fee,
    customQuote: rateFee == null,
    extraStops,
    stopFee: STOP_FEE,
    total: fee + extraStops * STOP_FEE,
    notes: text(b.notes, 300),
  };

  // Public log fields live in the key's metadata, so the home page never reads private detail
  const metadata = { r: d.restaurant.name.slice(0, 40), c: (d.customer.city || d.restaurant.city).slice(0, 30), mi: miles, t: completedAt };
  await env.DELIVERIES.put(key, JSON.stringify(record), { metadata });
  return json({ delivery: record }, 201);
}

export async function onRequestDelete({ request, env }) {
  const key = new URL(request.url).searchParams.get("key") || "";
  if (!/^d:\d{13}:[0-9a-f-]{36}$/.test(key)) return json({ error: "Unknown delivery." }, 400);
  await env.DELIVERIES.delete(key);
  return json({ ok: true });
}
