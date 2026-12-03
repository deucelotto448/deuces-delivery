/* Deuce's Delivery — page behavior
   ─────────────────────────────────────────────
   EDIT THESE BEFORE GOING LIVE: the business phone number. */
const CONFIG = {
  phone: "6452014820", // digits only, e.g. "9105551234"  (empty = placeholder mode)
  phoneDisplay: "(645) 201-4820", // e.g. "(910) 555-1234"
  siteUrl: "https://deuces-delivery.deucesdeliveries.workers.dev/", // site QR link (live Cloudflare site)
};

/* Delivery rates for restaurants and customers (the page's single source).
   HQ invoices use lib/rates.js: change both together. */
const TIERS = [
  { max: 5,  price: 6,  en: "Up to 5 miles",    es: "Hasta 5 millas",     short: "≤5" },
  { max: 10, price: 10, en: "Over 5–10 miles",  es: "Más de 5–10 millas",  short: "5–10" },
  { max: 20, price: 18, en: "Over 10–20 miles", es: "Más de 10–20 millas", short: "10–20" },
  { max: Infinity, price: null, en: "Over 20 miles · custom quote", es: "Más de 20 millas · cotización", short: "20+" },
];
const STOP_FROM = 5, HOUR_FROM = 100, CATER_FEE = 11, MAX_MI = 22, QUOTE = TIERS.length - 1;
/* What the big apps charge restaurants, from their published pricing (Dec 2026). Same as APPS in lib/rates.js. */
const APPS = { doordash: { low: 0.15, high: 0.30, service: 0.15 }, ezcater: { rate: 0.15, card: 0.0299 } };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let lang = localStorage.getItem("deuce-lang") || "en";

/* ---------- icons ---------- */
window.lucide && lucide.createIcons();

/* ---------- phone links ---------- */
(function phone() {
  const has = CONFIG.phone.replace(/\D/g, "").length >= 10;
  $$(".js-call").forEach(a => { a.href = has ? `tel:+1${CONFIG.phone}` : "#contact"; });
  $$(".js-text").forEach(a => { a.href = has ? `sms:+1${CONFIG.phone}` : "#contact"; });
  $$(".js-phone-text").forEach(s => {
    if (has) { s.removeAttribute("data-en"); s.removeAttribute("data-es"); s.textContent = CONFIG.phoneDisplay || CONFIG.phone; }
    else { s.dataset.en = "Call Deuce"; s.dataset.es = "Llama a Deuce"; }
  });
})();

