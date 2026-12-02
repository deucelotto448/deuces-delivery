/* Deuce's HQ — owner-only: snap a receipt, check it, save, invoice, log. */
import { feeFor, STOP_FEE } from "./lib/rates.js";

const BIZ = { name: "Deuce's Delivery", phone: "(645) 201-4820", city: "Wilmington, NC" }; // keep in step with app.js CONFIG
const $ = (s, r = document) => r.querySelector(s);
const PASS_KEY = "deuce-hq";
let pass = localStorage.getItem(PASS_KEY) || "";
let draft = null, rows = [];

const money = n => "$" + (Number(n) || 0).toFixed(2).replace(/\.00$/, "");
const money2 = n => "$" + (Number(n) || 0).toFixed(2);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const when = iso => new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const icons = () => window.lucide && lucide.createIcons();

async function api(path, opts = {}) {
  const res = await fetch("api/hq/" + path, {
    ...opts,
    headers: { "content-type": "application/json", authorization: "Bearer " + pass, ...(opts.headers || {}) },
  });
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON: not on Cloudflare */ }
  if (res.status === 401) lock("Wrong passcode.");
  if (!res.ok) throw new Error(data.error || (res.status === 404 ? "HQ needs the Cloudflare backend (see README)." : "Something went wrong (" + res.status + ")."));
  return data;
}

/* ---------- lock / unlock ---------- */
function lock(msg = "") {
  pass = ""; localStorage.removeItem(PASS_KEY);
  $("#app").hidden = true; $("#lockBtn").hidden = true; $("#gate").hidden = false;
  $("#gateMsg").textContent = msg; $("#pass").value = ""; $("#pass").focus();
}
async function unlock() {
  await api("check");
  localStorage.setItem(PASS_KEY, pass);
  $("#gate").hidden = true; $("#app").hidden = false; $("#lockBtn").hidden = false;
  loadLog();
}
$("#gateForm").addEventListener("submit", async e => {
  e.preventDefault();
  pass = $("#pass").value.trim();
  $("#gateMsg").textContent = "Checking…";
  try { await unlock(); $("#gateMsg").textContent = ""; } catch (err) { $("#gateMsg").textContent = err.message; }
});
$("#lockBtn").addEventListener("click", () => lock());
if (pass) unlock().catch(err => lock(err.message));

/* ---------- photo: shrink on the phone before sending ---------- */
async function shrink(file, max = 1600) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close && bmp.close();
  return c.toDataURL("image/jpeg", 0.85);
}

async function onPhoto(e) {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  const status = $("#snapStatus"), msg = $("#snapMsg");
  status.hidden = false; msg.className = "busy"; msg.textContent = "Reading receipt…";
  $("#invoice").hidden = true;
  let image;
  try { image = await shrink(file); } catch { msg.className = "err"; msg.textContent = "Could not open that photo."; return; }
  $("#snapPreview").src = image;
  try {
    const { draft: d } = await api("read", { method: "POST", body: JSON.stringify({ image }) });
    msg.className = "ok";
    msg.textContent = d.miles == null ? "Read it. Add the miles below, then save." : `Read it: ${d.miles} mi. Check the fields, then save.`;
    openForm(d);
  } catch (err) {
    msg.className = "err"; msg.textContent = err.message;
    openForm(null);
  }
}
$("#snapCam").addEventListener("change", onPhoto);
$("#snapFile").addEventListener("change", onPhoto);
$("#manualBtn").addEventListener("click", () => { $("#snapStatus").hidden = true; $("#invoice").hidden = true; openForm(null); });

/* ---------- check + save form ---------- */
const form = $("#dForm"), F = n => form.elements[n];
const localNow = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function openForm(d) {
  draft = d || { restaurant: {}, customer: {}, items: [] };
  const r = draft.restaurant || {}, c = draft.customer || {};
  form.reset();
  Object.entries({
    r_name: r.name, r_phone: r.phone, r_address: r.address, r_city: r.city, r_state: r.state || "NC", r_zip: r.zip,
    c_name: c.name, c_phone: c.phone, c_address: c.address, c_city: c.city,
    orderNo: draft.orderNo, ticket: draft.ticket, date: draft.date, time: draft.time,
    orderTotal: draft.orderTotal || "", miles: draft.miles ?? "", extraStops: 0, completedAt: localNow(),
  }).forEach(([k, v]) => { F(k).value = v ?? ""; });
  F("miles").dataset.source = draft.miles == null ? "manual" : draft.milesSource;
  $("#items").innerHTML = (draft.items || []).map(i => `<li><span>${i.qty} × ${esc(i.name)}</span><b>${money2(i.amount)}</b></li>`).join("");
  $("#milesNote").textContent = draft.milesNote || "";
  $("#formMsg").textContent = "";
  updateFee();
  form.hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "start" });
  (r.name ? F("miles") : F("r_name")).focus({ preventScroll: true });
}

