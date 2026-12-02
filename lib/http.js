/* Small helpers shared by the Cloudflare Pages Functions in /functions. */
export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export const text = (v, max = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function num(v) {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/* KV keys sort ascending, so newest-first keys count down from a far-future time. */
export const newestFirstKey = (ms, id) => `d:${String(9_999_999_999_999 - ms).padStart(13, "0")}:${id}`;