/* ---------- nav QR: scan to call or text Deuce ---------- */
(function qrPopup() {
  const dlg = $("#qrDlg"), btn = $("#qrBtn"), box = $("#qrCode"), title = $("#qrTitle");
  const digits = CONFIG.phone.replace(/\D/g, "");
  if (!dlg || !btn) return;
  if (digits.length < 10) { btn.hidden = true; return; }
  let mode = "tel";
  const label = { tel: { en: "Call Deuce", es: "Llama a Deuce" }, site: { en: "Visit our site", es: "Visita el sitio" } };
  const siteUrl = CONFIG.siteUrl || location.origin + location.pathname;
  const qrData = { tel: `tel:+1${digits}`, site: siteUrl };

  function draw() {
    title.dataset.en = label[mode].en; title.dataset.es = label[mode].es; title.textContent = label[mode][lang];
    $$(".qr-mode button", dlg).forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    const shown = mode === "tel" ? (CONFIG.phoneDisplay || digits) : siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
    box.setAttribute("aria-label", `QR code: ${label[mode].en}, ${shown}`);
    $("#qrNum").hidden = mode !== "tel";
    const url = $("#qrUrl"); url.hidden = mode === "tel"; url.textContent = shown;
    if (!window.qrcode) { box.innerHTML = `<p class="qr-miss">${CONFIG.phoneDisplay || digits}</p>`; return; }
    const q = qrcode(0, "M");
    q.addData(qrData[mode]); q.make();
    box.innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    if (!reduce) { box.classList.toggle("pop", false); void box.offsetWidth; box.classList.toggle("pop", true); }
  }
  const close = () => dlg.open && dlg.close();
  btn.addEventListener("click", () => {
    draw();
    dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", "");
    window.__lenis && window.__lenis.stop();
  });
  dlg.addEventListener("close", () => { window.__lenis && window.__lenis.start(); btn.focus(); });
  $("#qrClose").addEventListener("click", close);
  dlg.addEventListener("click", e => {          // tap outside the card closes it
    if (e.target !== dlg) return;               // clicks on the buttons inside never close it
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
  $$(".qr-mode button", dlg).forEach(b => b.addEventListener("click", () => { mode = b.dataset.mode; draw(); }));
})();

/* ---------- language ---------- */
function applyLang() {
  document.documentElement.lang = lang;
  $$("[data-en]").forEach(el => { const t = el.dataset[lang]; if (t != null) el.textContent = t; });
  const btn = $("#langBtn");
  btn.children[0].classList.toggle("on", lang === "en");
  btn.children[1].classList.toggle("on", lang === "es");
  btn.setAttribute("aria-label", lang === "en" ? "Cambiar a español" : "Switch to English");
  renderTiers(); updateMeter(false); renderLive(); renderCompare();
}
$("#langBtn").addEventListener("click", () => {
  lang = lang === "en" ? "es" : "en";
  localStorage.setItem("deuce-lang", lang);
  applyLang();
});

/* ---------- rate meter ---------- */
const miles = $("#miles"), price = $("#price"), priceSub = $("#priceSub");
const fill = $("#gFill"), needle = $("#gNeedle"), total = $("#total");
const ARC = Math.PI * 160;
let stops = 0, hours = 0, cater = false, shown = 6, lastTier = -1;

(function ticks() {
  const g = $("#gTicks"), NS = "http://www.w3.org/2000/svg";
  for (let m = 0; m <= MAX_MI; m++) {
    const a = Math.PI - (m / MAX_MI) * Math.PI, major = [0, 5, 10, 15, 20].includes(m);
    const r1 = 136, r2 = major ? 118 : 126;
    const l = document.createElementNS(NS, "line");
    l.setAttribute("x1", 200 + r1 * Math.cos(a)); l.setAttribute("y1", 210 - r1 * Math.sin(a));
    l.setAttribute("x2", 200 + r2 * Math.cos(a)); l.setAttribute("y2", 210 - r2 * Math.sin(a));
    l.setAttribute("class", "g-tick" + (major ? " major" : ""));
    g.appendChild(l);
    if (major) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", 200 + 102 * Math.cos(a)); t.setAttribute("y", 214 - 102 * Math.sin(a));
      t.setAttribute("class", "g-lab"); t.textContent = m;
      g.appendChild(t);
    }
  }
  fill.style.strokeDasharray = ARC;
})();

function tierIndex(mi) { return TIERS.findIndex(t => mi <= t.max); }

function renderTiers() {
  const row = t => `<tr><th>${t[lang]}</th><td>${t.price ? "$" + t.price : (lang === "en" ? "Quote" : "Cotizar")}</td></tr>`;
  $$(".js-rs-rows").forEach(tb => { tb.innerHTML = TIERS.map(row).join(""); });
  const wrap = $("#tiers");
  wrap.innerHTML = TIERS.map((t, i) =>
    `<button type="button" class="tier" role="listitem" data-i="${i}"><b>${t.price ? "$" + t.price : "Quote"}</b><small>${t.short} mi</small></button>`).join("");
  wrap.onclick = e => {
    const b = e.target.closest(".tier"); if (!b) return;
    const i = +b.dataset.i;
    miles.value = i === 0 ? 3 : i === QUOTE ? 21 : (TIERS[i - 1].max + TIERS[i].max) / 2;
    updateMeter(true);
  };
}

let countRaf = 0;
function countTo(target) {
  cancelAnimationFrame(countRaf);            // a newer move always wins
  if (reduce) { shown = target; price.textContent = "$" + target; return; }
  const from = shown, t0 = performance.now(), d = 380;
  (function step(now) {
    const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 3);
    shown = Math.round(from + (target - from) * e);
    price.textContent = "$" + shown;
    if (k < 1) countRaf = requestAnimationFrame(step);
  })(t0);
}