function updateFee() {
  const raw = F("miles").value.trim(), mi = raw === "" ? null : parseFloat(raw);
  const src = F("miles").dataset.source;
  $("#milesSrc").textContent = src === "route" ? "· driving route" : src === "estimate" ? "· estimate" : "";
  const fee = feeFor(mi), over = mi != null && fee == null;
  $("#customWrap").hidden = !over;
  const stops = Math.max(0, parseInt(F("extraStops").value) || 0);
  const base = over ? parseFloat(F("customFee").value) || 0 : fee || 0;
  const tier = mi == null || isNaN(mi) ? "Add the miles" : over ? "Over 20 mi · custom quote" : mi <= 5 ? "Up to 5 mi" : mi <= 10 ? "5–10 mi" : "10–20 mi";
  $("#feeLabel").textContent = `Delivery fee · ${tier}${stops ? ` + ${stops} stop${stops > 1 ? "s" : ""}` : ""}`;
  $("#feeOut").textContent = money(base + stops * STOP_FEE);
}
F("miles").addEventListener("input", () => { F("miles").dataset.source = "manual"; updateFee(); });
["extraStops", "customFee"].forEach(n => F(n).addEventListener("input", updateFee));
$("#cancelBtn").addEventListener("click", () => { form.hidden = true; $("#snapStatus").hidden = true; });

form.addEventListener("submit", async e => {
  e.preventDefault();
  const v = n => F(n).value.trim();
  const body = {
    restaurant: { name: v("r_name"), phone: v("r_phone"), address: v("r_address"), city: v("r_city"), state: v("r_state"), zip: v("r_zip") },
    customer: { name: v("c_name"), phone: v("c_phone"), address: v("c_address"), city: v("c_city") },
    orderNo: v("orderNo"), ticket: v("ticket"), date: v("date"), time: v("time"),
    items: draft?.items || [], orderTotal: v("orderTotal"),
    miles: v("miles"), milesSource: F("miles").dataset.source, extraStops: v("extraStops"), customFee: v("customFee"),
    completedAt: new Date(v("completedAt")).toISOString(), notes: v("notes"),
  };
  const btn = $("#saveBtn"); btn.disabled = true; $("#formMsg").textContent = "Saving…";
  try {
    const { delivery } = await api("deliveries", { method: "POST", body: JSON.stringify(body) });
    form.hidden = true; $("#snapStatus").hidden = true; $("#formMsg").textContent = "";
    rows.unshift(delivery); renderLog();
    showInvoice(delivery);
  } catch (err) { $("#formMsg").textContent = err.message; }
  finally { btn.disabled = false; }
});

