/* GET /api/hq/check — the middleware already checked the passcode; this just says so. */
import { json } from "../../../lib/http.js";

export const onRequestGet = ({ env }) => json({ ok: true, reader: Boolean(env.AI) });