/* ---------- trip view: car drives the miles, pin shows the estimate ---------- */
const trip = (function () {
  const road = $("#tripRoad"); if (!road) return null;
  const NS = "http://www.w3.org/2000/svg", VW = 360, VH = 174, VY = -34, L = road.getTotalLength();
  const done = $("#tripDone"), mask = $("#tripMaskPath"), car = $("#tripCar"), pin = $("#tripB");
  const tag = $("#tripTag"), tagMi = $("#tripMi"), tagPrice = $("#tripPrice");
  const pt = f => road.getPointAtLength(L * Math.max(0, Math.min(1, f)));
  done.style.strokeDasharray = L; mask.style.strokeDasharray = L;

  // Tier break markers along the road
  const marks = $("#tripMarks");
  [5, 10, 20].forEach(m => {
    const p = pt(m / MAX_MI);
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", p.x); c.setAttribute("cy", p.y); c.setAttribute("r", 3.2); c.setAttribute("class", "trip-mark");
    c.dataset.m = m; marks.appendChild(c);
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", p.x); t.setAttribute("y", p.y + 20); t.setAttribute("class", "trip-mlab"); t.textContent = m;
    marks.appendChild(t);
  });
  const markEls = $$(".trip-mark", marks);

  let cur = 0, target = 0, raf = 0, seen = false;
  function placeCar(f) {
    const p = pt(f), len = L * f;
    car.setAttribute("transform", `translate(${p.x} ${p.y})`);
    done.style.strokeDashoffset = L - len;
    mask.style.strokeDashoffset = L - len;
    markEls.forEach(c => c.classList.toggle("on", +c.dataset.m / MAX_MI <= f + 1e-6));
  }
  function placePin(f) {
    const p = pt(f);
    pin.style.transform = `translate(${p.x}px, ${p.y}px)`;
    tag.style.left = (Math.max(52, Math.min(VW - 52, p.x)) / VW) * 100 + "%";
    tag.style.top = ((p.y - 44 - VY) / VH) * 100 + "%";
  }
  function drive() {
    cancelAnimationFrame(raf);                  // a newer move always wins
    if (reduce) { cur = target; placeCar(cur); return; }
    const from = cur, d = 320 + Math.abs(target - from) * 1100, t0 = performance.now();
    (function step(now) {
      const k = Math.min(1, (now - t0) / d), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      cur = from + (target - from) * e; placeCar(cur);
      if (k < 1) raf = requestAnimationFrame(step);
    })(t0);
  }
  placeCar(0);
  new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return;
    seen = true; o.disconnect(); drive();
  }, { threshold: 0.5 }).observe($("#trip"));

  return function update(mi, miText, priceText, animate, tierChanged) {
    target = Math.min(mi, MAX_MI) / MAX_MI;
    placePin(target);
    tagMi.textContent = miText; tagPrice.textContent = priceText;
    if (tierChanged && animate && !reduce) { tag.classList.toggle("bump", false); void tag.offsetWidth; tag.classList.toggle("bump", true); }
    if (!seen) return;
    if (animate) drive(); else { cancelAnimationFrame(raf); cur = target; placeCar(cur); }
  };
})();

