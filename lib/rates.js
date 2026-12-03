/* Deuce's Delivery — ONE rate card for everyone: same price whether a restaurant or a customer books.
   Used by HQ invoices, the server and the printable rate sheet.
   The public page's rate meter (app.js TIERS / ADDONS) shows the same numbers: change both together. */
export const RATES = [
  { max: 5,  price: 6 },   // up to 5 miles
  { max: 10, price: 10 },  // over 5 to 10 miles
  { max: 20, price: 18 },  // over 10 to 20 miles
];                         // over 20 miles: custom quote
export const STOP_FEE = 5;      // each additional stop on the same route
export const CATERING_FEE = 11; // catering / large order handling (trays, 10+ people or $150+ orders), on top of distance
export const HOUR_FEE = 100;    // reserved driver / service block, per hour

/** Delivery fee in dollars for a trip, or null when over 20 miles (custom quote). */
export function feeFor(miles) {
  if (miles == null || miles === "") return null;
  const mi = Number(miles);
  if (!Number.isFinite(mi) || mi < 0) return null;
  const tier = RATES.find(t => mi <= t.max);
  return tier ? tier.price : null;
}

/* What the big apps charge, from their own published pricing (checked December 2026).
   Shown on the site and rate sheet as a comparison: update if they change. */
export const APPS = {
  doordash: { low: 0.15, high: 0.30, service: 0.15, // service: customer fee, ~15% of subtotal on most orders (help.doordash.com)
    note: "DoorDash delivery commission: 15% Basic, 25% Plus, 30% Premier",
    url: "https://merchants.doordash.com/en-us/products" },
  ezcater: { rate: 0.15, card: 0.0299, note: "ezCater marketplace: 15% commission + 2.99% payment fee",
    url: "https://catering.ezcater.com/en/help/selling-fees" },
};
