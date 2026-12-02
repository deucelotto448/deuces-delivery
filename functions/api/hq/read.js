/* POST /api/hq/read — { image: "data:image/jpeg;base64,..." } -> receipt fields + miles + fee.
   Nothing is saved here: the owner checks the fields, then saves with POST /api/hq/deliveries.
   The photo itself is never stored. */
import { json } from "../../../lib/http.js";
import { RECEIPT_PROMPT, parseReceipt, tripMiles } from "../../../lib/receipt.js";
import { feeFor } from "../../../lib/rates.js";

const PRIMARY = "@cf/meta/llama-4-scout-17b-16e-instruct";  // newer vision model, image as a chat content part
const BACKUP = "@cf/meta/llama-3.2-11b-vision-instruct";    // Cloudflare's documented vision pattern: image as bytes
const MAX_IMAGE = 4_000_000; // characters of base64, about 3 MB of photo

export async function onRequestPost({ request, env }) {
  if (!env.AI) return json({ error: "The receipt reader is not connected: add the AI binding in Cloudflare. You can still type the fields in." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Send the photo as JSON." }, 400); }
  const image = String(body?.image || "");
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image)) return json({ error: "That file is not a photo." }, 400);
  if (image.length > MAX_IMAGE) return json({ error: "Photo is too large." }, 413);

  // Try the main reader, then the backup; keep the first reply that holds receipt fields
  let draft, lastError = "";
  for (const read of [() => readPrimary(env, image), () => readBackup(env, image)]) {
    try { draft = parseReceipt(await read()); if (draft.restaurant.name || draft.customer.address) break; draft = null; lastError = "No receipt fields found."; }
    catch (e) { lastError = e?.message || "unknown error"; }
  }
  if (!draft) return json({ error: `Could not read that receipt (${lastError}). Try a sharper, flatter photo, or type the fields in.` }, 422);

  let trip;
  try { trip = await tripMiles(draft, env.DELIVERIES); }
  catch { trip = { miles: null, source: "none", note: "Map lookup failed. Enter the miles." }; }

  return json({ draft: { ...draft, miles: trip.miles, milesSource: trip.source, milesNote: trip.note || "", fee: feeFor(trip.miles) } });
}

async function readPrimary(env, image) {
  const out = await env.AI.run(env.AI_MODEL || PRIMARY, {
    messages: [{ role: "user", content: [
      { type: "text", text: RECEIPT_PROMPT },
      { type: "image_url", image_url: { url: image } },
    ] }],
    max_tokens: 1200,
    temperature: 0,
  });
  return out?.response ?? out;
}

async function readBackup(env, image) {
  const bin = atob(image.slice(image.indexOf(",") + 1));
  const bytes = new Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ask = () => env.AI.run(BACKUP, { prompt: RECEIPT_PROMPT, image: bytes, max_tokens: 1200, temperature: 0 });
  try { return (await ask())?.response; }
  catch (e) {
    // Meta's license for this model must be accepted once by the account owner (see docs/CLOUDFLARE-SETUP.md)
    if (/agree/i.test(e?.message || "")) throw new Error("backup reader needs its license accepted once in Cloudflare");
    throw e;
  }
}