function updateMeter(animate = true) {
  const mi = +miles.value, i = tierIndex(mi), t = TIERS[i];
  $("#milesOut").textContent = (mi > 20 ? "20+" : mi) + " mi";
  miles.style.setProperty("--p", ((mi - 0.5) / (MAX_MI - 0.5)) * 100 + "%");
  const frac = Math.min(mi, MAX_MI) / MAX_MI;
  needle.style.transform = `rotate(${-90 + frac * 180}deg)`;
  needle.style.transition = animate && !reduce ? "transform .45s cubic-bezier(.3,1.5,.5,1)" : "none";
  fill.style.strokeDashoffset = ARC * (1 - frac);
  fill.style.transition = needle.style.transition.replace("transform", "stroke-dashoffset");
  priceSub.textContent = t[lang];
  $$(".tier").forEach((b, j) => b.classList.toggle("on", j === i));

  if (t.price == null) {
    cancelAnimationFrame(countRaf);
    price.classList.add("quote");
    price.textContent = lang === "en" ? "Custom quote" : "Cotización";
    total.textContent = lang === "en" ? "Let's talk" : "Hablemos";
  } else {
    price.classList.remove("quote");
    if (lastTier === QUOTE || !animate) { cancelAnimationFrame(countRaf); shown = t.price; price.textContent = "$" + t.price; }
    else countTo(t.price);
    total.textContent = "$" + (t.price + stops * STOP_FROM + hours * HOUR_FROM + (cater ? CATER_FEE : 0)).toFixed(2);
  }
  if (trip) {
    const est = t.price == null ? null : t.price + stops * STOP_FROM + hours * HOUR_FROM + (cater ? CATER_FEE : 0);
    trip(mi, $("#milesOut").textContent, est == null ? (lang === "en" ? "Quote" : "Cotizar") : "$" + (est % 1 ? est.toFixed(2) : est),
      animate, i !== lastTier);
  }
  if (animate && i !== lastTier && !reduce) { price.classList.remove("bump"); void price.offsetWidth; price.classList.add("bump"); }
  lastTier = i;
}
miles.addEventListener("input", () => updateMeter(true));
$$("[data-step]").forEach(b => b.addEventListener("click", () => {
  stops = Math.max(0, Math.min(9, stops + +b.dataset.step)); $("#stops").textContent = stops; updateMeter(false);
}));
$$("[data-hr]").forEach(b => b.addEventListener("click", () => {
  hours = Math.max(0, Math.min(12, hours + +b.dataset.hr)); $("#hours").textContent = hours + " h"; updateMeter(false);
}));
function flip(btn, on) { btn.setAttribute("aria-checked", on); btn.classList.toggle("on", on); }
$("#cater")?.addEventListener("click", e => { cater = !cater; flip(e.currentTarget, cater); updateMeter(false); });

/* ---------- compare: what an order really costs, apps vs Deuce ----------
   An app order is charged twice: a commission taken from the restaurant AND a service fee
   charged to the customer (plus a delivery fee and menu markups, which we don't count). */
