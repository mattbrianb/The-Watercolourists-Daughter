// The Watercolourist's Daughter: live content, menu, gallery, stock, bag, checkout, waiting list.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const API = (window.SHOP_CONFIG && window.SHOP_CONFIG.api) || "";
  const rand = (n) => "R" + Math.round(Number(n) || 0).toLocaleString("en-ZA").replace(/[\s,  ]/g, " ");
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));
  const yes = (v) => v === true || /^(yes|y|true|1)$/i.test(String(v ?? "").trim());
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  // ================================================================ content
  // Same rules as fmt() in build.mjs: *italic*, empty line = new paragraph, {free_from} / {shipping_fee}.
  let C = fromSeed(window.SHOP_SEED || { words: [], products: [], settings: [] });
  function fromSeed(seed) {
    const s = Object.fromEntries((seed.settings || []).map((x) => [x.key, x.value]));
    return {
      words: Object.fromEntries((seed.words || []).map((w) => [w.key, w.text])),
      products: (seed.products || []).map((p) => ({
        id: p.id, kind: p.kind || "tablecloth", name: p.name, script: p.script || "", description: p.description || "",
        prices: { small: num(p.price_small), large: num(p.price_large) },
        stock: { small: num(p.stock_small), large: num(p.stock_large) },
        visible: yes(p.visible),
      })),
      settings: {
        shipping_fee: num(s.shipping_fee) || 0, free_shipping_from: num(s.free_shipping_from),
        pickup_enabled: yes(s.pickup_enabled), low_stock_at: num(s.low_stock_at) || 0, contact_email: s.contact_email || "", checkout_enabled: false,
      },
    };
  }
  window.TWD_fromSeed = fromSeed;
  const vars = () => ({ free_from: rand(C.settings.free_shipping_from), shipping_fee: rand(C.settings.shipping_fee) });
  function fmt(text, block) {
    const v = vars();
    const h = esc(text).replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m).replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
    if (block) return h.split(/\n\s*\n/).map((p) => `<p>${p.trim().replace(/\n/g, "<br>")}</p>`).join("");
    return h.replace(/\n/g, "<br>");
  }
  const product = (id) => C.products.find((p) => p.id === id);
  const lockup = (p) => `${esc(p.name)}${p.script ? ` <span class="lockup-script">${esc(p.script)}</span>` : ""}`;
  const prices = (p) => Object.values(p.prices).filter((n) => n != null);
  const soldOut = (p) => Object.keys(p.prices).every((s) => p.prices[s] == null || p.stock[s] === 0);
  const isNapkin = (p) => !!p && p.kind === "napkin";
  const sizeLabel = (p, s) => (isNapkin(p) ? C.words.napkin_size_label : C.words[`size_${s}_label`]) || s;
  const priceLine = (p) => { const ps = prices(p); return !ps.length ? "" : isNapkin(p) ? `Set of 4, ${rand(Math.min(...ps))}` : `From ${rand(Math.min(...ps))}`; };
  // What a size's stock means to a shopper.
  function avail(p, s) {
    const st = p.stock[s];
    if (p.prices[s] == null) return ["Not available", "is-out"];
    if (st === 0) return ["Sold out", "is-out"];
    if (st != null && st <= C.settings.low_stock_at) return [`Only ${st} left`, "is-low"];
    return ["Available", ""];
  }

  function apply() {
    // the contact email comes from Settings; nothing shows until there is one
    const mail = String(C.settings.contact_email || "").trim();
    $$("[data-contact]").forEach((el) => {
      const appearing = el.hidden && mail;
      el.hidden = !mail;
      // the browser can't jump to a hidden section, so a link to #contact needs a second go once it shows
      if (appearing && el.id && location.hash === `#${el.id}`) requestAnimationFrame(() => el.scrollIntoView());
    });
    $$("[data-contact-link]").forEach((a) => {
      a.hidden = !mail;
      if (!mail) return;
      // the address itself opens an email; the footer link goes to the Questions section
      if ("contactText" in a.dataset) { a.href = `mailto:${mail}`; a.textContent = mail; }
    });
    $$("[data-w]").forEach((el) => { const k = el.dataset.w; if (k in C.words) el.innerHTML = fmt(C.words[k]); });
    $$("[data-wb]").forEach((el) => { const k = el.dataset.wb; if (k in C.words) el.innerHTML = fmt(C.words[k], true); });
    $$("[data-card]").forEach((li) => {
      const p = product(li.dataset.card);
      if (!p) return;
      li.hidden = !p.visible;
      $$('[data-pf="lockup"]', li).forEach((el) => { el.innerHTML = lockup(p); });
      $$('[data-pf="from"]', li).forEach((el) => { el.textContent = priceLine(p); });
      const flag = $('[data-pf="flag"]', li);
      flag.hidden = !soldOut(p);
      flag.textContent = "Sold out";
    });
    $$("[data-row]").forEach((row) => {
      const p = product(row.dataset.row);
      if (!p) return;
      row.hidden = !p.visible;
      $$('[data-pf="lockup"]', row).forEach((el) => { el.innerHTML = lockup(p); });
      const d = $('[data-pf="description"]', row);
      if (d) d.innerHTML = fmt(p.description);
      $$("[data-price-for]", row).forEach((el) => { const n = p.prices[el.dataset.priceFor]; el.textContent = n == null ? "" : rand(n); });
      $$("[data-avail-for]", row).forEach((el) => {
        const [text, cls] = avail(p, el.dataset.availFor);
        el.textContent = text;
        el.className = el.className.replace(/\bis-(out|low)\b/g, "").trim();
        if (cls) el.classList.add(cls);
      });
    });
    $$("[data-size-from]").forEach((el) => {
      const ps = C.products.filter((p) => p.visible && !isNapkin(p)).map((p) => p.prices[el.dataset.sizeFrom]).filter((n) => n != null);
      if (ps.length) el.textContent = rand(Math.min(...ps));
    });
    $$("[data-product]").forEach((box) => {
      const p = product(box.dataset.product);
      if (!p) return;
      $$('[data-pf="lockup"]', box).forEach((el) => { el.innerHTML = lockup(p); });
      $$('[data-pf="description"]', box).forEach((el) => { el.innerHTML = fmt(p.description); });
      $$("[data-price-for]", box).forEach((el) => { const n = p.prices[el.dataset.priceFor]; el.textContent = n == null ? "Not available" : rand(n); });
      $$("[data-avail-for]", box).forEach((el) => {
        const [text, cls] = avail(p, el.dataset.availFor);
        el.textContent = text;
        el.className = el.className.replace(/\bis-(out|low)\b/g, "").trim();
        if (cls) el.classList.add(cls);
      });
      updateStock(box);
    });
    renderBag();
    window.TWD = { content: C, avail, lockup, rand, fmt, sizeLabel, isNapkin };
    document.dispatchEvent(new CustomEvent("twd:content"));
  }

  async function loadContent() {
    let preview = !API && store.get("twd-preview");
    if (preview) {
      const want = C.products.map((p) => p.id).sort().join();
      const have = (preview.products || []).map((p) => p.id).sort().join();
      const words = Object.keys(C.words).every((k) => k in (preview.words || {}));
      if (want !== have || !words) { store.del("twd-preview"); store.del("twd-preview-admin"); preview = null; }
    }
    if (preview) {
      C = preview;
      const flag = $("[data-preview-flag]");
      if (flag) flag.hidden = false;
      apply();
      return;
    }
    if (!API) { apply(); return; }
    const cached = store.get("twd-content");
    if (cached && cached.data && Date.now() - cached.t < 864e5) { C = cached.data; apply(); }
    else apply();
    try {
      const r = await fetch(`${API}?action=content`);
      const data = await r.json();
      if (data.ok) { C = data; store.set("twd-content", { t: Date.now(), data }); apply(); }
    } catch { /* keep built-in or cached content */ }
  }

  // ================================================================ menu (a <details>, works without script)
  const menu = $("[data-menu]");
  if (menu) {
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menu.open) { menu.open = false; $("summary", menu).focus(); } });
    document.addEventListener("click", (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    $$("a", menu).forEach((a) => a.addEventListener("click", () => { menu.open = false; }));
  }

  // ================================================================ gallery
  $$("[data-gallery]").forEach((g) => {
    const main = $(".gallery-main img", g);
    $$("[data-thumb]", g).forEach((t) => t.addEventListener("click", () => {
      const id = t.dataset.thumb;
      main.src = `img/w/${id}-1024.jpg`;
      main.srcset = `img/w/${id}-560.jpg 560w, img/w/${id}-1024.jpg 1024w`;
      main.alt = t.dataset.alt;
      main.classList.toggle("is-swapping", false); void main.offsetWidth; main.classList.add("is-swapping");
      $$("[data-thumb]", g).forEach((o) => o.setAttribute("aria-pressed", String(o === t)));
    }));
  });

  // ================================================================ stock on product pages
  function updateStock(box) {
    const p = product(box.dataset.product);
    const form = $("[data-buy]", box);
    const wl = $("[data-waitlist]", box);
    const msg = $("[data-stock-msg]", box);
    const bar = $("[data-buy-bar]", box);
    if (!p || !form) return;
    $$('input[name="size"]', box).forEach((r) => {
      const out = p.prices[r.value] == null || p.stock[r.value] === 0;
      r.closest(".size-row2").classList.toggle("is-out", out);
    });
    const size = $('input[name="size"]:checked', box).value;
    const st = p.stock[size];
    const qty = $('input[name="qty"]', form);
    qty.max = st == null ? 10 : Math.max(1, Math.min(10, st));
    if (!p.visible || p.prices[size] == null) {
      bar.hidden = true; wl.hidden = true;
      msg.textContent = !p.visible ? "This design isn’t available right now." : "This size isn’t available.";
      msg.className = "stock-msg";
    } else if (st === 0) {
      bar.hidden = true; wl.hidden = false; msg.textContent = "";
    } else {
      bar.hidden = false; wl.hidden = true;
      msg.textContent = st != null && st <= C.settings.low_stock_at ? (isNapkin(p) ? `Only ${st} sets left.` : `Only ${st} left in this size.`) : "";
    }
  }

  $$("[data-product]").forEach((box) => {
    const form = $("[data-buy]", box);
    const qty = $('input[name="qty"]', form);
    const msg = $("[data-buy-msg]", form);
    $$('input[name="size"]', box).forEach((r) => r.addEventListener("change", () => { updateStock(box); qty.value = 1; msg.textContent = ""; }));
    $$("[data-qty]", form).forEach((b) => b.addEventListener("click", () => {
      qty.value = Math.max(1, Math.min(Number(qty.max) || 10, (Number(qty.value) || 1) + Number(b.dataset.qty)));
    }));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const p = product(form.dataset.id);
      const size = $('input[name="size"]:checked', box).value;
      const st = p.stock[size];
      const items = bagRead();
      const key = `${p.id}-${size}`;
      const found = items.find((i) => i.key === key);
      const inBag = found ? found.qty : 0;
      const cap = Math.min(10, st == null ? 10 : st);
      const add = Math.min(Math.max(1, Number(qty.value) || 1), cap - inBag);
      if (add <= 0) { msg.textContent = `You already have all ${cap} we have in your bag.`; return; }
      if (found) found.qty += add;
      else items.push({ key, id: p.id, size, qty: add, img: form.dataset.img });
      bagWrite(items);
      $$("[data-bag-count]").forEach((c) => { c.classList.toggle("is-bump", false); void c.offsetWidth; c.classList.add("is-bump"); });
      msg.innerHTML = `Added to your bag. <button type="button">View bag</button>`;
      $("button", msg).addEventListener("click", openBag);
      qty.value = 1;
    });

    const wl = $("[data-waitlist]", box);
    wl.addEventListener("submit", async (e) => {
      e.preventDefault();
      const out = $("[data-waitlist-msg]", wl);
      const email = wl.email.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { out.textContent = "Please check your email address."; wl.email.focus(); return; }
      if (!API) { out.textContent = "The waiting list starts once the shop is connected."; return; }
      out.textContent = "Adding you…";
      try {
        const r = await post({ action: "waitlist", email, id: box.dataset.product, size: $('input[name="size"]:checked', box).value });
        out.textContent = r.ok ? "You’re on the list. We’ll email you when it’s back." : r.error;
        if (r.ok) wl.reset();
      } catch { out.textContent = "That didn’t go through. Please try again."; }
    });
  });

  // ================================================================ bag
  const bagRead = () => (store.get("twd-bag") || []).filter((i) => i && i.id && i.size);
  const bagWrite = (items) => { store.set("twd-bag", items); renderBag(); };
  const bag = $("[data-bag]");
  const scrim = $("[data-scrim]");
  let lastFocus = null;
  if (bag) bag.hidden = false;
  if (scrim) { scrim.hidden = false; scrim.style.pointerEvents = "none"; }

  function openBag() {
    if (!bag) return;
    lastFocus = document.activeElement;
    showView("bag");
    bag.classList.add("is-open"); scrim.classList.add("is-open"); scrim.style.pointerEvents = "auto";
    document.body.classList.add("bag-lock");
    setTimeout(() => $("[data-bag-close]", bag).focus(), 50);
  }
  function closeBag() {
    bag.classList.remove("is-open"); scrim.classList.remove("is-open"); scrim.style.pointerEvents = "none";
    document.body.classList.remove("bag-lock");
    if (lastFocus) lastFocus.focus();
  }
  $$("[data-bag-open]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); openBag(); }));
  $("[data-bag-close]")?.addEventListener("click", closeBag);
  scrim?.addEventListener("click", closeBag);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && bag?.classList.contains("is-open")) closeBag(); });
  if (location.hash === "#bag") setTimeout(openBag, 300);

  function lines() {
    return bagRead().map((it) => {
      const p = product(it.id);
      const price = p ? p.prices[it.size] : null;
      return { ...it, p, price, ok: !!(p && p.visible && price != null) };
    });
  }
  const subtotal = () => lines().filter((l) => l.ok).reduce((n, l) => n + l.price * l.qty, 0);
  function shippingFor(delivery, sub) {
    if (delivery === "pickup") return 0;
    const free = C.settings.free_shipping_from;
    return free != null && sub >= free ? 0 : C.settings.shipping_fee;
  }

  function renderBag() {
    const ls = lines();
    const count = ls.reduce((n, l) => n + l.qty, 0);
    $$("[data-bag-count]").forEach((c) => { c.textContent = count; });
    const list = $("[data-bag-list]");
    if (!list) return;
    list.innerHTML = "";
    ls.forEach((l, idx) => {
      const li = document.createElement("li");
      li.className = "bag-item";
      const name = l.p ? `${l.p.name}${l.p.script ? " " + l.p.script : ""}` : "This item";
      li.innerHTML = `<img src="${esc(l.img)}" alt="" width="72" height="90">
        <div><h3>${esc(name)}</h3><p>${l.ok ? esc(isNapkin(l.p) ? `Napkins, set of 4, ${sizeLabel(l.p, l.size)}` : sizeLabel(l.p, l.size)) : "No longer available"}</p>
          <div class="bag-row"><button type="button" data-d="-1" aria-label="One fewer">−</button><span>${l.qty}</span><button type="button" data-d="1" aria-label="One more">+</button><button type="button" class="bag-remove" data-rm>Remove</button></div>
        </div>
        <span class="bag-price">${l.ok ? rand(l.price * l.qty) : ""}</span>`;
      $$("[data-d]", li).forEach((b) => b.addEventListener("click", () => {
        const items = bagRead();
        const st = l.p ? l.p.stock[l.size] : null;
        const cap = Math.min(10, st == null ? 10 : Math.max(1, st));
        items[idx].qty = Math.max(1, Math.min(cap, items[idx].qty + Number(b.dataset.d)));
        bagWrite(items);
      }));
      $("[data-rm]", li).addEventListener("click", () => { const items = bagRead(); items.splice(idx, 1); bagWrite(items); $("[data-bag-close]").focus(); });
      list.append(li);
    });
    const sub = subtotal();
    $("[data-bag-empty]").hidden = ls.length > 0;
    $("[data-bag-foot]").hidden = ls.length === 0;
    $("[data-bag-total]").textContent = rand(sub);
    const free = C.settings.free_shipping_from;
    $("[data-bag-ship]").textContent = free != null && sub >= free
      ? "Free courier delivery in South Africa."
      : `Courier delivery ${rand(C.settings.shipping_fee)}${free != null ? `, free from ${rand(free)}` : ""}.${C.settings.pickup_enabled ? " Or collect locally for free." : ""}`;
    renderSum();
  }

  // ================================================================ checkout
  const co = $("[data-checkout-form]");
  function showView(v) {
    if (!co) return;
    $("[data-bag-view]").hidden = v !== "bag";
    co.hidden = v !== "checkout";
    $("[data-bag-title]").textContent = v === "bag" ? "Your bag" : "Checkout";
  }
  function renderSum() {
    if (!co) return;
    const delivery = co.delivery.value;
    const sub = subtotal();
    const ship = shippingFor(delivery, sub);
    $("[data-ship-courier]").textContent = shippingFor("courier", sub) === 0 ? "free" : rand(C.settings.shipping_fee);
    $("[data-pickup-choice]").hidden = !C.settings.pickup_enabled;
    if (!C.settings.pickup_enabled && delivery === "pickup") co.delivery.value = "courier";
    const courier = co.delivery.value === "courier";
    $("[data-address]").hidden = !courier;
    ["line1", "city", "postcode"].forEach((n) => { co[n].required = courier; });
    $("[data-sum-sub]").textContent = rand(sub);
    $("[data-sum-ship]").textContent = ship === 0 ? "Free" : rand(ship);
    $("[data-sum-total]").textContent = rand(sub + ship);
  }

  // With a Yoco test key, checkout opens only in a tab that was opened with ?testpay, never for shoppers.
  const params = new URLSearchParams(location.search);
  if (params.has("testpay")) try { sessionStorage.setItem("twd-testpay", "1"); } catch {}
  const testPay = () => { try { return sessionStorage.getItem("twd-testpay") === "1"; } catch { return false; } };
  const canPay = () => API && (C.settings.checkout_enabled || (C.settings.checkout_test && testPay()));

  $("[data-checkout]")?.addEventListener("click", () => {
    const note = $("[data-bag-ship]");
    if (!canPay()) {
      note.textContent = "Online payment is being set up. Your bag is saved on this device until checkout opens.";
      return;
    }
    if (lines().some((l) => !l.ok)) { note.textContent = "Please remove the items that are no longer available."; return; }
    showView("checkout");
    renderSum();
    co.first.focus();
  });
  $("[data-checkout-back]")?.addEventListener("click", () => { showView("bag"); $("[data-checkout]").focus(); });
  co?.addEventListener("change", (e) => { if (e.target.name === "delivery") renderSum(); });

  co?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("[data-checkout-error]");
    err.textContent = "";
    const bad = $$("input[required]", co).find((i) => !i.value.trim() || (i.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(i.value.trim())));
    if (bad) {
      err.textContent = bad.type === "email" ? "Please check your email address." : `Please fill in: ${bad.closest("label").querySelector("span").textContent.toLowerCase()}.`;
      bad.focus();
      return;
    }
    const btn = $("[data-pay]");
    btn.disabled = true; btn.textContent = "Taking you to Yoco…";
    try {
      const f = Object.fromEntries(new FormData(co));
      const r = await post({
        action: "checkout",
        items: bagRead().map(({ id, size, qty }) => ({ id, size, qty })),
        customer: { first: f.first, last: f.last, email: f.email, phone: f.phone },
        delivery: f.delivery,
        address: { line1: f.line1, line2: f.line2, city: f.city, postcode: f.postcode, province: f.province },
        base: location.href.replace(/[#?].*$/, "").replace(/[^/]*$/, ""),
      });
      if (!r.ok) throw new Error(r.error || "Checkout could not start.");
      store.set("twd-last-order", r.order);
      location.assign(r.pay_url);
    } catch (ex) {
      err.textContent = ex.message && !/fetch|network/i.test(ex.message) ? ex.message : "That didn’t go through. Please check your connection and try again.";
      btn.disabled = false; btn.textContent = "Pay securely with Yoco";
    }
  });

  async function post(body) {
    const r = await fetch(API, { method: "POST", body: JSON.stringify(body) });
    return r.json();
  }

  // ================================================================ back from Yoco without paying
  if (params.get("payment") === "failed") {
    const out = $("[data-pay-failed]");
    if (out) out.hidden = false;
  }
  // the browser can bring this page back as it was left: make the button usable again
  window.addEventListener("pageshow", (e) => { const b = $("[data-pay]"); if (e.persisted && b) { b.disabled = false; b.textContent = "Pay securely with Yoco"; } });

  // ================================================================ thank-you page
  // The shop asks Yoco whether the payment went through; it can take a few seconds to show.
  async function confirmPaid(order) {
    const out = $("[data-order-paid]");
    out.textContent = "Confirming your payment…";
    for (const wait of [0, 3000, 6000]) {
      await new Promise((done) => setTimeout(done, wait));
      try {
        const r = await post({ action: "confirm", order });
        if (r.ok && r.paid) { out.textContent = "Your payment has been received."; return; }
      } catch { /* try again */ }
    }
    out.textContent = "Your payment is still being confirmed. We’ll email you as soon as it comes through, so please don’t pay again.";
  }
  const ref = $("[data-order-ref]");
  if (ref) {
    const order = new URLSearchParams(location.search).get("order");
    if (order) { ref.textContent = `Your order number is ${order}.`; store.del("twd-bag"); if (API) confirmPaid(order); }
  }

  // ================================================================ flip cards: hover turns them on a mouse, the button on touch
  $$(".flip-turn").forEach((b) => b.addEventListener("click", () => {
    const li = b.closest(".flip");
    const on = !li.classList.contains("is-flipped");
    li.classList.toggle("is-flipped", on);
    b.setAttribute("aria-pressed", String(on));
  }));

  // ================================================================ waiting lists for napkins and the next batch
  $$("[data-waitlist-general]").forEach((f) => f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = $("[data-waitlist-msg]", f);
    const email = f.email.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { out.textContent = "Please check your email address."; f.email.focus(); return; }
    if (!API) { out.textContent = "The list opens once the shop is connected. Thank you for wanting to hear."; return; }
    out.textContent = "Adding you…";
    try {
      const r = await post({ action: "waitlist", email, id: f.dataset.id, size: "" });
      out.textContent = r.ok ? "You’re on the list. We’ll email you." : r.error;
      if (r.ok) f.reset();
    } catch { out.textContent = "That didn’t go through. Please try again."; }
  }));

  // ================================================================ the one scroll moment
  const reveal = $$("[data-reveal]");
  if (reveal.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -15% 0px" });
    reveal.forEach((el) => io.observe(el));
  } else reveal.forEach((el) => el.classList.add("is-in"));

  window.addEventListener("storage", (e) => { if (e.key === "twd-bag") renderBag(); if (e.key === "twd-preview") loadContent(); });
  loadContent();
})();
