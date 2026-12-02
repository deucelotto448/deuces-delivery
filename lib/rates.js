/* Deuce's Delivery — delivery rates by distance (one source for HQ invoices and the server).
   The public page's rate meter (app.js TIERS) shows the same numbers: change both together. */
export const RATES = [
  { max: 5,  price: 6 },   // up to 5 miles
  { max: 10, price: 12 },  // over 5 to 10 miles
  { max: 20, price: 20 },  // over 10 to 20 miles
];
export const STOP_FEE = 5; // each additional stop on the same route

/** Delivery fee in dollars for a trip, or null when over 20 miles (custom quote). */
export function feeFor(miles) {
  if (miles == null || miles === "") return null;
  const mi = Number(miles);
  if (!Number.isFinite(mi) || mi < 0) return null;
  const tier = RATES.find(t => mi <= t.max);
  return tier ? tier.price : null;
}
