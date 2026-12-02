/* Deuce's Delivery — page behavior
   ─────────────────────────────────────────────
   EDIT THESE BEFORE GOING LIVE: the business phone number. */
const CONFIG = {
  phone: "6452014820", // digits only, e.g. "9105551234"  (empty = placeholder mode)
  phoneDisplay: "(645) 201-4820", // e.g. "(910) 555-1234"
  siteUrl: "https://deucelotto448.github.io/deuces-delivery/", // site QR link (live GitHub Pages)
};

/* Partner rates from the Deuce's rate card (single source for the page) */
const TIERS = [
  { max: 3,  price: 6,  en: "Up to 3 miles",   es: "Hasta 3 millas",   short: "≤3" },
  { max: 5,  price: 7,  en: "Over 3–5 miles",  es: "Más de 3–5 millas", short: "3–5" },
  { max: 7,  price: 9,  en: "Over 5–7 miles",  es: "Más de 5–7 millas", short: "5–7" },
  { max: 10, price: 12, en: "Over 7–10 miles", es: "Más de 7–10 millas", short: "7–10" },
  { max: Infinity, price: null, en: "Over 10 miles · custom quote", es: "Más de 10 millas · cotización", short: "10+" },
];
const STOP_FROM = 5, HOUR_FROM = 100, MAX_MI = 12;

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
  renderTiers(); updateMeter(false);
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
let stops = 0, hours = 0, shown = 6, lastTier = -1;

(function ticks() {
  const g = $("#gTicks"), NS = "http://www.w3.org/2000/svg";
  for (let m = 0; m <= MAX_MI; m++) {
    const a = Math.PI - (m / MAX_MI) * Math.PI, major = [0, 3, 5, 7, 10, 12].includes(m);
    const r1 = 136, r2 = major ? 118 : 126;
    const l = document.createElementNS(NS, "line");
    l.setAttribute("x1", 200 + r1 * Math.cos(a)); l.setAttribute("y1", 210 - r1 * Math.sin(a));
    l.setAttribute("x2", 200 + r2 * Math.cos(a)); l.setAttribute("y2", 210 - r2 * Math.sin(a));
    l.setAttribute("class", "g-tick" + (major ? " major" : ""));
    g.appendChild(l);
    if (major) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", 200 + 102 * Math.cos(a)); t.setAttribute("y", 214 - 102 * Math.sin(a));
      t.setAttribute("class", "g-lab"); t.textContent = m === 12 ? "10+" : m;
      g.appendChild(t);
    }
  }
  fill.style.strokeDasharray = ARC;
})();

function tierIndex(mi) { return TIERS.findIndex(t => mi <= t.max); }

function renderTiers() {
  const wrap = $("#tiers");
  wrap.innerHTML = TIERS.map((t, i) =>
    `<button type="button" class="tier" role="listitem" data-i="${i}"><b>${t.price ? "$" + t.price : "Quote"}</b><small>${t.short} mi</small></button>`).join("");
  wrap.onclick = e => {
    const b = e.target.closest(".tier"); if (!b) return;
    const i = +b.dataset.i;
    miles.value = i === 0 ? 2.5 : i === 4 ? 11 : (TIERS[i - 1].max + TIERS[i].max) / 2;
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
  [3, 5, 7, 10].forEach(m => {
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
  $("#milesOut").textContent = (mi >= MAX_MI ? "12+" : mi) + " mi";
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
    if (lastTier === 4 || !animate) { cancelAnimationFrame(countRaf); shown = t.price; price.textContent = "$" + t.price; }
    else countTo(t.price);
    total.textContent = "$" + (t.price + stops * STOP_FROM + hours * HOUR_FROM).toFixed(2);
  }
  if (trip) {
    const est = t.price == null ? null : t.price + stops * STOP_FROM + hours * HOUR_FROM;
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
