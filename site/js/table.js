// Set the table: a pinned table, every movement scrubbed by scroll.
// For each painting in stock, in turn:
//   napkins  the table is in plain white linen; the napkins fold over into the painting
//   cloth    the painted tablecloth is pulled across the white, so napkin and cloth match
//   (next)   the painted cloth is pulled away to white again while the napkins fold into the next painting
// So you always see the painting two ways: as napkins against white linen, then as the whole cloth.
// Scrolling back plays it in reverse. Only transform, opacity and clip-path move.
// Reduced motion: the cloths and napkins change without movement. Without script: a plain list.
(() => {
  const root = document.querySelector("[data-tt]");
  if (!root) return;
  const $ = (s, r = root) => r.querySelector(s);
  const sticky = $(".tt-sticky");
  const table = $("[data-table]");
  const clothsEl = $("[data-cloths]");
  const placesEl = $("[data-places]");
  const card = $("[data-card]");
  const dotsEl = $("[data-dots]");
  const stepsEl = $("[data-steps]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const SEED = window.SHOP_SEED || {};
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const span = (u, a, b) => clamp((u - a) / (b - a));
  const bell = (t) => Math.sin(Math.PI * clamp(t));
  const art = (id) => `img/w/${(SEED.details || {})[id] || (SEED.covers || {})[id] || "p21"}-1024.jpg`;
  // the real cloth, cut from the photograph of it hung flat along the fence, and the real napkin laid flat
  const cloth = (id) => ((SEED.details || {})[id] ? `img/w/c-${id}.jpg` : art(id));
  const napkin = (id) => ((SEED.details || {})[id] ? `img/w/n-${id}.jpg` : art(id));
  const LINEN = "img/w/t-linen.jpg";
  const COURSES = ["To begin", "To follow", "To finish", "And after that", "And then"];
  const LOOK = {
    "fruit-flora-vintage": { mood: "night", lit: "yes", centre: "painting", tint: "var(--color-tint-vintage)" },
    "fruit-flora-fresh": { mood: "day", lit: "no", centre: "greens", tint: "var(--color-tint-white)" },
    "apples-lilies": { mood: "dusk", lit: "yes", centre: "apples", tint: "var(--color-tint-lily)" },
  };
  const look = (p) => (p && LOOK[p.id]) || (p ? { mood: "night", lit: "yes", centre: "painting", tint: "var(--color-gold)" } : { mood: "day", lit: "no", centre: "none", tint: "var(--color-silver)" });

  // ------------------------------------------------------------ the silver, drawn once
  const FORK = `<svg class="tt-fork" viewBox="0 0 20 200" preserveAspectRatio="none" aria-hidden="true"><path d="M2 0h2v38h2.4V0h2v38h2.4V0h2v38h2.4V0h2v40Q17.2 62 12.1 72v26Q14.5 150 14 194a4 4 0 0 1-8 0Q5.5 150 7.9 98V72Q2.8 62 2 40z"/></svg>`;
  const KNIFE = `<svg class="tt-knife" viewBox="0 0 20 200" preserveAspectRatio="none" aria-hidden="true"><path class="tt-blade" d="M11.5 2Q16.5 8 16 34V110H8.5V44Q8.2 12 11.5 2z"/><path class="tt-handle" d="M8.2 110h7.6q1 42 0 84a3.8 3.8 0 0 1-7.6 0q-1-42 0-84z"/></svg>`;
  const SPOON = (cls) => `<svg class="${cls}" viewBox="0 0 20 200" preserveAspectRatio="none" aria-hidden="true"><ellipse cx="10" cy="25" rx="8.6" ry="23"/><ellipse class="tt-shine" cx="7.8" cy="19" rx="2.6" ry="9"/><path d="M8.7 46h2.6q0.8 60 2.9 146a4.2 4.2 0 0 1-8.4 0q2.1-86 2.9-146z"/></svg>`;

  const places = Array.from({ length: 6 }, (_, i) => {
    const el = document.createElement("div");
    el.className = "tt-place";
    el.innerHTML = `<span class="tt-bread"></span><span class="tt-charger"></span><span class="tt-plate"></span><span class="tt-napkin"></span>${FORK}${KNIFE}${SPOON("tt-spoon")}${SPOON("tt-dspoon")}<span class="tt-water"></span><span class="tt-glass"></span>`;
    placesEl.append(el);
    return { el, napkin: el.querySelector(".tt-napkin"), glass: el.querySelector(".tt-glass"), i, shown: "" };
  });

  let products = [];
  let cloths = [];   // { c, edge }
  let chapters = []; // { kind: "intro" | "napkins" | "cloth" | "finale", i }
  let chapter = -1;
  let key = "";

  // ------------------------------------------------------------ build from live stock
  function build() {
    const T = window.TWD;
    if (!T) return;
    const C = T.content;
    const next = C.products.map((p) => `${p.id}:${p.stock.small}:${p.stock.large}:${p.prices.small}:${p.prices.large}:${p.visible}`).join(",");
    if (next === key) return;
    key = next;
    // the tablecloths in stock set the courses; each one's napkins are the matching "napkins-" product
    products = C.products.filter((p) => p.kind !== "napkin" && p.visible && Object.keys(p.prices).some((s) => p.prices[s] != null && p.stock[s] !== 0));

    clothsEl.innerHTML = "";
    cloths = products.map((p) => {
      const c = document.createElement("div");
      c.className = "tt-cloth";
      c.style.backgroundImage = `url("${cloth(p.id)}")`;
      const edge = document.createElement("div");
      edge.className = "tt-edge";
      clothsEl.append(c, edge);
      return { c, edge };
    });
    [LINEN, ...products.flatMap((p) => [cloth(p.id), napkin(p.id)])].forEach((src) => { const im = new Image(); im.src = src; });

    chapters = [{ kind: "intro" }];
    products.forEach((p, i) => chapters.push({ kind: "napkins", i }, { kind: "cloth", i }));
    chapters.push({ kind: "finale" });
    stepsEl.innerHTML = Array.from({ length: chapters.length - 1 }, () => "<div></div>").join("");
    dotsEl.innerHTML = chapters.map(() => "<li></li>").join("");
    chapter = -1;
    places.forEach((pl) => { pl.shown = ""; });
    frame();
  }

  // ------------------------------------------------------------ the place card
  function cardFor(ch) {
    const T = window.TWD;
    const C = T.content;
    if (ch.kind === "intro") {
      return products.length
        ? `<p class="tt-course">Set the table</p><h2>Each painting, two ways</h2><p>First as napkins on white linen, then as the whole cloth. Scroll slowly.</p><p class="tt-hint">Scroll</p>`
        : `<p class="tt-course">Set the table</p><h2>The first batch has sold out</h2><p>Join the list and we’ll tell you when the next one is printed.</p><a class="btn btn-solid" href="limited-edition.html">Join the list</a>`;
    }
    if (ch.kind === "napkins") {
      const p = products[ch.i];
      const n = C.products.find((x) => x.id === `napkins-${p.id}` && x.visible && x.prices.small != null);
      const line = n ? `As napkins, on a plain white linen cloth. A set of 4 is ${T.rand(n.prices.small)}.` : "As napkins, on a plain white linen cloth.";
      return `<p class="tt-course">${COURSES[Math.min(ch.i, COURSES.length - 1)]}</p><h2 class="lockup">${T.lockup(p)}</h2><p>${line}</p><a class="link-quiet" href="${n ? `${n.id}.html` : "napkins.html"}">See the napkins</a>`;
    }
    if (ch.kind === "cloth") {
      const p = products[ch.i];
      const sizes = ["small", "large"].filter((s) => p.prices[s] != null).map((s) => {
        const [a] = T.avail(p, s);
        return `<div><dt>${T.fmt(C.words[`size_${s}_label`] || s)}</dt><dd>${T.rand(p.prices[s])}</dd><dd class="tt-avail">${T.fmt(C.words[`size_${s}_seats`] || "")}, ${a.toLowerCase()}</dd></div>`;
      }).join("");
      return `<p class="tt-course">And as the tablecloth</p><h2 class="lockup">${T.lockup(p)}</h2><dl class="tt-sizes">${sizes}</dl><a class="btn btn-solid" href="${p.id}.html">Choose your size</a>`;
    }
    const gone = C.products.filter((p) => p.kind !== "napkin" && p.visible && !products.includes(p));
    return `<p class="tt-course">The table is set</p><h2>Which one is yours?</h2><div class="tt-links">${products.map((p) => `<a href="${p.id}.html">${T.lockup(p)}</a>`).join("")}</div>${gone.length ? `<p>Sold out for now: ${gone.map((p) => T.lockup(p)).join(", ")}. <a href="limited-edition.html">Join the list</a>.</p>` : ""}`;
  }

  // ------------------------------------------------------------ one frame
  let ticking = false;
  function frame() {
    ticking = false;
    if (!chapters.length) return;
    const still = reduce.matches;
    const K = products.length;
    const M = chapters.length;
    const bar = parseFloat(getComputedStyle(sticky).top) || 0;
    const total = Math.max(1, root.offsetHeight - sticky.offsetHeight);
    const p = clamp((bar - root.getBoundingClientRect().top) / total) * (M - 1);
    const W = clothsEl.offsetWidth;

    // cloth i: pulled across over the white between chapters 2i+1 and 2i+2,
    // pulled away again (back to white) between 2i+2 and 2i+3, unless it is the last
    cloths.forEach(({ c, edge }, i) => {
      const tin = clamp(p - (2 * i + 1));
      const tout = i < K - 1 ? clamp(p - (2 * i + 2)) : 0;
      if (still) {
        const on = tin > 0.5 && tout < 0.5;
        c.style.clipPath = on ? "none" : "inset(0 100% 0 0)";
        edge.style.opacity = 0;
        return;
      }
      const ein = ease(tin), eout = ease(tout);
      c.style.clipPath = `inset(0 ${(1 - ein) * 100}% 0 ${eout * 100}% round 1.6cqw)`;
      const moving = (tin > 0.001 && tin < 0.999) ? ein : (tout > 0.001 && tout < 0.999) ? eout : null;
      edge.style.opacity = moving == null ? 0 : 1;
      if (moving != null) edge.style.transform = `translateX(${moving * W}px)`;
    });

    // napkins: fold over into painting i between chapters 2i and 2i+1, one place after another
    let from = null, to = null, u = 0;
    for (let i = 0; i < K; i++) {
      if (p >= 2 * i) { from = i > 0 ? products[i - 1] : null; to = products[i]; u = clamp(p - 2 * i); }
    }
    places.forEach((pl) => {
      const f = still ? (u > 0.5 ? 1 : 0) : ease(span(u, 0.15 + pl.i * 0.07, 0.55 + pl.i * 0.07));
      const showing = f > 0.5 ? to : from;
      const want = showing ? `url("${napkin(showing.id)}")` : `url("${LINEN}")`;
      if (pl.shown !== want) { pl.shown = want; pl.napkin.style.backgroundImage = want; pl.napkin.style.backgroundSize = showing ? "cover" : "120%"; }
      // the napkin folds shut along its middle, then opens in the new print, lifting a little as it turns
      pl.napkin.style.transform = still ? "" : `scaleX(${Math.max(0.04, Math.abs(Math.cos(Math.PI * f)))}) scale(${1 + bell(f) * 0.08})`;
      pl.glass.style.setProperty("--tint", look(showing).tint);
    });

    // the camera: rises over the table, then a gentle dip and turn while anything changes
    if (!still) {
      const rise = ease(clamp(p));
      const frac = p - Math.floor(p);
      const swing = p > 1 ? bell(frac) : 0;
      const dir = Math.floor(p) % 2 ? 1 : -1;
      const tilt = 6 + 30 * rise + 6 * swing;
      const zoom = (0.8 + 0.2 * rise) * (1 - 0.05 * swing);
      const turn = dir * 3.5 * swing + (1 - rise) * -6;
      table.style.transform = `rotateX(${tilt}deg) rotateZ(${turn}deg) scale(${zoom})`;
    } else table.style.transform = "";

    // the room and the card follow the nearest chapter
    const ch = clamp(Math.round(p), 0, M - 1);
    if (ch !== chapter) {
      chapter = ch;
      const c = chapters[ch];
      const prod = c.kind === "napkins" || c.kind === "cloth" ? products[c.i] : c.kind === "finale" ? products[K - 1] : null;
      const L = look(prod);
      root.dataset.mood = L.mood;
      root.dataset.lit = L.lit;
      root.dataset.centre = c.kind === "cloth" || c.kind === "finale" ? L.centre : "none";
      const bowl = root.querySelector(".tt-bowl i");
      bowl.style.backgroundImage = root.dataset.centre === "painting" && prod ? `url("${art(prod.id)}")` : "";
      card.innerHTML = cardFor(c);
      [...dotsEl.children].forEach((d, i) => d.classList.toggle("is-on", i === ch));
    }
  }

  const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  reduce.addEventListener?.("change", () => { places.forEach((pl) => { pl.shown = ""; }); schedule(); });
  document.addEventListener("twd:content", build);
  build();
})();