/* ---------- invoice ---------- */
function showInvoice(d) {
  const r = d.restaurant, c = d.customer;
  const tier = d.customQuote ? "Over 20 mi · agreed rate" : d.miles <= 5 ? "Up to 5 mi" : d.miles <= 10 ? "5–10 mi" : "10–20 mi";
  const addr = [r.address, [r.city, [r.state, r.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean);
  const inv = $("#invoice");
  inv.innerHTML = `
    <div class="inv-actions no-print">
      <button type="button" class="btn btn-ghost btn-sm" data-act="back"><i data-lucide="arrow-left"></i> Back</button>
      <button type="button" class="btn btn-sm" data-act="print"><i data-lucide="printer"></i> Print / Save PDF</button>
      <button type="button" class="btn btn-ghost btn-sm danger" data-act="delete"><i data-lucide="trash-2"></i> Delete</button>
    </div>
    <article class="inv-sheet">
      <header class="inv-head">
        <div class="inv-brand"><img src="assets/logo.webp" alt="" width="64" height="64"><div><b>${BIZ.name}</b><span>${BIZ.city} · ${BIZ.phone}</span></div></div>
        <div class="inv-no"><h1>Invoice</h1><span>${esc(d.invoiceNo)}</span><span>${new Date(d.completedAt).toLocaleDateString([], { year: "numeric", month: "long", day: "numeric" })}</span></div>
      </header>
      <div class="inv-parties">
        <div><small>Bill to</small><b>${esc(r.name)}</b>${addr.map(a => `<span>${esc(a)}</span>`).join("")}${r.phone ? `<span>${esc(r.phone)}</span>` : ""}</div>
        <div><small>Delivery</small>
          ${d.orderNo ? `<span>Order # ${esc(d.orderNo)}${d.ticket ? ` · Ticket ${esc(d.ticket)}` : ""}</span>` : ""}
          <span>Delivered ${when(d.completedAt)}</span>
          ${c.address ? `<span>To ${esc(c.address)}${c.city ? ", " + esc(c.city) : ""}</span>` : ""}
          <span>${d.miles} mi${d.milesSource === "route" ? " (driving route)" : ""}</span></div>
      </div>
      <table class="inv-lines">
        <thead><tr><th>Description</th><th class="r">Amount</th></tr></thead>
        <tbody>
          <tr><td>Delivery fee · ${tier}</td><td class="r">${money2(d.fee)}</td></tr>
          ${d.extraStops ? `<tr><td>Additional stops · ${d.extraStops} × ${money2(d.stopFee)}</td><td class="r">${money2(d.extraStops * d.stopFee)}</td></tr>` : ""}
        </tbody>
        <tfoot><tr><td>Total due</td><td class="r">${money2(d.total)}</td></tr></tfoot>
      </table>
      ${d.notes ? `<p class="inv-notes">${esc(d.notes)}</p>` : ""}
      <p class="inv-foot">Flat delivery rate by distance: $6 up to 5 mi · $12 for 5–10 mi · $20 for 10–20 mi. No percentage of your sale. Thank you for delivering local with Deuce's.</p>
    </article>`;
  inv.hidden = false; icons();
  inv.onclick = async e => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "back") inv.hidden = true;
    if (act === "print") print();
    if (act === "delete" && confirm(`Delete invoice ${d.invoiceNo}? It also leaves the public log. This cannot be undone.`)) {
      try {
        await api("deliveries?key=" + encodeURIComponent(d.key), { method: "DELETE" });
        rows = rows.filter(x => x.key !== d.key); renderLog(); inv.hidden = true;
      } catch (err) { alert(err.message); }
    }
  };
  inv.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- log ---------- */
async function loadLog() {
  try { ({ deliveries: rows } = await api("deliveries")); renderLog(); }
  catch (err) { $("#logEmpty").hidden = false; $("#logEmpty").textContent = err.message; }
}
function renderLog() {
  const now = new Date(), day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const week0 = new Date(day0); week0.setDate(day0.getDate() - ((day0.getDay() + 6) % 7)); // Monday
  const sum = (from) => rows.filter(d => new Date(d.completedAt) >= from);
  const today = sum(day0), week = sum(week0);
  const tot = a => money(a.reduce((s, d) => s + d.total, 0));
  $("#stats").innerHTML = [
    ["Today", today.length, tot(today)], ["This week", week.length, tot(week)], ["All logged", rows.length, tot(rows)],
  ].map(([k, n, $$]) => `<div class="stat"><small>${k}</small><b>${n}</b><span>${$$}</span></div>`).join("");
  $("#logEmpty").hidden = rows.length > 0; $("#logEmpty").textContent = "No deliveries logged yet.";
  $("#logBody").innerHTML = rows.map((d, i) => `<tr data-i="${i}" tabindex="0">
    <td>${when(d.completedAt)}</td><td>${esc(d.restaurant.name)}</td><td>${esc(d.customer.city || d.restaurant.city)}</td>
    <td class="r">${d.miles}</td><td class="r">${money(d.total)}</td><td class="mono">${esc(d.invoiceNo)}</td></tr>`).join("");
}
const openRow = e => { const tr = e.target.closest("tr[data-i]"); if (tr) showInvoice(rows[+tr.dataset.i]); };
$("#logBody").addEventListener("click", openRow);
$("#logBody").addEventListener("keydown", e => { if (e.key === "Enter") openRow(e); });
$("#refreshBtn").addEventListener("click", loadLog);

icons();
