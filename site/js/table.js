// Set the table: one long scroll from top to bottom, every movement scrubbed by scroll position.
//
//   intro   the bare table; the camera rises over it
//   for each painting in stock:
//     lay   the magician's pull: the old cloth is whipped off sideways and the new one is underneath
//           (the first is thrown on and settles); plates lift, spin and land showing the new painting,
//           one after another; napkins fold shut and open in the new print; the room relights
//     dive  the camera drops into the table and lands on a real top-down photograph of that cloth
//     rise  the photograph shrinks back into the centre of the table and the camera pulls out
//   finale  the table is set, a different painting at each place
//
// Scrolling back plays everything in reverse. Only transform, opacity and clip-path move.
// Under reduced motion the scenes change without movement. Without script the page lists the paintings.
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
  const photo = $("[data-photo]");
  const photoA = $(".tt-photo-a");
  const photoB = $(".tt-photo-b");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const SEED = window.SHOP_SEED || {};
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const span = (u, a, b) => clamp((u - a) / (b - a));
  const bell = (t) => Math.sin(Math.PI * clamp(t));
  const art = (id) => `img/w/${(SEED.details || {})[id] || (SEED.covers || {})[id] || "p21"}-1024.jpg`;
  const print = (id) => ((SEED.details || {})[id] ? `img/w/t-${id}.jpg` : art(id));
  const scenes = (id) => ((SEED.scenes || {})[id] || []).map(([pid, alt]) => ({ src: `img/w/${pid}-1024.jpg`, alt }));
  const COURSES = ["To begin", "To follow", "To finish", "And after that", "And then"];
  const LOOK = {
    "fruit-flora-vintage": { mood: "night", lit: "yes", centre: "painting", tint: "var(--color-tint-vintage)" },
    "fruit-flora-white": { mood: "day", lit: "no", centre: "greens", tint: "var(--color-tint-white)" },
    "apple-lily": { mood: "dusk", lit: "yes", centre: "apples", tint: "var(--color-tint-lily)" },
  };
  const look = (p) => (p && LOOK[p.id]) || (p ? { mood: "night", lit: "yes", centre: "painting", tint: "var(--color-gold)" } : { mood: "night", lit: "no", centre: "none", tint: "var(--color-gold)" });
  const LEN = { intro: 1, lay: 1.3, dive: 1.5, rise: 0.8, finale: 1.2 };

  // ------------------------------------------------------------ place settings, built once
  const places = Array.from({ length: 6 }, (_, i) => {
    const el = document.createElement("div");
    el.className = "tt-place";
    el.innerHTML = `<span class="tt-napkin"></span><span class="tt-fork"></span><span class="tt-plate"><span class="tt-spin"><span class="tt-art tt-art-a is-blank"></span><span class="tt-art tt-art-b is-blank"></span></span></span><span class="tt-knife"></span><span class="tt-glass"></span>`;
    placesEl.append(el);
    return { el, plate: el.querySelector(".tt-plate"), spin: el.querySelector(".tt-spin"), a: el.querySelector(".tt-art-a"), b: el.querySelector(".tt-art-b"), napkin: el.querySelector(".tt-napkin"), i, faces: "" };
  });

  let products = [];
  let cloths = [];
  let timeline = [];
  let total = 1;
  let chapterKey = "";
  let photoKey = "";
  let key = "";

  const face = (el, p) => {
    if (!p) { el.classList.add("is-blank"); el.style.backgroundImage = ""; return; }
    el.classList.remove("is-blank");
    el.style.backgroundImage = `url("${art(p.id)}")`;
  };
  const setFaces = (pl, from, to) => {
    const k = `${from?.id || "-"}>${to?.id || "-"}`;
    if (pl.faces === k) return;
    pl.faces = k;
    face(pl.a, from); face(pl.b, to);
  };
  const setNapkin = (pl, p) => {
    const want = p ? `url("${print(p.id)}")` : "";
    if (pl.napkin.style.backgroundImage !== want) pl.napkin.style.backgroundImage = want;
  };

  // ------------------------------------------------------------ build from live stock
  function build() {
    const T = window.TWD;
    if (!T) return;
    const C = T.content;
    const inStock = C.products.filter((p) => p.visible && Object.keys(p.prices).some((s) => p.prices[s] != null && p.stock[s] !== 0));
    const next = C.products.map((p) => `${p.id}:${p.stock.small}:${p.stock.large}:${p.prices.small}:${p.prices.large}:${p.visible}`).join(",");
    if (next === key) return;
    key = next;
    products = inStock;

    clothsEl.innerHTML = "";
    cloths = products.map((p) => {
      const c = document.createElement("div");
      c.className = "tt-cloth";
      c.style.backgroundImage = `url("${print(p.id)}")`;
      clothsEl.append(c);
      return c;
    });
    products.forEach((p) => [art(p.id), print(p.id), ...scenes(p.id).map((s) => s.src)].forEach((src) => { const im = new Image(); im.src = src; }));

    timeline = [{ type: "intro", len: LEN.intro }];
    products.forEach((p, i) => {
      timeline.push({ type: "lay", i, len: LEN.lay }, { type: "dive", i, len: LEN.dive }, { type: "rise", i, len: LEN.rise });
    });
    timeline.push({ type: "finale", len: LEN.finale });
    let t = 0;
    timeline.forEach((s) => { s.start = t; t += s.len; });
    total = t;
    stepsEl.style.height = `${total * 100}svh`;
    stepsEl.innerHTML = "";
    const chapters = products.length + 2;
    dotsEl.innerHTML = Array.from({ length: chapters }, () => "<li></li>").join("");
    chapterKey = ""; photoKey = "";
    places.forEach((pl) => { pl.faces = ""; });
    frame();
  }

  // ------------------------------------------------------------ the place card
  function cardFor(kind, i) {
    const T = window.TWD;
    const C = T.content;
    const K = products.length;
    if (kind === "intro") {
      return K
        ? `<p class="tt-course">Set the table</p><h2>Her paintings, one course at a time</h2><p>Scroll slowly. Each cloth is laid as you go, with what is left of the first batch.</p><p class="tt-hint">Scroll</p>`
        : `<p class="tt-course">Set the table</p><h2>The first batch has sold out</h2><p>Join the list and we’ll tell you when the next one is printed.</p><a class="btn btn-solid" href="limited-edition.html">Join the list</a>`;
    }
    if (kind === "product") {
      const p = products[i];
      const sizes = ["small", "large"].filter((s) => p.prices[s] != null).map((s) => {
        const [a] = T.avail(p, s);
        return `<div><dt>${T.fmt(C.words[`size_${s}_label`] || s)}</dt><dd>${T.rand(p.prices[s])}</dd><dd class="tt-avail">${T.fmt(C.words[`size_${s}_seats`] || "")}, ${a.toLowerCase()}</dd></div>`;
      }).join("");
      return `<p class="tt-course">${COURSES[Math.min(i, COURSES.length - 1)]}</p><h2 class="lockup">${T.lockup(p)}</h2><dl class="tt-sizes">${sizes}</dl><a class="btn btn-solid" href="${p.id}.html">Choose your size</a>`;
    }
    const gone = C.products.filter((p) => p.visible && !products.includes(p));
    return `<p class="tt-course">The table is set</p><h2>Which one is yours?</h2><div class="tt-links">${products.map((p) => `<a href="${p.id}.html">${T.lockup(p)}</a>`).join("")}</div>${gone.length ? `<p>Sold out for now: ${gone.map((p) => T.lockup(p)).join(", ")}. <a href="limited-edition.html">Join the list</a>.</p>` : ""}`;
  }

  // ------------------------------------------------------------ one frame
  let ticking = false;
  function frame() {
    ticking = false;
    if (!timeline.length) return;
    const still = reduce.matches;
    const K = products.length;
    const bar = parseFloat(getComputedStyle(sticky).top) || 0;
    const range = Math.max(1, root.offsetHeight - sticky.offsetHeight);
    const p = clamp((bar - root.getBoundingClientRect().top) / range) * total;
    let seg = timeline[timeline.length - 1];
    for (const s of timeline) { if (p < s.start + s.len) { seg = s; break; } }
    const u = clamp((p - seg.start) / seg.len);
    const cur = seg.type === "intro" ? -1 : seg.type === "finale" ? K - 1 : seg.i;
    const prod = cur >= 0 ? products[cur] : null;

    // ---------------- cloths
    cloths.forEach((c, j) => {
      let op = 0, tf = "", z = 1;
      if (j === cur) {
        op = 1;
        if (seg.type === "lay" && j === 0 && !still) {
          // the first cloth is thrown on and settles
          const e = easeOut(span(u, 0, 0.55));
          op = clamp(e * 1.6);
          tf = `translateY(${(1 - e) * -14}%) rotate(${(1 - e) * -7}deg) scale(${1.22 - 0.22 * e})`;
        } else if (seg.type === "lay" && j === 0 && still) op = u > 0.3 ? 1 : 0;
      } else if (seg.type === "lay" && j === cur - 1) {
        // the old cloth is whipped off to the side, revealing the new one beneath
        z = 2; op = 1;
        if (still) op = u > 0.5 ? 0 : 1;
        else {
          const e = ease(span(u, 0.05, 0.6));
          tf = `translateX(${e * 125}%) translateY(${bell(e) * -6}%) rotate(${e * 9}deg) skewX(${bell(e) * -14}deg) scaleY(${1 - bell(e) * 0.12})`;
          op = 1 - span(e, 0.85, 1);
        }
      }
      c.style.opacity = op;
      c.style.transform = tf;
      c.style.zIndex = z;
    });

    // ---------------- plates and napkins
    places.forEach((pl) => {
      let from = prod, to = prod, f = 0;
      if (seg.type === "lay") {
        from = cur > 0 ? products[cur - 1] : null;
        to = prod;
        f = still ? (u > 0.5 ? 1 : 0) : ease(span(u, 0.25 + pl.i * 0.06, 0.62 + pl.i * 0.06));
      } else if (seg.type === "finale" && K > 1) {
        from = products[K - 1];
        to = products[pl.i % K];
        f = still ? (u > 0.5 ? 1 : 0) : ease(span(u, 0.1 + pl.i * 0.07, 0.5 + pl.i * 0.07));
      } else if (seg.type === "intro") { from = null; to = null; }
      setFaces(pl, from, to);
      const lift = still ? 0 : bell(f);
      pl.spin.style.transform = `rotateY(${f * 180}deg)`;
      pl.plate.style.transform = still ? "" : `scale(${1 + lift * 0.32}) rotate(${f * 300}deg)`;
      pl.plate.style.zIndex = lift > 0.01 ? 3 : "";
      // the napkin folds shut, then opens in the new print
      setNapkin(pl, f > 0.5 ? to : from);
      pl.napkin.style.transform = still ? "" : `scaleX(${Math.max(0.04, Math.abs(Math.cos(Math.PI * f)))})`;
    });

    // ---------------- the camera
    if (!still) {
      let tilt = 36, zoom = 1, turn = 0, y = 0;
      if (seg.type === "intro") {
        const r = ease(u);
        tilt = 4 + 32 * r; zoom = 0.78 + 0.22 * r; turn = (1 - r) * -8;
      } else if (seg.type === "lay") {
        const w = bell(u);
        tilt = 36 + 10 * w; zoom = 1 - 0.08 * w; turn = (cur % 2 ? 1 : -1) * 6 * w;
      } else if (seg.type === "dive") {
        const d = ease(span(u, 0, 0.6));
        tilt = 36 * (1 - d); zoom = 1 + 2.1 * d; turn = (cur % 2 ? -1 : 1) * 10 * d; y = d * 4;
      } else if (seg.type === "rise") {
        const d = 1 - ease(u);
        tilt = 36 * (1 - d); zoom = 1 + 2.1 * d; turn = (cur % 2 ? -1 : 1) * 10 * d; y = d * 4;
      } else if (seg.type === "finale") {
        const r = ease(u);
        tilt = 36 - 8 * r; zoom = 1 - 0.1 * r; turn = -10 * r;
      }
      table.style.transform = `translateY(${y}%) rotateX(${tilt}deg) rotateZ(${turn}deg) scale(${zoom})`;
    } else table.style.transform = "";

    // ---------------- the photograph at the bottom of the dive
    const sc = prod ? scenes(prod.id) : [];
    let pop = 0, clip = "none", sa = 1, opB = 0;
    if (sc.length && (seg.type === "dive" || seg.type === "rise")) {
      const k = `${prod.id}`;
      if (photoKey !== k) {
        photoKey = k;
        photoA.src = sc[0].src; photoA.alt = sc[0].alt;
        photoB.src = (sc[1] || sc[0]).src; photoB.alt = (sc[1] || sc[0]).alt;
      }
      if (seg.type === "dive") {
        pop = still ? (u > 0.4 ? 1 : 0) : ease(span(u, 0.3, 0.62));
        sa = still ? 1 : 1.28 - 0.2 * ease(span(u, 0.3, 1));
        opB = still ? (u > 0.75 ? 1 : 0) : ease(span(u, 0.68, 0.95));
      } else {
        pop = still ? (u > 0.5 ? 0 : 1) : 1;
        opB = 1;
        // the photograph shrinks back into the centre of the table
        if (!still) clip = `circle(${(1 - ease(span(u, 0, 0.8))) * 78 + 2}% at 50% 50%)`;
        if (!still) pop = 1 - span(u, 0.7, 0.9);
        sa = 1.08;
      }
    }
    photo.style.opacity = pop;
    photo.style.clipPath = clip;
    photoA.style.transform = still ? "" : `scale(${sa})`;
    photoB.style.transform = still ? "" : `scale(${sa})`;
    photoB.style.opacity = opB;

    // ---------------- the room and the card
    const kind = seg.type === "intro" ? "intro" : seg.type === "finale" ? "finale" : "product";
    const ck = `${kind}:${cur}`;
    if (ck !== chapterKey) {
      chapterKey = ck;
      const L = look(prod);
      root.dataset.mood = L.mood;
      root.dataset.lit = kind === "finale" ? "yes" : L.lit;
      root.dataset.centre = L.centre;
      root.style.setProperty("--tint", L.tint);
      const bowl = root.querySelector(".tt-bowl i");
      bowl.style.backgroundImage = L.centre === "painting" && prod ? `url("${art(prod.id)}")` : "";
      card.innerHTML = cardFor(kind, cur);
      const dot = kind === "intro" ? 0 : kind === "finale" ? K + 1 : cur + 1;
      [...dotsEl.children].forEach((d, i) => d.classList.toggle("is-on", i === dot));
    }
    root.classList.toggle("is-diving", pop > 0.5);
  }

  const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  reduce.addEventListener?.("change", () => { places.forEach((pl) => { pl.faces = ""; }); schedule(); });
  document.addEventListener("twd:content", build);
  build();
})();
