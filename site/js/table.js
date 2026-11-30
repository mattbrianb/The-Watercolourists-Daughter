// Set the table: one long table running down the page, seen from above. Nothing is pinned;
// you scroll along it. Each painting in stock is unrolled down the table in turn: the new cloth
// sweeps down the screen over the old one with a rippling edge and a rolled bolt riding the seam.
// As the seam passes each place, the plate lifts and flips to the new painting, the napkin folds
// shut and opens in the new print, the glass takes the new tint and the centre platter changes to
// a photograph from the shoot. The room relights with each painting. Scrolling up plays it back.
// Only transform, opacity and clip-path move. Reduced motion: the cloths change without movement.
(() => {
  const root = document.querySelector("[data-lt]");
  if (!root) return;
  const $ = (s, r = root) => r.querySelector(s);
  const table = $("[data-table]");
  const clothsEl = $("[data-cloths]");
  const thingsEl = $("[data-things]");
  const chaptersEl = $("[data-chapters]");
  const dotsEl = $("[data-dots]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const SEED = window.SHOP_SEED || {};
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const bell = (t) => Math.sin(Math.PI * clamp(t));
  const art = (id) => `img/w/${(SEED.details || {})[id] || (SEED.covers || {})[id] || "p21"}-1024.jpg`;
  const print = (id) => ((SEED.details || {})[id] ? `img/w/t-${id}.jpg` : art(id));
  const scene = (id, n) => { const sc = (SEED.scenes || {})[id] || []; return sc.length ? `img/w/${sc[n % sc.length][0]}-560.jpg` : art(id); };
  const COURSES = ["To begin", "To follow", "To finish", "And after that", "And then"];
  const LOOK = {
    "fruit-flora-vintage": { mood: "night", tint: "var(--color-tint-vintage)" },
    "fruit-flora-white": { mood: "day", tint: "var(--color-tint-white)" },
    "apple-lily": { mood: "dusk", tint: "var(--color-tint-lily)" },
  };
  const look = (p) => (p && LOOK[p.id]) || { mood: "night", tint: "var(--color-gold)" };

  // the length of the table, in screens of scrolling
  const LEAD = 0.2;   // bare table before the first cloth
  const ROLL = 1.1;   // one cloth unrolling down the screen
  const STAY = 1.4;   // a painting laid, to look at
  const TAIL = 0.9;   // the set table at the end

  let products = [];
  let layers = [];    // { cloth, bolt, start }
  let places = [];    // { el, y, plate, spin, a, b, napkin, faces }
  let platters = [];  // { el, y, a, b, n, faces }
  let vh = 0, tableH = 0, tableW = 0;
  let key = "";
  let mood = "";

  // ------------------------------------------------------------ build from live stock and the screen size
  function build(force) {
    const T = window.TWD;
    if (!T) return;
    const C = T.content;
    const next = C.products.map((p) => `${p.id}:${p.stock.small}:${p.stock.large}:${p.prices.small}:${p.prices.large}:${p.visible}`).join(",") + `@${innerWidth}x${innerHeight}`;
    if (next === key && !force) return;
    key = next;
    products = C.products.filter((p) => p.visible && Object.keys(p.prices).some((s) => p.prices[s] != null && p.stock[s] !== 0));
    const K = products.length;
    vh = innerHeight;
    tableW = table.offsetWidth;
    const span = LEAD + K * (ROLL + STAY) + TAIL;
    tableH = Math.round((span + 1) * vh);
    table.style.height = `${tableH}px`;

    // the cloths, each as long as the table, stacked in order
    clothsEl.innerHTML = "";
    layers = products.map((p, k) => {
      const cloth = document.createElement("div");
      cloth.className = "lt-cloth";
      cloth.style.backgroundImage = `url("${print(p.id)}")`;
      const bolt = document.createElement("div");
      bolt.className = "lt-bolt";
      bolt.style.backgroundImage = `url("${print(p.id)}")`;
      clothsEl.append(cloth, bolt);
      return { cloth, bolt, start: LEAD + k * (ROLL + STAY) };
    });
    products.forEach((p) => [art(p.id), print(p.id), scene(p.id, 0), scene(p.id, 1)].forEach((src) => { const im = new Image(); im.src = src; }));

    // places down both long sides, a candle or a platter down the middle
    thingsEl.innerHTML = "";
    places = []; platters = [];
    const gap = Math.max(tableW * 0.62, 180);
    let n = 0;
    for (let y = gap * 0.55; y < tableH - gap * 0.4; y += gap, n++) {
      ["left", "right"].forEach((side) => {
        const el = document.createElement("div");
        el.className = `lt-place lt-${side}`;
        el.style.top = `${y}px`;
        el.innerHTML = `<span class="tt-napkin"></span><span class="tt-fork"></span><span class="tt-plate"><span class="tt-spin"><span class="tt-art tt-art-a is-blank"></span><span class="tt-art tt-art-b is-blank"></span></span></span><span class="tt-knife"></span><span class="tt-glass"></span>`;
        thingsEl.append(el);
        places.push({ el, y, plate: el.querySelector(".tt-plate"), spin: el.querySelector(".tt-spin"), a: el.querySelector(".tt-art-a"), b: el.querySelector(".tt-art-b"), napkin: el.querySelector(".tt-napkin"), glass: el.querySelector(".tt-glass"), faces: "", i: places.length });
      });
      const mid = document.createElement("div");
      if (n % 2) {
        mid.className = "lt-mid lt-candles";
        mid.innerHTML = `<span class="tt-candle"><i></i></span><span class="tt-candle"><i></i></span>`;
        mid.style.top = `${y}px`;
        thingsEl.append(mid);
      } else {
        mid.className = "lt-mid lt-platter";
        const first = scene((products[0] || C.products[0]).id, n / 2);
        mid.innerHTML = `<img class="lt-pa" src="${first}" alt="" decoding="async"><img class="lt-pb" src="${first}" alt="" decoding="async">`;
        mid.style.top = `${y}px`;
        thingsEl.append(mid);
        platters.push({ el: mid, y, a: mid.querySelector(".lt-pa"), b: mid.querySelector(".lt-pb"), n, faces: "" });
      }
    }

    // a place card for each painting, travelling beside its stretch of the table
    $$(".lt-chapter").forEach((c) => c.remove());
    products.forEach((p, k) => {
      const c = document.createElement("div");
      c.className = "lt-chapter";
      c.style.top = `${(layers[k].start + ROLL * 0.75) * vh}px`;
      c.style.height = `${(STAY + ROLL * 0.6) * vh}px`;
      c.innerHTML = `<div class="tt-card lt-card">${cardFor(p, k)}</div>`;
      chaptersEl.append(c);
    });
    const end = document.createElement("div");
    end.className = "lt-chapter lt-end";
    end.style.top = `${(LEAD + K * (ROLL + STAY)) * vh}px`;
    end.style.height = `${(TAIL + 0.6) * vh}px`;
    end.innerHTML = `<div class="tt-card lt-card">${endCard()}</div>`;
    chaptersEl.append(end);
    chaptersEl.style.height = `${tableH}px`;

    dotsEl.innerHTML = products.map(() => "<li></li>").join("");
    mood = "";
    frame();
  }
  const $$ = (s, r = root) => [...r.querySelectorAll(s)];

  function cardFor(p, k) {
    const T = window.TWD;
    const C = T.content;
    const sizes = ["small", "large"].filter((s) => p.prices[s] != null).map((s) => {
      const [a] = T.avail(p, s);
      return `<div><dt>${T.fmt(C.words[`size_${s}_label`] || s)}</dt><dd>${T.rand(p.prices[s])}</dd><dd class="tt-avail">${T.fmt(C.words[`size_${s}_seats`] || "")}, ${a.toLowerCase()}</dd></div>`;
    }).join("");
    return `<p class="tt-course">${COURSES[Math.min(k, COURSES.length - 1)]}</p><h2 class="lockup">${T.lockup(p)}</h2><dl class="tt-sizes">${sizes}</dl><a class="btn btn-solid" href="${p.id}.html">Choose your size</a>`;
  }
  function endCard() {
    const T = window.TWD;
    const C = T.content;
    if (!products.length) return `<p class="tt-course">Set the table</p><h2>The first batch has sold out</h2><p>Join the list and we’ll tell you when the next one is printed.</p><a class="btn btn-solid" href="limited-edition.html">Join the list</a>`;
    const gone = C.products.filter((p) => p.visible && !products.includes(p));
    return `<p class="tt-course">The table is set</p><h2>Which one is yours?</h2><div class="tt-links">${products.map((p) => `<a href="${p.id}.html">${T.lockup(p)}</a>`).join("")}</div>${gone.length ? `<p>Sold out for now: ${gone.map((p) => T.lockup(p)).join(", ")}. <a href="limited-edition.html">Join the list</a>.</p>` : ""}`;
  }

  // ------------------------------------------------------------ one frame
  let ticking = false;
  function frame() {
    ticking = false;
    if (!vh) return;
    const still = reduce.matches;
    const K = products.length;
    const top = table.getBoundingClientRect().top;      // table top relative to the screen
    const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--bar-h")) || 0;
    const s = (bar - top) / vh;                          // screens scrolled along the table
    const viewTop = bar - top;                           // the screen's top edge, in table pixels
    const view = vh - bar;

    // where each cloth's leading edge is, in table pixels
    const seams = layers.map((L, k) => {
      const g = clamp((s - L.start) / ROLL);
      const e = still ? (g > 0.5 ? 1 : 0) : ease(g);
      let b = e <= 0 ? -1 : e >= 1 ? tableH + 1 : viewTop + (-0.08 + 1.16 * e) * view;
      return { g, e, b, live: !still && g > 0 && g < 1 };
    });

    layers.forEach((L, k) => {
      const { e, b, live } = seams[k];
      L.cloth.style.zIndex = k + 1;
      if (b < 0) { L.cloth.style.clipPath = "inset(0 0 100% 0)"; L.bolt.style.opacity = 0; return; }
      if (b > tableH) { L.cloth.style.clipPath = "none"; L.bolt.style.opacity = 0; return; }
      if (!live) { L.cloth.style.clipPath = `inset(0 0 ${tableH - b}px 0)`; L.bolt.style.opacity = 0; return; }
      // a rippling hem: the edge waves while the cloth is moving
      const amp = tableW * 0.035 * bell(e);
      const pts = [];
      for (let x = 100; x >= 0; x -= 5) pts.push(`${x}% ${b + amp * Math.sin(x / 100 * Math.PI * 3 + e * 9)}px`);
      L.cloth.style.clipPath = `polygon(0 0, 100% 0, ${pts.join(", ")})`;
      L.bolt.style.opacity = bell(e) > 0.05 ? 1 : 0;
      L.bolt.style.transform = `translateY(${b}px)`;
      L.bolt.style.zIndex = k + 1;
    });

    // what is laid at a point on the table, and how far through its turn it is
    const at = (y) => {
      let k = -1;
      for (let i = K - 1; i >= 0; i--) { if (seams[i].b > y - vh * 0.09) { k = i; break; } }
      if (k < 0) return { from: null, to: null, f: 0 };
      const f = still ? 1 : clamp((seams[k].b - y) / (vh * 0.18) + 0.5);
      return { from: k > 0 ? products[k - 1] : null, to: products[k], f };
    };
    const near = (y) => y > viewTop - vh * 0.6 && y < viewTop + vh * 1.6;

    places.forEach((pl) => {
      if (!near(pl.y)) return;
      const { from, to, f } = at(pl.y);
      const fk = `${from?.id || "-"}>${to?.id || "-"}`;
      if (pl.faces !== fk) {
        pl.faces = fk;
        setFace(pl.a, from); setFace(pl.b, to);
      }
      const lift = still ? 0 : bell(f);
      pl.spin.style.transform = `rotateY(${f * 180}deg)`;
      pl.plate.style.transform = still ? "" : `scale(${1 + lift * 0.3}) rotate(${f * 300 * (pl.i % 2 ? -1 : 1)}deg)`;
      const showing = f > 0.5 ? to : from;
      const nk = showing ? `url("${print(showing.id)}")` : "";
      if (pl.napkin.style.backgroundImage !== nk) pl.napkin.style.backgroundImage = nk;
      pl.napkin.style.transform = still ? "" : `scaleX(${Math.max(0.04, Math.abs(Math.cos(Math.PI * f)))})`;
      pl.glass.style.setProperty("--tint", look(showing).tint);
    });

    platters.forEach((pt) => {
      if (!near(pt.y)) return;
      const { from, to, f } = at(pt.y);
      const fk = `${from?.id || "-"}>${to?.id || "-"}`;
      if (pt.faces !== fk) {
        pt.faces = fk;
        if (from) pt.a.src = scene(from.id, pt.n / 2);
        if (to) pt.b.src = scene(to.id, pt.n / 2);
        pt.el.classList.toggle("is-empty", !to);
        pt.a.style.visibility = from ? "" : "hidden";
      }
      pt.b.style.opacity = still ? (f > 0.5 ? 1 : 0) : f;
      pt.el.style.transform = still ? "translate(-50%, -50%)" : `translate(-50%, -50%) rotate(${(1 - f) * -40}deg) scale(${1 + bell(f) * 0.12})`;
    });

    // the room follows the painting at the middle of the screen
    const midY = viewTop + view / 2;
    const { to: here } = at(midY);
    const m = here ? look(here).mood : "night";
    if (m !== mood) { mood = m; root.dataset.mood = m; root.dataset.lit = here ? (m === "day" ? "no" : "yes") : "no"; }
    const idx = here ? products.indexOf(here) : -1;
    [...dotsEl.children].forEach((d, i) => d.classList.toggle("is-on", i === idx));
  }
  function setFace(el, p) {
    if (!p) { el.classList.add("is-blank"); el.style.backgroundImage = ""; return; }
    el.classList.remove("is-blank");
    el.style.backgroundImage = `url("${art(p.id)}")`;
  }

  const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  let resizeTimer;
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => build(true), 150); });
  reduce.addEventListener?.("change", () => { places.forEach((p) => { p.faces = ""; }); schedule(); });
  document.addEventListener("twd:content", () => build(false));
  build(false);
})();