var cmp = { order: 38, mi: 3, cater: false };
function renderCompare() {
  if (!$("#compare")) return;
  const es = lang === "es", m2 = n => "$" + n.toFixed(2).replace(/\.00$/, "");
  const deuce = TIERS[tierIndex(cmp.mi)].price + (cmp.cater ? CATER_FEE : 0);
  let name, lo, hi, lines;
  if (cmp.cater) {
    lo = hi = cmp.order * (APPS.ezcater.rate + APPS.ezcater.card); name = "ezCater";
    lines = [es ? `El restaurante pierde ${m2(lo)} (15% + 2.99%)` : `Restaurant gives up ${m2(lo)} (15% + 2.99%)`];
  } else {
    const svc = cmp.order * APPS.doordash.service, cLo = cmp.order * APPS.doordash.low, cHi = cmp.order * APPS.doordash.high;
    lo = cLo + svc; hi = cHi + svc; name = "DoorDash";
    lines = [es ? `El restaurante pierde ${m2(cLo)}–${m2(cHi)} (15–30%)` : `Restaurant gives up ${m2(cLo)}–${m2(cHi)} (15–30%)`,
             es ? `El cliente paga ~${m2(svc)} de cargo de servicio (15%)` : `Customer pays ~${m2(svc)} service fee (15%)`];
  }
  $("#cmpOrderOut").textContent = "$" + cmp.order;
  $("#cmpOrder").style.setProperty("--p", ((cmp.order - 10) / 590) * 100 + "%");
  $("#cmpThemName").textContent = name;
  $("#cmpThem").textContent = lo === hi ? m2(lo) : `${m2(lo)}–${m2(hi)}`;
  $("#cmpThemSplit").innerHTML = lines.map(l => `<li>${l}</li>`).join("");
  $("#cmpUs").textContent = m2(deuce);
  const save = lo - deuce;
  $("#cmpSave").textContent = save > 0
    ? (lo === hi
        ? (es ? `Deuce le ahorra ${m2(save)} a este pedido.` : `Deuce saves this order ${m2(save)}.`)
        : (es ? `Deuce le ahorra a este pedido de ${m2(save)} a ${m2(hi - deuce)}.` : `Deuce saves this order ${m2(save)} to ${m2(hi - deuce)}.`))
    : (es ? "Casi igual en pedidos chicos, pero la app aún cobra envío y precios inflados encima."
          : "Close on small orders, but the app still adds a delivery fee and marked-up menu prices on top.");
}
$("#cmpOrder")?.addEventListener("input", e => { cmp.order = +e.target.value; renderCompare(); });
$$("#cmpMi button").forEach(b => b.addEventListener("click", () => {
  cmp.mi = +b.dataset.mi;
  $$("#cmpMi button").forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); });
  renderCompare();
}));
$("#cmpCater")?.addEventListener("click", e => {
  cmp.cater = !cmp.cater; flip(e.currentTarget, cmp.cater);
  if (cmp.cater && cmp.order < 150) { cmp.order = 360; $("#cmpOrder").value = 360; }
  renderCompare();
});

/* ---------- live log: completed deliveries from HQ (public fields only) ---------- */
var liveRows = null;
function ago(iso) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  const es = lang === "es";
  if (m < 1) return es ? "ahora" : "just now";
  if (m < 60) return es ? `hace ${m} min` : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return es ? `hace ${h} h` : `${h} hr ago`;
  return new Date(iso).toLocaleDateString(es ? "es" : "en", { month: "short", day: "numeric" });
}
function renderLive() {
  const sec = $("#live"); if (!sec || !liveRows) return;
  sec.hidden = liveRows.length === 0;
  const week = liveRows.filter(d => Date.now() - Date.parse(d.t) < 7 * 864e5).length;
  $("#liveSub").textContent = lang === "es"
    ? `${week} ${week === 1 ? "entrega completada" : "entregas completadas"} esta semana. Viajes reales, registrados por Deuce.`
    : `${week} ${week === 1 ? "delivery" : "deliveries"} completed this week. Real runs, logged by Deuce.`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  $("#liveList").innerHTML = liveRows.slice(0, 8).map(d => `<li class="live-item">
    <i data-lucide="package-check"></i>
    <div><b>${esc(d.r)}</b><span><i data-lucide="arrow-right"></i>${esc(d.c)}</span></div>
    <span class="live-mi">${d.mi} mi</span><time datetime="${esc(d.t)}">${ago(d.t)}</time></li>`).join("");
  window.lucide && lucide.createIcons();
}
async function loadLive() {
  try {
    const res = await fetch("api/deliveries", { headers: { accept: "application/json" } });
    if (!res.ok) return;                       // no backend here (e.g. a plain file host): keep the section hidden
    liveRows = (await res.json()).deliveries || [];
    renderLive();
  } catch { /* offline: leave as is */ }
}
loadLive();
setInterval(() => { if (!document.hidden) loadLive(); }, 60000);

applyLang();

/* ---------- reveal on scroll ---------- */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
}), { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
$$(".reveal").forEach((el, i) => { el.style.transitionDelay = (i % 4) * 70 + "ms"; io.observe(el); });

/* ---------- nav + phone call bar ---------- */
const nav = $("#nav"), callbar = $(".callbar");
let ticking = false;
addEventListener("scroll", () => {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => {
    const y = scrollY;
    nav.classList.toggle("solid", y > 30);
    callbar.classList.toggle("show", y > innerHeight * 0.7 && y < document.body.scrollHeight - innerHeight * 1.6);
    ticking = false;
  });
}, { passive: true });

