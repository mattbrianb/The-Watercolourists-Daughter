// Shop admin for The Watercolourist's Daughter.
// Connected mode: reads and writes the Google Sheet through the Apps Script web app.
// Preview mode (no api in js/config.js): everything is saved in this browser only, and the
// website in the same browser shows the edits, so Georgia can try things before go-live.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const API = (window.SHOP_CONFIG && window.SHOP_CONFIG.api) || "";
  const PREVIEW = !API;
  const SEED = window.SHOP_SEED;
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const rand = (n) => (n === "" || n == null ? "" : "R" + Math.round(Number(n)).toLocaleString("en-ZA").replace(/[\s,  ]/g, " "));
  const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));
  const yes = (v) => v === true || /^(yes|y|true|1)$/i.test(String(v ?? "").trim());
  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };
  const SIZES = ["small", "large"];
  const sizesOf = (p) => (p.kind === "napkin" ? ["small"] : SIZES);
  const word = (k) => D?.words.find((w) => w.key === k)?.text;
  const sizeName = (p, s) => (p.kind === "napkin" ? word("napkin_size_label") : word(`size_${s}_label`)) || s;
  const fullName = (p) => `${p.name}${p.script ? " " + p.script : ""}${p.kind === "napkin" ? " napkins" : ""}`;

  let D = null; // everything the admin shows
  // the sign-in key from the shop (never the password); it stops working after 6 unused hours
  let token = ls.get("twd-admin-token") || "";
  let me = null;
  try { sessionStorage.removeItem("twd-admin-pass"); } catch {} // from the old one-password sign-in
  let tab = "start";
  let dirty = false;
  let orderFilter = "send";

  // ================================================================ data access
  async function call(op, extra = {}) {
    if (PREVIEW) return previewCall(op, extra);
    const r = await fetch(API, { method: "POST", body: JSON.stringify({ action: "admin", token, op, ...extra }) });
    return r.json();
  }

  function previewSeed() {
    return {
      products: SEED.products.map((p) => ({
        id: p.id, kind: p.kind || "tablecloth", name: p.name, script: p.script || "", description: p.description || "",
        prices: { small: num(p.price_small), large: num(p.price_large) },
        stock: { small: num(p.stock_small), large: num(p.stock_large) }, visible: yes(p.visible),
      })),
      words: SEED.words.map((w) => ({ ...w })),
      settings: SEED.settings.map((s) => ({ ...s })),
      todo: SEED.todo.map((t, i) => ({ row: i + 2, task: t.task, where: t.where, done: yes(t.done) })),
      orders: [], waitlist: [],
      statuses: ["Awaiting payment", "Paid", "Sent", "Collected", "Cancelled", "Payment failed"],
      checkout_enabled: false, sandbox: true,
    };
  }
  function previewPublish(state) {
    ls.set("twd-preview-admin", state);
    const s = Object.fromEntries(state.settings.map((x) => [x.key, x.value]));
    ls.set("twd-preview", {
      words: Object.fromEntries(state.words.map((w) => [w.key, w.text])),
      products: state.products,
      settings: {
        shipping_fee: num(s.shipping_fee) || 0, free_shipping_from: num(s.free_shipping_from),
        pickup_enabled: yes(s.pickup_enabled), low_stock_at: num(s.low_stock_at) || 0, contact_email: s.contact_email || "", checkout_enabled: false,
      },
    });
  }
  function checkNum(v, what, whole) {
    if (v === "" || v == null) return null;
    const n = Number(String(v).replace(/[R\s,]/g, ""));
    if (isNaN(n) || n < 0 || (whole && n % 1)) throw new Error(`${what} must be a number (or left empty).`);
    return n;
  }
  function previewCall(op, x) {
    let st = ls.get("twd-preview-admin");
    // a preview saved before the products or wording were restructured is started again
    const fresh = previewSeed();
    if (st && (st.products.map((p) => p.id).sort().join() !== fresh.products.map((p) => p.id).sort().join() || !fresh.words.every((w) => st.words.some((x) => x.key === w.key)))) st = null;
    st = st || fresh;
    try {
      if (op === "load") return { ok: true, ...st };
      if (op === "saveProduct") {
        const i = st.products.findIndex((p) => p.id === x.product.id);
        const p = x.product;
        if (!String(p.name).trim()) throw new Error("The product needs a name.");
        st.products[i] = {
          ...st.products[i], name: p.name.trim(), script: p.script.trim(), description: p.description, visible: !!p.visible,
          prices: Object.fromEntries(SIZES.map((s) => [s, checkNum(p.prices[s], "Price")])),
          stock: Object.fromEntries(SIZES.map((s) => [s, checkNum(p.stock[s], "Stock", true)])),
        };
      }
      if (op === "saveWords") st.words.forEach((w) => { if (w.key in x.words) w.text = x.words[w.key]; });
      if (op === "saveSettings") st.settings.forEach((s) => { if (s.key in x.settings) s.value = x.settings[s.key]; });
      if (op === "saveTodo") { const t = st.todo.find((t) => t.row === x.row); if (t) t.done = !!x.value; }
      if (op === "addTodo") {
        if (!x.task.trim()) throw new Error("Write the task first.");
        st.todo.push({ row: Math.max(1, ...st.todo.map((t) => t.row)) + 1, task: x.task.trim(), where: x.where || "", done: false });
      }
      previewPublish(st);
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  async function load() {
    const r = await call("load");
    if (!r.ok) {
      if (r.must_change) { askNewPassword(); return false; }
      if (r.auth === false) { signOut(r.error); return false; }
      toast(r.error, true);
      return false;
    }
    D = r;
    if (r.me) me = r.me;
    return true;
  }

  // ================================================================ start up
  async function boot() {
    const mode = $("[data-mode]");
    if (PREVIEW) {
      mode.hidden = false;
      mode.innerHTML = `<strong>Preview mode.</strong> Your changes are saved in this browser only, and the website shows them on this device. Once Matt connects the Google Sheet, changes go live for everyone. <button type="button" data-reset>Start the preview again</button>`;
      $("[data-reset]").addEventListener("click", () => {
        if (!confirm("Clear all your preview changes and go back to the starting wording and prices?")) return;
        ls.del("twd-preview-admin"); ls.del("twd-preview"); location.reload();
      });
      if (!ls.get("twd-preview-admin")) previewPublish(previewSeed());
      await load();
      showApp();
      return;
    }
    if (!token) { showLogin(); return; }
    if (await load()) showApp();
  }

  function showLogin(msg) {
    $("[data-app]").hidden = true; $("[data-choose]").hidden = true; $("[data-signout]").hidden = true;
    $("[data-login]").hidden = false;
    $("[data-login-error]").textContent = msg || "";
    const f = $("[data-login-form]");
    (f.username.value ? f.password : f.username).focus();
  }

  $("[data-login-form]").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = $("button", f);
    btn.disabled = true; btn.textContent = "Signing in…";
    $("[data-login-error]").textContent = "";
    try {
      const r = await call("login", { username: f.username.value.trim(), password: f.password.value });
      if (!r.ok) { $("[data-login-error]").textContent = r.error; f.password.select(); return; }
      token = r.token; me = r.me; ls.set("twd-admin-token", token);
      f.password.value = "";
      $("[data-login]").hidden = true;
      if (me.must_change) askNewPassword();
      else if (await load()) showApp();
    } catch { $("[data-login-error]").textContent = "Couldn’t reach the shop. Check your internet connection and try again."; }
    finally { btn.disabled = false; btn.textContent = "Sign in"; }
  });

  // first sign-in, or a password someone else set: choose your own before anything else
  function askNewPassword() {
    $("[data-app]").hidden = true; $("[data-login]").hidden = true;
    $("[data-choose]").hidden = false; $("[data-signout]").hidden = false;
    const f = $("[data-choose-form]");
    f.username.value = me?.username || "";
    f.next.focus();
  }
  $("[data-choose-form]").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, err = $("[data-choose-error]"), btn = $("button", f);
    err.textContent = "";
    if (f.next.value !== f.again.value) { err.textContent = "The two passwords don’t match. Type them again."; f.again.select(); return; }
    btn.disabled = true; btn.textContent = "Saving…";
    try {
      const r = await call("changePassword", { next: f.next.value });
      if (!r.ok) { err.textContent = r.error; return; }
      token = r.token; me = r.me; ls.set("twd-admin-token", token);
      f.reset();
      $("[data-choose]").hidden = true;
      if (await load()) { showApp(); toast("Your password is saved."); }
    } catch { err.textContent = "Couldn’t reach the shop. Check your internet connection and try again."; }
    finally { btn.disabled = false; btn.textContent = "Save my password"; }
  });

  function signOut(msg) {
    if (token && !PREVIEW) call("logout").catch(() => {});
    token = ""; me = null; D = null; dirty = false;
    ls.del("twd-admin-token");
    showLogin(msg);
  }
  $("[data-signout]").addEventListener("click", () => {
    if (dirty && !confirm("You have changes that aren’t saved. Sign out anyway?")) return;
    signOut("You’re signed out.");
  });

  let wired = false;
  function showApp() {
    $("[data-app]").hidden = false;
    $("[data-signout]").hidden = PREVIEW;
    if (!PREVIEW && !D.checkout_enabled) {
      const mode = $("[data-mode]");
      mode.hidden = false;
      mode.innerHTML = "<strong>Payments are not switched on yet.</strong> Customers can browse and fill their bag, but can’t pay until Matt connects Yoco.";
    } else if (!PREVIEW && D.sandbox) {
      const mode = $("[data-mode]");
      mode.hidden = false;
      mode.innerHTML = "<strong>Test payments.</strong> Yoco is in test mode: no real money moves, and customers can’t pay yet.";
    }
    const tabs = $$("[data-tab]");
    if (!wired) tabs.forEach((b) => b.addEventListener("click", () => go(b.dataset.tab)));
    wired = true;
    const hash = location.hash.slice(1);
    go(tabs.some((b) => b.dataset.tab === hash) ? hash : "start", true);
  }

  function go(t, force) {
    if (dirty && !force && !confirm("You have changes that aren’t saved. Leave without saving?")) return;
    dirty = false;
    tab = t;
    $$("[data-tab]").forEach((b) => (b.dataset.tab === t ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    history.replaceState(null, "", `#${t}`);
    render();
    window.scrollTo({ top: 0 });
  }
  window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  function render() {
    const toSend = D.orders.filter((o) => o.status === "Paid").length;
    const pill = $("[data-orders-count]");
    pill.hidden = !toSend; pill.textContent = toSend;
    const panel = $("[data-panel]");
    panel.innerHTML = ({ start, products, words, orders, waitlist, settings, account, help })[tab]();
    ({ start: wireStart, products: wireProducts, words: wireWords, orders: wireOrders, waitlist: wireWaitlist, settings: wireSettings, account: wireAccount, help: () => {} })[tab](panel);
    $$("input, textarea, select", panel).forEach((el) => el.addEventListener("input", () => { if (!el.closest("[data-nodirty]")) dirty = true; }));
    $$("textarea", panel).forEach(autosize);
  }
  function autosize(t) {
    const fit = () => { t.style.height = "auto"; t.style.height = `${t.scrollHeight + 2}px`; };
    t.addEventListener("input", fit);
    requestAnimationFrame(fit);
  }

  let toastTimer;
  function toast(msg, bad) {
    const t = $("[data-toast]");
    t.textContent = msg;
    t.classList.toggle("is-bad", !!bad);
    t.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("is-on"), bad ? 6000 : 3000);
  }
  const savedMsg = () => (PREVIEW ? "Saved in your preview." : "Saved. The website updates within about a minute.");

  async function save(btn, op, extra, after) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = "Saving…";
    try {
      const r = await call(op, extra);
      if (!r.ok) { toast(r.error || "That didn’t save.", true); return false; }
      dirty = false;
      if (after) after();
      await load();
      toast(savedMsg());
      return true;
    } catch {
      toast("Couldn’t reach the shop. Check your internet connection and try again.", true);
      return false;
    } finally {
      btn.disabled = false; btn.textContent = label;
    }
  }

  // ================================================================ start here
  const PAID = ["Paid", "Sent", "Collected"];
  const money = (list) => list.reduce((n, o) => n + (Number(o.total) || 0), 0);
  function start() {
    const soldOut = [], low = [];
    const lowAt = num(D.settings.find((s) => s.key === "low_stock_at")?.value) || 0;
    D.products.forEach((p) => sizesOf(p).forEach((s) => {
      const n = p.stock[s];
      const name = `${fullName(p)}, ${sizeName(p, s)}`;
      if (n === 0) soldOut.push(name); else if (n != null && n <= lowAt) low.push(`${name} (${n} left)`);
    }));
    const paid = D.orders.filter((o) => PAID.includes(o.status));
    const toSend = D.orders.filter((o) => o.status === "Paid").length;
    const waiting = D.waitlist.filter((w) => !w.notified).length;
    const month = new Date().toISOString().slice(0, 7);
    const thisMonth = paid.filter((o) => String(o.created).startsWith(month));
    // what has sold, counted from the lines of every paid order
    const sold = {};
    paid.forEach((o) => (o.lines || []).forEach((l) => { const k = `${l.name}, ${l.label}`; sold[k] = (sold[k] || 0) + (Number(l.qty) || 0); }));
    const soldRows = Object.entries(sold).sort((a, b) => b[1] - a[1]);
    const todo = D.todo;
    const left = todo.filter((t) => !t.done).length;
    return `
      <h1>Start here</h1>
      <div class="a-grid3">
        <button type="button" class="a-stat" data-go="orders"><span class="a-stat-n">${toSend}</span><span>${toSend === 1 ? "order" : "orders"} to send</span></button>
        <button type="button" class="a-stat" data-go="orders"><span class="a-stat-n">${rand(money(paid)) || "R0"}</span><span>paid, from ${paid.length} ${paid.length === 1 ? "order" : "orders"}</span></button>
        <button type="button" class="a-stat" data-go="waitlist"><span class="a-stat-n">${waiting}</span><span>waiting for a restock</span></button>
      </div>
      ${soldOut.length || low.length ? `<div class="a-card a-note">
        ${soldOut.length ? `<p><strong>Sold out:</strong> ${soldOut.map(esc).join("; ")}</p>` : ""}
        ${low.length ? `<p><strong>Running low:</strong> ${low.map(esc).join("; ")}</p>` : ""}
      </div>` : ""}
      <section class="a-card">
        <h2>Sales</h2>
        ${paid.length ? `
        <p class="a-hint">This month: ${rand(money(thisMonth)) || "R0"} from ${thisMonth.length} ${thisMonth.length === 1 ? "order" : "orders"}. Since the start: ${rand(money(paid))} from ${paid.length}.</p>
        <table class="a-table"><thead><tr><th scope="col">What has sold</th><th scope="col" class="a-num">How many</th></tr></thead>
        <tbody>${soldRows.map(([k, n]) => `<tr><td>${esc(k)}</td><td class="a-num">${n}</td></tr>`).join("")}</tbody></table>`
        : `<p class="a-hint">${PREVIEW ? "Sales will show here once the shop is connected and customers can pay." : "No paid orders yet. They’ll be counted here as they come in."}</p>`}
      </section>
      <section class="a-card">
        <h2>Stock</h2>
        <table class="a-table"><thead><tr><th scope="col">Product</th><th scope="col">Size</th><th scope="col" class="a-num">In stock</th></tr></thead>
        <tbody>${D.products.map((p) => sizesOf(p).map((s) => `<tr><td>${esc(fullName(p))}</td><td>${esc(sizeName(p, s))}</td><td class="a-num">${p.stock[s] == null ? "not counted" : p.stock[s]}</td></tr>`).join("")).join("")}</tbody></table>
        <button type="button" class="a-link" data-go="products">Change stock or prices</button>
      </section>
      <section class="a-card">
        <h2>Your to-do list</h2>
        <p class="a-hint">${left ? `${left} still to do. Tick each one when it’s done.` : "All done. Lovely."}</p>
        <ul class="a-todo" data-nodirty>
          ${todo.map((t) => `<li><label class="a-check"><input type="checkbox" data-todo="${t.row}"${t.done ? " checked" : ""}> <span>${esc(t.task)}</span></label>${t.where ? `<button type="button" class="a-link" data-go="${tabFor(t.where)}">Go to ${esc(t.where)}</button>` : ""}</li>`).join("")}
        </ul>
        <form class="a-inline" data-add-todo data-nodirty>
          <label class="a-field a-grow"><span>Add something to remember</span><input name="task" maxlength="200"></label>
          <button class="a-btn a-btn-quiet" type="submit">Add</button>
        </form>
      </section>`;
  }
  const tabFor = (where) => ({ Products: "products", Words: "words", Wording: "words", Settings: "settings", Orders: "orders" })[where] || "start";
  function wireStart(panel) {
    $$("[data-go]", panel).forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
    $$("[data-todo]", panel).forEach((c) => c.addEventListener("change", async () => {
      const r = await call("saveTodo", { row: Number(c.dataset.todo), value: c.checked });
      if (!r.ok) { toast(r.error, true); c.checked = !c.checked; return; }
      await load(); render();
    }));
    $("[data-add-todo]", panel).addEventListener("submit", async (e) => {
      e.preventDefault();
      await save($("button", e.target), "addTodo", { task: e.target.task.value, where: "" });
      render();
    });
  }

  // ================================================================ products
  function products() {
    return `
      <h1>Products and stock</h1>
      <p class="a-hint">Tablecloths first, then the napkin sets. Change a name, description, price or stock count, then press <strong>Save</strong> under that product. Leave a stock box empty if you don’t want it counted; set it to 0 to show “sold out” and open the waiting list. Stock goes down by itself when someone pays.</p>
      ${D.products.map((p) => `
      <form class="a-card a-product" data-product="${esc(p.id)}">
        <div class="a-product-head">
          <img src="../img/w/${esc((SEED.covers || {})[p.id] || "p21")}-560.jpg" alt="" width="96" height="120">
          <div>
            <h2>${esc(p.name)}${p.script ? ` <span class="a-script">${esc(p.script)}</span>` : ""}</h2>
            <p class="a-hint">${p.kind === "napkin" ? "Napkins, sold as a set of 4" : "Tablecloth"}</p>
            <a class="a-link" href="../${esc(p.id)}.html" target="_blank" rel="noopener">See its page</a>
          </div>
        </div>
        <div class="a-row2">
          <label class="a-field"><span>Name</span><input name="name" value="${esc(p.name)}" required></label>
          <label class="a-field"><span>Palette word in script <em>(optional, e.g. Vintage)</em></span><input name="script" value="${esc(p.script)}"></label>
        </div>
        <label class="a-field"><span>Description</span><textarea name="description" rows="4">${esc(p.description)}</textarea></label>
        <table class="a-sizes">
          <thead><tr><th scope="col">Size</th><th scope="col">Price (rand)</th><th scope="col">In stock</th></tr></thead>
          <tbody>${sizesOf(p).map((s) => `<tr>
            <th scope="row">${esc(sizeName(p, s))}</th>
            <td><input aria-label="Price for ${esc(sizeName(p, s))}" name="price_${s}" inputmode="decimal" value="${p.prices[s] ?? ""}"></td>
            <td><input aria-label="Stock for ${esc(sizeName(p, s))}" name="stock_${s}" inputmode="numeric" value="${p.stock[s] ?? ""}" placeholder="not counted"></td>
          </tr>`).join("")}</tbody>
        </table>
        <label class="a-check"><input type="checkbox" name="visible"${p.visible ? " checked" : ""}> <span>Show this product on the website</span></label>
        <div class="a-actions"><button class="a-btn" type="submit">Save ${esc(fullName(p))}</button></div>
      </form>`).join("")}`;
  }
  function wireProducts(panel) {
    $$("[data-product]", panel).forEach((f) => f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const product = {
        id: f.dataset.product, name: f.elements.name.value, script: f.elements.script.value, description: f.elements.description.value, visible: f.elements.visible.checked,
        prices: Object.fromEntries(SIZES.map((s) => [s, f.elements[`price_${s}`] ? f.elements[`price_${s}`].value.trim() : ""])),
        stock: Object.fromEntries(SIZES.map((s) => [s, f.elements[`stock_${s}`] ? f.elements[`stock_${s}`].value.trim() : ""])),
      };
      if (await save($('button[type="submit"]', f), "saveProduct", { product })) render();
    }));
  }

  // ================================================================ wording
  function words() {
    const pages = [...new Set(D.words.map((w) => w.page))];
    return `
      <h1>Wording</h1>
      <div class="a-card a-note">
        <p>Change any text, then press <strong>Save wording</strong> at the bottom.</p>
        <p>Little tricks: put a word between stars for italics, like <code>*Lindy Acton*</code>. Leave an empty line to start a new paragraph. <code>{free_from}</code> and <code>{shipping_fee}</code> show the amounts from Delivery and settings, so they stay right if you change them.</p>
      </div>
      <form data-words>
        ${pages.map((pg) => `<section class="a-card"><h2>${esc(pg)}</h2>
          ${D.words.filter((w) => w.page === pg).map((w) => `<label class="a-field"><span>${esc(w.label)}</span><textarea name="${esc(w.key)}" rows="2">${esc(w.text)}</textarea></label>`).join("")}
        </section>`).join("")}
        <div class="a-sticky"><button class="a-btn" type="submit">Save wording</button></div>
      </form>`;
  }
  function wireWords(panel) {
    const f = $("[data-words]", panel);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const words = {};
      D.words.forEach((w) => { if (f[w.key].value !== w.text) words[w.key] = f[w.key].value; });
      if (!Object.keys(words).length) { toast("Nothing has changed yet."); return; }
      await save($('button[type="submit"]', f), "saveWords", { words });
    });
  }

  // ================================================================ orders
  const FILTERS = [
    ["send", "To send", (o) => o.status === "Paid"],
    ["sent", "Sent", (o) => o.status === "Sent"],
    ["collected", "Collected", (o) => o.status === "Collected"],
    ["unpaid", "Not paid", (o) => o.status === "Awaiting payment" || o.status === "Payment failed"],
    ["all", "All", () => true],
  ];
  function orders() {
    const f = FILTERS.find((x) => x[0] === orderFilter) || FILTERS[0];
    const list = D.orders.filter(f[2]);
    return `
      <h1>Orders</h1>
      <p class="a-hint">Paid orders arrive here and by email. When a parcel has gone, press <strong>Mark as sent</strong>: the customer is emailed that it is on its way, with the tracking number if you added one. “Not paid” means someone started checkout and didn’t finish.</p>
      <div class="a-filter" role="group" aria-label="Show">
        ${FILTERS.map(([id, label, test]) => `<button type="button" data-filter="${id}" aria-pressed="${orderFilter === id}">${label} <span class="a-count">${D.orders.filter(test).length}</span></button>`).join("")}
      </div>
      <label class="a-field a-search" data-nodirty><span>Find an order by name, email or order number</span><input type="search" data-search autocomplete="off"></label>
      ${list.length ? list.map((o) => {
        const pickup = /pick-up/i.test(o.delivery || "");
        const next = o.status === "Paid" ? (pickup ? "Collected" : "Sent") : "";
        return `
      <form class="a-card a-order" data-order="${esc(o.order_id)}" data-find="${esc(`${o.order_id} ${o.name} ${o.email}`.toLowerCase())}">
        <div class="a-order-head">
          <h2>${esc(o.order_id)}</h2>
          <span class="a-status" data-s="${esc(o.status)}">${esc(o.status)}</span>
        </div>
        <p class="a-hint">${esc(o.created)}</p>
        <div class="a-row2">
          <div>
            <p class="a-items">${esc(o.items).replace(/\n/g, "<br>")}</p>
            <p>Subtotal ${rand(o.subtotal)}, delivery ${Number(o.shipping) ? rand(o.shipping) : "free"}, <strong>total ${rand(o.total)}</strong></p>
          </div>
          <div>
            <p><strong>${esc(o.name)}</strong><br><a href="mailto:${esc(o.email)}">${esc(o.email)}</a>${o.phone ? `<br>${esc(o.phone)}` : ""}</p>
            <p>${esc(o.delivery)}${o.address ? `<br>${esc(o.address)}` : ""}</p>
          </div>
        </div>
        <div class="a-row2">
          <label class="a-field"><span>Status</span><select name="status">${D.statuses.map((s) => `<option${s === o.status ? " selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
          ${pickup ? "" : `<label class="a-field"><span>Tracking number <em>(optional)</em></span><input name="tracking" value="${esc(o.tracking || "")}"></label>`}
        </div>
        <label class="a-field"><span>Notes (only you see these)</span><input name="notes" value="${esc(o.notes || "")}"></label>
        <div class="a-actions">
          <button class="a-btn a-btn-quiet" type="submit">Save changes</button>
          ${next ? `<button class="a-btn" type="button" data-next="${next}">Mark as ${next.toLowerCase()}</button>` : ""}
        </div>
      </form>`; }).join("") : `<div class="a-card"><p>${orderFilter === "send" ? "Nothing to send right now." : PREVIEW ? "Orders will appear here once the shop is connected and customers can pay." : "No orders here."}</p></div>`}
      <p class="a-hint" data-none hidden>No order matches that.</p>`;
  }
  function wireOrders(panel) {
    $$("[data-filter]", panel).forEach((b) => b.addEventListener("click", () => { orderFilter = b.dataset.filter; render(); }));
    const search = $("[data-search]", panel);
    search.addEventListener("input", () => {
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      $$("[data-order]", panel).forEach((f) => { f.hidden = !!q && !f.dataset.find.includes(q); if (!f.hidden) shown++; });
      $("[data-none]", panel).hidden = !q || shown > 0;
      dirty = false;
    });
    const send = async (f, btn, status) => {
      const r = await call("saveOrder", { order_id: f.dataset.order, status, notes: f.elements.notes.value, tracking: f.elements.tracking ? f.elements.tracking.value : undefined });
      if (!r.ok) { toast(r.error || "That didn’t save.", true); return; }
      dirty = false;
      await load();
      toast(r.emailed ? "Saved. The customer has been emailed that it’s on its way." : "Saved.");
      render();
    };
    $$("[data-order]", panel).forEach((f) => {
      f.addEventListener("submit", (e) => { e.preventDefault(); send(f, null, f.elements.status.value); });
      $("[data-next]", f)?.addEventListener("click", (e) => send(f, e.target, e.target.dataset.next));
    });
  }

  // ================================================================ waiting list
  function waitlist() {
    const list = D.waitlist.slice().reverse();
    return `
      <h1>Waiting list</h1>
      <p class="a-hint">People who asked to hear when a sold-out size comes back. When the new batch is in, email them, then tick <strong>Emailed</strong>.</p>
      ${list.length ? `<div class="a-card">
        <button type="button" class="a-btn a-btn-quiet" data-copy>Copy the emails still waiting</button>
        <table class="a-table"><thead><tr><th scope="col">Email</th><th scope="col">Wants</th><th scope="col">Since</th><th scope="col">Emailed</th></tr></thead>
        <tbody data-nodirty>${list.map((w) => `<tr><td>${esc(w.email)}</td><td>${esc(w.product)}${w.size ? `, ${esc(w.size)}` : ""}</td><td>${esc(w.created)}</td><td><input type="checkbox" aria-label="Emailed ${esc(w.email)}" data-wl="${w.row}"${w.notified ? " checked" : ""}></td></tr>`).join("")}</tbody></table>
      </div>` : `<div class="a-card"><p>${PREVIEW ? "Sign-ups will appear here once the shop is connected." : "No one is waiting yet."}</p></div>`}`;
  }
  function wireWaitlist(panel) {
    $("[data-copy]", panel)?.addEventListener("click", async () => {
      const emails = [...new Set(D.waitlist.filter((w) => !w.notified).map((w) => w.email))].join(", ");
      try { await navigator.clipboard.writeText(emails); toast("Emails copied. Paste them into the BCC line of your email."); }
      catch { prompt("Copy these emails:", emails); }
    });
    $$("[data-wl]", panel).forEach((c) => c.addEventListener("change", async () => {
      const r = await call("saveWaitlist", { row: Number(c.dataset.wl), value: c.checked });
      if (!r.ok) { toast(r.error, true); c.checked = !c.checked; return; }
      await load();
    }));
  }

  // ================================================================ settings
  function settings() {
    return `
      <h1>Delivery and settings</h1>
      <form class="a-card" data-settings>
        ${D.settings.map((s) => s.key === "pickup_enabled"
          ? `<label class="a-field"><span>${esc(s.label)}</span><select name="${esc(s.key)}"><option value="yes"${yes(s.value) ? " selected" : ""}>Yes</option><option value="no"${yes(s.value) ? "" : " selected"}>No</option></select></label>`
          : `<label class="a-field"><span>${esc(s.label)}</span><input name="${esc(s.key)}" value="${esc(s.value)}"${/_email$/.test(s.key) ? ' type="email" autocomplete="email"' : ' inputmode="decimal"'}></label>`).join("")}
        <div class="a-actions"><button class="a-btn" type="submit">Save settings</button></div>
      </form>
      <div class="a-card a-note">
        <h2>Payments</h2>
        <p>${PREVIEW ? "Not connected yet. Matt is setting up Yoco." : !D.checkout_enabled ? "Yoco isn’t switched on yet. Ask Matt." : D.sandbox ? "Yoco is in test mode: no real money moves, and customers can’t pay yet." : "Yoco is live. Money from sales goes to your bank account."}</p>
      </div>`;
  }
  function wireSettings(panel) {
    const f = $("[data-settings]", panel);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const out = {};
      for (const s of D.settings) {
        const v = f[s.key].value.trim();
        if (["shipping_fee", "free_shipping_from", "low_stock_at"].includes(s.key) && v !== "" && isNaN(Number(v.replace(/[R\s,]/g, "")))) {
          toast(`“${s.label}” needs a number.`, true); f[s.key].focus(); return;
        }
        out[s.key] = ["shipping_fee", "free_shipping_from", "low_stock_at"].includes(s.key) ? v.replace(/[R\s,]/g, "") : v;
      }
      await save($('button[type="submit"]', f), "saveSettings", { settings: out });
    });
  }

  // ================================================================ your account
  function account() {
    if (PREVIEW) return `<h1>Your account</h1><div class="a-card a-note"><p>In preview mode there’s no sign-in. Accounts start once the Google Sheet is connected.</p></div>`;
    return `
      <h1>Your account</h1>
      <p class="a-hint">Signed in as <strong>${esc(me?.name || "")}</strong> (username <code>${esc(me?.username || "")}</code>).</p>
      <form class="a-card" data-pw>
        <h2>Change your password</h2>
        <input type="text" name="username" value="${esc(me?.username || "")}" autocomplete="username" hidden>
        <label class="a-field"><span>Current password</span><input type="password" name="current" autocomplete="current-password" required></label>
        <div class="a-row2">
          <label class="a-field"><span>New password <em>(at least 8 characters)</em></span><input type="password" name="next" autocomplete="new-password" minlength="8" required></label>
          <label class="a-field"><span>Type it again</span><input type="password" name="again" autocomplete="new-password" minlength="8" required></label>
        </div>
        <p class="a-hint">Changing it signs you out on your other phones and computers.</p>
        <div class="a-actions"><button class="a-btn" type="submit">Change password</button></div>
      </form>
      <section class="a-card">
        <h2>People who can sign in</h2>
        <div class="a-people" data-people><p class="a-hint">Loading…</p></div>
      </section>
      <form class="a-card" data-add>
        <h2>Add someone</h2>
        <p class="a-hint">Give them a starting password in person or by phone. They choose their own the first time they sign in.</p>
        <div class="a-row2">
          <label class="a-field"><span>Their name</span><input name="name" autocomplete="off" required></label>
          <label class="a-field"><span>Username <em>(no spaces)</em></span><input name="username" autocomplete="off" autocapitalize="none" spellcheck="false" required></label>
        </div>
        <label class="a-field"><span>Starting password <em>(at least 8 characters)</em></span><input name="password" autocomplete="new-password" minlength="8" required></label>
        <div class="a-actions"><button class="a-btn" type="submit">Add</button></div>
      </form>
      <div class="a-actions"><button class="a-btn a-btn-quiet" type="button" data-out2>Sign out</button></div>`;
  }
  function wireAccount(panel) {
    if (PREVIEW) return;
    const pw = $("[data-pw]", panel);
    pw.setAttribute("data-nodirty", "");
    pw.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (pw.next.value !== pw.again.value) { toast("The two new passwords don’t match.", true); pw.again.select(); return; }
      const btn = $('button[type="submit"]', pw), label = btn.textContent;
      btn.disabled = true; btn.textContent = "Saving…";
      try {
        const r = await call("changePassword", { current: pw.current.value, next: pw.next.value });
        if (!r.ok) { toast(r.error, true); return; }
        token = r.token; me = r.me; ls.set("twd-admin-token", token);
        pw.reset();
        toast("Your password is changed.");
      } catch { toast("Couldn’t reach the shop. Check your internet connection and try again.", true); }
      finally { btn.disabled = false; btn.textContent = label; }
    });
    $("[data-out2]", panel).addEventListener("click", () => $("[data-signout]").click());
    const add = $("[data-add]", panel);
    add.setAttribute("data-nodirty", "");
    add.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $('button[type="submit"]', add);
      btn.disabled = true;
      try {
        const r = await call("addUser", { name: add.name.value.trim(), username: add.username.value.trim(), password: add.password.value });
        if (!r.ok) { toast(r.error, true); return; }
        toast(`${add.name.value.trim()} can now sign in as “${add.username.value.trim().toLowerCase()}”.`);
        add.reset();
        people(panel);
      } catch { toast("Couldn’t reach the shop. Check your internet connection and try again.", true); }
      finally { btn.disabled = false; }
    });
    people(panel);
  }
  async function people(panel) {
    const box = $("[data-people]", panel);
    let r;
    try { r = await call("listUsers"); } catch { r = { ok: false, error: "Couldn’t reach the shop." }; }
    if (!box.isConnected) return;
    if (!r.ok) { box.innerHTML = `<p class="a-error">${esc(r.error)}</p>`; return; }
    box.innerHTML = r.users.map((u) => `
      <div class="a-person">
        <div><strong>${esc(u.name)}</strong>${u.you ? " (you)" : ""}
          <small>Username ${esc(u.username)} · ${u.must_change ? "hasn’t chosen their own password yet" : u.last_sign_in ? `last signed in ${esc(u.last_sign_in)}` : "not signed in yet"}</small></div>
        ${u.you ? "" : `<div class="a-actions">
          <button class="a-link" type="button" data-reset="${esc(u.username)}">Set a new password</button>
          <button class="a-link" type="button" data-remove="${esc(u.username)}">Remove</button></div>`}
      </div>`).join("");
    $$("[data-reset]", box).forEach((b) => b.addEventListener("click", async () => {
      const u = r.users.find((x) => x.username === b.dataset.reset);
      const pass = prompt(`A starting password for ${u.name} (at least 8 characters). They’ll choose their own when they next sign in:`);
      if (!pass) return;
      const x = await call("resetPassword", { username: u.username, password: pass });
      toast(x.ok ? `Done. Tell ${u.name} their starting password.` : x.error, !x.ok);
      if (x.ok) people(panel);
    }));
    $$("[data-remove]", box).forEach((b) => b.addEventListener("click", async () => {
      const u = r.users.find((x) => x.username === b.dataset.remove);
      if (!confirm(`Remove ${u.name}? They won’t be able to sign in any more.`)) return;
      const x = await call("removeUser", { username: u.username });
      toast(x.ok ? `${u.name} can no longer sign in.` : x.error, !x.ok);
      if (x.ok) people(panel);
    }));
  }

  // ================================================================ help
  function help() {
    return `
      <h1>Help</h1>
      <section class="a-card">
        <h2>What you can do here</h2>
        <ul class="a-list">
          <li><strong>Products and stock:</strong> names, descriptions, prices, how many you have, and whether a product shows on the site.</li>
          <li><strong>Wording:</strong> every heading and paragraph on the website, including the Dear Reader letter.</li>
          <li><strong>Orders:</strong> see who bought what and where to send it. Mark orders as sent.</li>
          <li><strong>Waiting list:</strong> who wants to hear about the next batch.</li>
          <li><strong>Delivery and settings:</strong> courier fee, local pick-up, the contact email on the website, and whether you get an email for each order.</li>
        </ul>
      </section>
      <section class="a-card">
        <h2>Ask Matt for</h2>
        <ul class="a-list">
          <li>New photos, or a new product (it needs its own photos and page).</li>
          <li>Adding the video.</li>
          <li>Anything about payments, Yoco or the web address.</li>
          <li>A new starting password, if you forget yours and no one else can set one for you.</li>
        </ul>
      </section>
      <section class="a-card">
        <h2>Good to know</h2>
        <ul class="a-list">
          <li>Changes show on the website within about a minute. Refresh the page to see them.</li>
          <li>You can also see everything in the Google Sheet. Edit there only if Matt shows you how.</li>
          <li>When someone pays, the order appears under Orders and stock goes down by itself. To get an email for each order too, add your address under Delivery and settings.</li>
        </ul>
      </section>`;
  }

  boot().catch(() => {
    $("[data-login]").hidden = false;
    $("[data-login-error]").textContent = "Couldn’t reach the shop. Check your internet connection and try again.";
  });
})();
