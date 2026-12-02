/* POST /api/hq/read — { image: "data:image/jpeg;base64,..." } -> receipt fields + miles + fee.
   Nothing is saved here: the owner checks the fields, then saves with POST /api/hq/deliveries.
   The photo itself is never stored. */
import { json } from "../../../lib/http.js";
import { RECEIPT_PROMPT, parseReceipt, tripMiles } from "../../../lib/receipt.js";
import { feeFor } from "../../../lib/rates.js";

const DEFAULT_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
const MAX_IMAGE = 4_000_000; // characters of base64, about 3 MB of photo

export async function onRequestPost({ request, env }) {
  if (!env.AI) return json({ error: "The receipt reader is not connected: add the AI binding in Cloudflare. You can still type the fields in." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Send the photo as JSON." }, 400); }
  const image = String(body?.image || "");
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image)) return json({ error: "That file is not a photo." }, 400);
  if (image.length > MAX_IMAGE) return json({ error: "Photo is too large." }, 413);

  let reply;
  try {
    const out = await env.AI.run(env.AI_MODEL || DEFAULT_MODEL, {
      messages: [{ role: "user", content: [
        { type: "text", text: RECEIPT_PROMPT },
        { type: "image_url", image_url: { url: image } },
      ] }],
      max_tokens: 1200,
      temperature: 0,
    });
    reply = out?.response ?? out;
  } catch (e) {
    return json({ error: "The receipt reader failed: " + (e?.message || "unknown error") + ". You can type the fields in." }, 502);
  }

  let draft;
  try { draft = parseReceipt(reply); }
  catch (e) { return json({ error: e.message + " Try a sharper photo, or type the fields in." }, 422); }

  let trip;
  try { trip = await tripMiles(draft, env.DELIVERIES); }
  catch { trip = { miles: null, source: "none", note: "Map lookup failed. Enter the miles." }; }

  return json({ draft: { ...draft, miles: trip.miles, milesSource: trip.source, milesNote: trip.note || "", fee: feeFor(trip.miles) } });
}