/* ---------- service card spotlight + tilt ---------- */
if (matchMedia("(hover:hover)").matches && !reduce) {
  $$(".tilt").forEach(card => {
    card.addEventListener("pointermove", e => {
      const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", x * 100 + "%"); card.style.setProperty("--my", y * 100 + "%");
      card.style.transform = `perspective(800px) rotateX(${(0.5 - y) * 8}deg) rotateY(${(x - 0.5) * 10}deg) translateY(-4px)`;
    });
    card.addEventListener("pointerleave", () => { card.style.transform = ""; });
  });
}

/* ---------- hero ember sparks (paused when off-screen) ---------- */
(function sparks() {
  const c = $("#sparks"); if (!c || reduce) return;
  const ctx = c.getContext("2d"); let w, h, dpr, parts = [], run = true, raf;
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2); w = c.offsetWidth; h = c.offsetHeight;
    c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(70, w / 18));
    parts = Array.from({ length: n }, () => spawn(true));
  }
  function spawn(any) {
    return { x: Math.random() * w, y: any ? Math.random() * h : h + 10, r: Math.random() * 1.8 + .4,
      vy: -(Math.random() * .6 + .2), vx: Math.random() * .5 + .1, a: Math.random() * .7 + .2 };
  }
  function frame() {
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy;
      if (p.y < -10 || p.x > w + 10) Object.assign(p, spawn(false), { x: Math.random() * w * .8 });
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7);
      ctx.fillStyle = `rgba(255,${60 + p.r * 40 | 0},70,${p.a})`; ctx.shadowBlur = 8; ctx.shadowColor = "#ff1a2b"; ctx.fill();
    }
    if (run) raf = requestAnimationFrame(frame);
  }
  new IntersectionObserver(([e]) => { run = e.isIntersecting; if (run) { cancelAnimationFrame(raf); frame(); } }).observe(c);
  addEventListener("resize", size); size(); frame();
})();

$("#yr").textContent = new Date().getFullYear();

/* ---------- GSAP: hero intro + delivery route (progressive enhancement) ---------- */
function setupMotion() {
  const route = $("#route"), steps = $$(".step");
  const setProg = p => {
    route.style.setProperty("--prog", p.toFixed(4));
    const lit = Math.round(p * (steps.length - 1) + .001);
    steps.forEach((s, i) => s.classList.toggle("lit", i <= lit && p > 0.01));
  };

  if (!window.gsap || !window.ScrollTrigger || reduce) {
    // Fallback: light steps as they enter
    setProg(1); return;
  }
  gsap.registerPlugin(ScrollTrigger);

  // Smooth scroll (Lenis) synced with ScrollTrigger
  if (window.Lenis) {
    const lenis = new Lenis({ lerp: 0.12, smoothWheel: true });
    window.__lenis = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
      const id = a.getAttribute("href"); if (id.length < 2) return;
      const t = $(id); if (!t) return; e.preventDefault(); lenis.scrollTo(t, { offset: -70 });
    }));
  }

  // Hero title: lines punch in from the side like a car pulling up
  gsap.from(".hero-title .line", { xPercent: -18, opacity: 0, skewX: -12, duration: .9, ease: "expo.out", stagger: .12, delay: .1 });
  gsap.from(".hero-badge", { scale: .7, opacity: 0, rotate: -25, duration: 1.3, ease: "expo.out", delay: .25 });

  // Route: the Deuce badge drives across the six steps as you scroll
  ScrollTrigger.create({
    trigger: route, start: "top 75%", end: "bottom 55%", scrub: .6,
    onUpdate: s => setProg(s.progress),
  });

  // CTA title words slam in
  gsap.from(".cta-title span", { scrollTrigger: { trigger: ".cta", start: "top 70%" }, y: 60, opacity: 0, skewX: -10, stagger: .12, duration: .8, ease: "back.out(1.6)" });
}
// Scripts are deferred in order, so GSAP is ready here when it loaded
setupMotion();
