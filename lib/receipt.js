/* Receipt photo -> clean draft fields, and pickup -> drop-off driving miles. */
import { text, num } from "./http.js";

export const RECEIPT_PROMPT = `You are reading a photo of a restaurant receipt for a food delivery.
Reply with ONLY this JSON object, filled in from the receipt, and no other text:
{"restaurant":{"name":"","address":"","city":"","state":"","zip":"","phone":""},
"order_no":"","ticket":"","date":"YYYY-MM-DD","time":"HH:MM",
"customer":{"name":"","phone":"","address":"","city":""},
"items":[{"qty":1,"name":"","amount":0}],
"delivery_charge":0,"subtotal":0,"tax":0,"total":0}
Rules: the restaurant is the business printed at the top. The customer is the delivery name, phone and street address.
Use 24-hour time. Copy text exactly as printed. Use "" or 0 for anything not on the receipt.`;

/** Pull the JSON object out of the model's reply and normalize every field. */
export function parseReceipt(reply) {
  let raw = reply;
  if (typeof raw === "string") {
    const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("The reader did not return receipt fields.");
    raw = JSON.parse(raw.slice(a, b + 1));
  }
  if (!raw || typeof raw !== "object") throw new Error("The reader did not return receipt fields.");
  const r = raw.restaurant || {}, c = raw.customer || {};
  return {
    restaurant: { name: text(r.name, 80), address: text(r.address, 120), city: text(r.city, 60),
      state: text(r.state, 2).toUpperCase(), zip: text(r.zip, 10), phone: text(r.phone, 20) },
    orderNo: text(raw.order_no, 30),
    ticket: text(raw.ticket, 20),
    date: /^\d{4}-\d{2}-\d{2}$/.test(text(raw.date)) ? text(raw.date) : "",
    time: /^\d{1,2}:\d{2}$/.test(text(raw.time)) ? text(raw.time).padStart(5, "0") : "",
    customer: { name: text(c.name, 60), phone: text(c.phone, 20), address: text(c.address, 120), city: text(c.city, 60) },
    items: (Array.isArray(raw.items) ? raw.items : []).slice(0, 30)
      .map(i => ({ qty: Math.max(1, Math.round(num(i?.qty)) || 1), name: text(i?.name, 80), amount: num(i?.amount) }))
      .filter(i => i.name),
    orderTotal: num(raw.total),
  };
}

const UA = "DeucesDeliveryHQ/1.0 (receipt mileage; low volume)";
const wait = ms => new Promise(r => setTimeout(r, ms));

/** Look up a street address: US Census geocoder first (best for small-town streets), then OpenStreetMap.
    Returns {lat, lon} or null. */
export async function geocode(q) {
  if (!q || q.replace(/[^a-z0-9]/gi, "").length < 6) return null;
  try {
    const url = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=" + encodeURIComponent(q);
    const res = await fetch(url, { headers: { "user-agent": UA } });
    const hit = res.ok ? (await res.json())?.result?.addressMatches?.[0]?.coordinates : null;
    if (hit) return { lat: +hit.y, lon: +hit.x };
  } catch { /* try OpenStreetMap */ }
  const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=" + encodeURIComponent(q);
  const res = await fetch(url, { headers: { "user-agent": UA, "accept-language": "en" } });
  if (!res.ok) return null;
  const [hit] = await res.json();
  return hit ? { lat: +hit.lat, lon: +hit.lon } : null;
}

/** Driving miles between two points (OSRM). Falls back to straight-line x 1.25 marked as an estimate. */
export async function drivingMiles(a, b) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`;
    const res = await fetch(url, { headers: { "user-agent": UA } });
    const data = res.ok ? await res.json() : null;
    const m = data?.routes?.[0]?.distance;
    if (m) return { miles: Math.round((m / 1609.344) * 10) / 10, source: "route" };
  } catch { /* fall through to the estimate */ }
  const R = 3958.8, rad = d => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return { miles: Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.25 * 10) / 10, source: "estimate" };
}

/** Miles from the restaurant to the customer. Restaurant spots are cached in KV; customer addresses never are. */
export async function tripMiles(draft, kv) {
  const r = draft.restaurant, c = draft.customer;
  const state = r.state || "NC";
  const pickupQ = [r.address, r.city, `${state} ${r.zip}`.trim()].filter(Boolean).join(", ");
  const dropQ = [c.address, c.city || r.city, state].filter(Boolean).join(", ");
  if (!c.address) return { miles: null, source: "none", note: "No customer address found on the receipt." };

  const cacheKey = "geo:" + pickupQ.toLowerCase();
  let pickup = kv ? await kv.get(cacheKey, "json") : null;
  if (!pickup) {
    pickup = await geocode(pickupQ);
    if (pickup && kv) await kv.put(cacheKey, JSON.stringify(pickup));
    await wait(1100); // if OpenStreetMap was the fallback, it asks for at most one lookup per second
  }
  if (!pickup) return { miles: null, source: "none", note: "Could not find the restaurant address on the map." };
  const drop = await geocode(dropQ);
  if (!drop) return { miles: null, source: "none", note: "Could not find the customer address on the map." };
  return drivingMiles(pickup, drop);
}
