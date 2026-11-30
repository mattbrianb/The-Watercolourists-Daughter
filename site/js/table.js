// Set the table: a pinned scene driven entirely by scroll position.
// Each painting in stock is a "course". Between courses the cloth is pulled across, every plate
// flips like a coin to the next painting (one after another), the table dips and turns like a camera
// move, and the light, candles and centrepiece cross over. Scrolling back plays it all in reverse.
// Only transform, opacity and clip-path move. Under reduced motion the courses change without movement.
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
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // ease-in-out cubic
  const art = (id) => `img/w/${(SEED.details || {})[id] || (SEED.covers || {})[id] || "p21"}-1024.jpg`;
  const print = (id) => ((SEED.details || {})[id] ? `img/w/t-${id}.jpg` : art(id)); // the mirrored repeat, like a printed cloth
  const COURSES = ["To begin", "To follow", "To finish", "And after that", "And then"];
  // How each painting dresses the room. A new painting falls back to candlelight.
  const LOOK = {
    "fruit-flora-vintage": { mood: "night", lit: "yes", centre: "painting", tint: "var(--color-tint-vintage)" },
    "fruit-flora-white": { mood: "day", lit: "no", centre: "greens", tint: "var(--color-tint-white)" },
    "apple-lily": { mood: "dusk", lit: "yes", centre: "apples", tint: "var(--color-tint-lily)" },
  };
  const look = (p) => (p && LOOK[p.id]) || (p ? { mood: "night", lit: "yes", centre: "painting", tint: "var(--color-gold)" } : { mood: "night", lit: "no", centre: "none", tint: "var(--color-gold)" });

  // ------------------------------------------------------------ place settings, built once
  const PLACES = 6;
  const places = Array.from({ length: PLACES }, (_, i) => {
    const el = document.createElement("div");
    el.className = "tt-place";
    el.innerHTML = `<span class="tt-napkin"></span><span class="tt-fork"></span><span class="tt-plate"><span class="tt-spin"><span class="tt-art tt-art-a is-blank"></span><span class="tt-art tt-art-b is-blank"></span></span></span><span class="tt-knife"></span><span class="tt-glass"></span>`;
    placesEl.append(el);
    return { el, spin: el.querySelector(".tt-spin"), a: el.querySelector(".tt-art-a"), b: el.querySelector(".tt-art-b"), napkin: el.querySelector(".tt-napkin"), i };
  });

  let products = [];   // the paintings in stock, in order
  let cloths = [];
  let segment = -1;    // which pair of courses the plates are between
  let chapter = -1;    // which course the card shows
  let key = "";

  function setFace(face, p) {
    if (!p) { face.classList.add("is-blank"); face.style.backgroundImage = ""; return; }
    face.classList.remove("is-blank");
    face.style.backgroundImage = `url("${art(p.id)}")`;
  }

  // ------------------------------------------------------------ build from live stock
  function build() {
    const T = window.TWD;
    if (!T) return;
    const C = T.content;
    const inStock = C.products.filter((p) => p.visible && Object.keys(p.prices).some((s) => p.prices[s] != null && p.stock[s] !== 0));
    const next = inStock.map((p) => p.id).join("|") + "#" + C.products.map((p) => `${p.id}:${p.stock.small}:${p.stock.large}:${p.prices.small}:${p.prices.large}:${p.visible}`).join(",");
    if (next === key) return;
    key = next;
    products = inStock;

    clothsEl.innerHTML = "";
    cloths = products.map((p) => {
      const c = document.createElement("div");
      c.className = "tt-cloth";
      c.style.backgroundImage = `url("${print(p.id)}")`;
      const edge = document.createElement("div");
      edge.className = "tt-edge";
      clothsEl.append(c, edge);
      return { c, edge };
    });
    products.forEach((p) => { [art(p.id), print(p.id)].forEach((src) => { const im = new Image(); im.src = src; }); });

    const M = products.length + 2; // intro, each course, the set table
    stepsEl.innerHTML = Array.from({ length: M - 1 }, () => "<div></div>").join("");
    dotsEl.innerHTML = Array.from({ length: M }, () => "<li></li>").join("");
    segment = -1; chapter = -1;
    frame();
  }

  // ------------------------------------------------------------ the place card
  function cardFor(ch) {
    const T = window.TWD;
    const C = T.content;
    const K = products.length;
    if (ch === 0) {
      return K
        ? `<p class="tt-course">Set the table</p><h2>Her paintings, one course at a time</h2><p>Scroll slowly. Each cloth is laid as you go, with what is left of the first batch.</p><p class="tt-hint">Scroll</p>`
        : `<p class="tt-course">Set the table</p><h2>The first batch has sold out</h2><p>Join the list and we’ll tell you when the next one is printed.</p><a class="btn btn-solid" href="limited-edition.html">Join the list</a>`;
    }
    if (ch <= K) {
      const p = products[ch - 1];
      const sizes = ["small", "large"].filter((s) => p.prices[s] != null).map((s) => {
        const [a] = T.avail(p, s);
        return `<div><dt>${T.fmt(C.words[`size_${s}_label`] || s)}</dt><dd>${T.rand(p.prices[s])}</dd><dd class="tt-avail">${T.fmt(C.words[`size_${s}_seats`] || "")}, ${a.toLowerCase()}</dd></div>`;
      }).join("");
      return `<p class="tt-course">${COURSES[Math.min(ch - 1, COURSES.length - 1)]}</p><h2 class="lockup">${T.lockup(p)}</h2><dl class="tt-sizes">${sizes}</dl><a class="btn btn-solid" href="${p.id}.html">Choose your size</a>`;
    }
    const gone = C.products.filter((p) => p.visible && !products.includes(p));
    return `<p class="tt-course">The table is set</p><h2>Which one is yours?</h2><div class="tt-links">${products.map((p) => `<a href="${p.id}.html">${T.lockup(p)}</a>`).join("")}</div>${gone.length ? `<p>Sold out for now: ${gone.map((p) => T.lockup(p)).join(", ")}. <a href="limited-edition.html">Join the list</a>.</p>` : ""}`;
  }

  // ------------------------------------------------------------ one frame of the scene
  function frame() {
    ticking = false;
    const K = products.length;
    const M = K + 2;
    const bar = parseFloat(getComputedStyle(sticky).top) || 0;
    const total = Math.max(1, root.offsetHeight - sticky.offsetHeight);
    const scrolled = clamp((bar - root.getBoundingClientRect().top) / total);
    const p = scrolled * (M - 1);            // 0 = bare table, k = course k laid, M-1 = the set table
    const still = reduce.matches;

    // the cloths: course k is pulled across between p = k-1 and p = k
    const W = clothsEl.offsetWidth;
    cloths.forEach(({ c, edge }, i) => {
      const t = clamp(p - i);
      if (still) { c.style.clipPath = "none"; c.style.opacity = t > 0.5 ? 1 : 0; edge.style.opacity = 0; return; }
      const e = ease(t);
      c.style.opacity = 1;
      c.style.clipPath = `inset(0 ${(1 - e) * 100}% 0 0 round 1.6cqw)`;
      // the rolled edge rides the pull, and the print slides with it as if drawn off a roll
      edge.style.opacity = t > 0.001 && t < 0.999 ? 1 : 0;
      edge.style.transform = `translateX(${e * W}px)`;
      c.style.backgroundPosition = `${(1 - e) * -18}% 0`;
    });

    // the plates turn from course s to course s+1, one after another, behind the cloth
    const s = Math.min(Math.floor(p), K);
    const u = p - s;
    const from = s >= 1 && s <= K ? products[s - 1] : null;
    const to = s + 1 <= K ? products[s] : from;
    if (s !== segment) {
      segment = s;
      places.forEach((pl) => { setFace(pl.a, from); setFace(pl.b, to); });
    }
    places.forEach((pl) => {
      const f = still ? (u > 0.5 ? 1 : 0) : ease(clamp((u - 0.18 - pl.i * 0.05) / 0.5));
      pl.spin.style.transform = `rotateY(${f * 180}deg)${still ? "" : ` scale(${1 + Math.sin(f * Math.PI) * 0.12})`}`;
      const showing = f > 0.5 ? to : from;
      const want = showing ? `url("${art(showing.id)}")` : "";
      if (pl.napkin.style.backgroundImage !== want) pl.napkin.style.backgroundImage = want;
    });

    // the camera: rises over the bare table, then dips and turns between courses
    if (!still) {
      const rise = ease(clamp(p));
      const swing = s >= 1 && s <= K - 1 ? Math.sin(u * Math.PI) : 0;
      const dir = s % 2 ? 1 : -1;
      const tilt = 6 + 30 * rise + 8 * swing;
      const zoom = (0.8 + 0.2 * rise) * (1 - 0.07 * swing);
      const turn = dir * 5 * swing + (1 - rise) * -6;
      table.style.transform = `rotateX(${tilt}deg) rotateZ(${turn}deg) scale(${zoom})`;
    } else table.style.transform = "";

    // the room and the card follow the nearest course
    const ch = clamp(Math.round(p), 0, M - 1);
    if (ch !== chapter) {
      chapter = ch;
      const prod = ch >= 1 && ch <= K ? products[ch - 1] : ch > K ? products[K - 1] : null;
      const L = look(prod);
      root.dataset.mood = L.mood;
      root.dataset.lit = L.lit;
      root.dataset.centre = L.centre;
      root.style.setProperty("--tint", L.tint);
      const bowl = root.querySelector(".tt-bowl i");
      bowl.style.backgroundImage = L.centre === "painting" && prod ? `url("${art(prod.id)}")` : "";
      card.innerHTML = cardFor(ch);
      [...dotsEl.children].forEach((d, i) => d.classList.toggle("is-on", i === ch));
    }
  }

  let ticking = false;
  const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  reduce.addEventListener?.("change", () => { segment = -1; schedule(); });
  document.addEventListener("twd:content", build);
  build();
})();
