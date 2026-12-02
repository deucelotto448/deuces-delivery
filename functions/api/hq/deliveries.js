/* Owner's delivery log + invoices.
   GET    /api/hq/deliveries          -> every saved delivery, newest first (full detail)
   POST   /api/hq/deliveries          -> save a completed delivery and its invoice
   DELETE /api/hq/deliveries?key=...  -> remove one (it also leaves the public log) */
import { json, text, num, newestFirstKey } from "../../../lib/http.js";
import { parseReceipt } from "../../../lib/receipt.js";
import { feeFor, STOP_FEE, CATERING_FEE } from "../../../lib/rates.js";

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
  // The owner may charge something other than the rate card (what the restaurant actually paid)
  const typed = b.fee === "" || b.fee == null ? NaN : num(b.fee);
  const fee = Number.isFinite(typed) && typed > 0 ? Math.min(typed, 10_000) : rateFee;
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
    rateFee,
    customQuote: rateFee == null,
    extraStops,
    stopFee: STOP_FEE,
    catering: Boolean(b.catering),
    cateringFee: b.catering ? CATERING_FEE : 0,
    total: fee + extraStops * STOP_FEE + (b.catering ? CATERING_FEE : 0),
    notes: text(b.notes, 300),
  };
  Object.assign(record, paidFields(b, record.total, now));

  // Public log fields live in the key's metadata, so the home page never reads private detail
  const metadata = { r: d.restaurant.name.slice(0, 40), c: (d.customer.city || d.restaurant.city).slice(0, 30), mi: miles, t: completedAt };
  await env.DELIVERIES.put(key, JSON.stringify(record), { metadata });
  return json({ delivery: record }, 201);
}

/* PATCH { key, paid, paidAmount } — mark an invoice paid or unpaid */
export async function onRequestPatch({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return json({ error: "Bad request." }, 400); }
  if (!validKey(b?.key)) return json({ error: "Unknown delivery." }, 400);
  const { value, metadata } = await env.DELIVERIES.getWithMetadata(b.key, "json");
  if (!value) return json({ error: "That delivery is gone." }, 404);
  const record = { ...value, ...paidFields(b, value.total, Date.now()) };
  await env.DELIVERIES.put(b.key, JSON.stringify(record), { metadata });
  return json({ delivery: record });
}

function paidFields(b, total, now) {
  if (!b.paid) return { paid: false, paidAmount: 0, paidAt: null };
  const amt = b.paidAmount === "" || b.paidAmount == null ? total : num(b.paidAmount);
  return { paid: true, paidAmount: Math.max(0, Math.min(amt, 10_000)), paidAt: new Date(now).toISOString() };
}

const validKey = k => typeof k === "string" && /^d:\d{13}:[0-9a-f-]{36}$/.test(k);

export async function onRequestDelete({ request, env }) {
  const key = new URL(request.url).searchParams.get("key") || "";
  if (!validKey(key)) return json({ error: "Unknown delivery." }, 400);
  await env.DELIVERIES.delete(key);
  return json({ ok: true });
}
