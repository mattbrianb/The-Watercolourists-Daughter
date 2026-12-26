/**
 * The Watercolourist's Daughter: shop back end.
 * Lives inside the Google Sheet (Extensions > Apps Script). The sheet is the database:
 *   Products, Words, Settings, Orders, Waiting list, To do.
 * The website reads content from it, the admin portal edits it, checkout writes orders,
 * and Yoco is asked whether each order was paid before it is marked Paid and stock comes off.
 *
 * Script properties (Project Settings > Script properties), set by Matt:
 *   ADMIN_PASSWORD        only for the very first admin sign-in, before any accounts exist
 *   ADMIN_USERS           written by the script: admin accounts, with passwords stored hashed.
 *                         Delete it to start the accounts again (then sign in with ADMIN_PASSWORD).
 *   YOCO_SECRET_KEY       the secret key from the Yoco app. sk_test_... = test payments, sk_live_... = real money.
 *
 * Triggers (clock icon): checkPayments, every 5 minutes. It asks Yoco about unpaid orders, so an order
 * is marked paid even if the customer closes the page before coming back to the site.
 */

var TZ = 'Africa/Johannesburg';
var HEAD = {
  'Products': ['id', 'kind', 'name', 'script', 'description', 'price_small', 'price_large', 'stock_small', 'stock_large', 'visible'],
  'Words': ['key', 'page', 'label', 'text'],
  'Settings': ['key', 'label', 'value'],
  'Orders': ['order_id', 'created', 'status', 'first_name', 'last_name', 'email', 'phone', 'delivery', 'address', 'items', 'subtotal', 'shipping', 'total', 'payment_id', 'paid_at', 'notes', 'tracking', 'items_json', 'checkout_id'],
  'Waiting list': ['created', 'email', 'product', 'size', 'notified'],
  'To do': ['task', 'where', 'done']
};
var STATUSES = ['Awaiting payment', 'Paid', 'Sent', 'Collected', 'Cancelled', 'Payment failed'];
var SIZES = ['small', 'large'];
var YOCO = 'https://payments.yoco.com/api';

// ------------------------------------------------------------------ setup (run once from the editor)
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEAD).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEAD[name]);
      sh.getRange(1, 1, 1, HEAD[name].length).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    if (sh.getLastRow() === 1) {
      var rows = { 'Products': SEED.products, 'Words': SEED.words, 'Settings': SEED.settings, 'To do': SEED.todo }[name] || [];
      rows.forEach(function (o) { append_(name, o); });
    }
  });
  var first = ss.getSheetByName('Sheet1');
  if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);
  return 'Sheet ready';
}

// ------------------------------------------------------------------ web entry points
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || '';
  try {
    if (action === 'content') return json_(publicContent_());
    return json_({ ok: true, service: 'twd-shop' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (body.action === 'checkout') return json_(checkout_(body));
    if (body.action === 'confirm') return json_(confirm_(body));
    if (body.action === 'waitlist') return json_(waitlist_(body));
    if (body.action === 'admin') return json_(admin_(body));
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

// ------------------------------------------------------------------ public content
function publicContent_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('content');
  if (hit) return JSON.parse(hit);
  var words = {};
  table_('Words').forEach(function (w) { words[w.key] = String(w.text); });
  var s = settings_();
  var out = {
    ok: true,
    words: words,
    products: table_('Products').map(productOut_),
    settings: {
      shipping_fee: num_(s.shipping_fee) || 0,
      free_shipping_from: num_(s.free_shipping_from),
      pickup_enabled: yes_(s.pickup_enabled),
      low_stock_at: num_(s.low_stock_at) || 0,
      contact_email: String(s.contact_email || '').trim(),
      checkout_enabled: payMode_() === 'live',
      checkout_test: payMode_() === 'test' // with a test key, only a browser opened with ?testpay can check out
    }
  };
  cache.put('content', JSON.stringify(out), 60);
  return out;
}

function productOut_(p) {
  return {
    id: String(p.id), kind: String(p.kind || 'tablecloth'), name: String(p.name), script: String(p.script || ''), description: String(p.description || ''),
    prices: { small: num_(p.price_small), large: num_(p.price_large) },
    stock: { small: num_(p.stock_small), large: num_(p.stock_large) },
    visible: yes_(p.visible)
  };
}

// ------------------------------------------------------------------ checkout
function checkout_(b) {
  if (!payMode_()) return { ok: false, error: 'Online payment is not switched on yet.' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var orderId, checkout;
  try {
    orderColumns_();
    var products = {};
    table_('Products').forEach(function (p) { products[p.id] = productOut_(p); });
    var s = settings_();
    var items = Array.isArray(b.items) ? b.items : [];
    if (!items.length || items.length > 20) return { ok: false, error: 'Your bag is empty.' };

    var lines = [], subtotal = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i], p = products[it.id], size = String(it.size), qty = Math.floor(Number(it.qty));
      if (!p || !p.visible) return { ok: false, error: 'One of the items in your bag is no longer available.' };
      if (SIZES.indexOf(size) < 0 || !(qty >= 1 && qty <= 10)) return { ok: false, error: 'Please check the sizes and quantities in your bag.' };
      var price = p.prices[size];
      if (price == null) return { ok: false, error: itemName_(p) + ' is not available in that size.' };
      var stock = p.stock[size];
      if (stock != null && qty > stock) {
        return { ok: false, error: stock === 0 ? itemName_(p) + ' (' + sizeLabel_(size, p.kind) + ') has just sold out.' : 'Only ' + stock + ' of ' + itemName_(p) + ' (' + sizeLabel_(size, p.kind) + ') left.' };
      }
      subtotal += price * qty;
      lines.push({ id: p.id, name: itemName_(p), size: size, label: sizeLabel_(size, p.kind), qty: qty, price: price });
    }

    var delivery = b.delivery === 'pickup' && yes_(s.pickup_enabled) ? 'pickup' : 'courier';
    var freeFrom = num_(s.free_shipping_from);
    var shipping = delivery === 'courier' && !(freeFrom != null && subtotal >= freeFrom) ? (num_(s.shipping_fee) || 0) : 0;
    var total = subtotal + shipping;

    var c = b.customer || {}, a = b.address || {};
    var first = clean_(c.first, 60), last = clean_(c.last, 60), email = clean_(c.email, 120), phone = clean_(c.phone, 30);
    if (!first || !last) return { ok: false, error: 'Please add your name.' };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Please check your email address.' };
    var address = '';
    if (delivery === 'courier') {
      var line1 = clean_(a.line1, 120), city = clean_(a.city, 60), postcode = clean_(a.postcode, 10);
      if (!line1 || !city || !postcode) return { ok: false, error: 'Please complete your delivery address.' };
      address = [line1, clean_(a.line2, 120), city, clean_(a.province, 40), postcode].filter(String).join(', ');
    }

    var base = String(b.base || '');
    if (!/^https?:\/\/[^\s]+\/$/.test(base)) return { ok: false, error: 'Checkout could not start. Please refresh the page and try again.' };

    orderId = 'TWD-' + Utilities.formatDate(new Date(), TZ, 'yyMMdd') + '-' + Math.floor(1000 + Math.random() * 9000);
    append_('Orders', {
      order_id: orderId, created: now_(), status: 'Awaiting payment',
      first_name: first, last_name: last, email: email, phone: phone,
      delivery: delivery === 'pickup' ? 'Local pick-up' : 'Courier', address: address,
      items: lines.map(function (l) { return l.qty + ' × ' + l.name + ' (' + l.label + ')'; }).join('\n'),
      subtotal: subtotal, shipping: shipping, total: total, items_json: JSON.stringify(lines)
    });

    var shown = lines.map(function (l) {
      return { displayName: l.name + ' (' + l.label + ')', quantity: l.qty, pricingDetails: { price: cents_(l.price) } };
    });
    if (shipping) shown.push({ displayName: 'Courier delivery', quantity: 1, pricingDetails: { price: cents_(shipping) } });
    checkout = {
      amount: cents_(total), currency: 'ZAR',
      successUrl: base + 'thank-you.html?order=' + orderId,
      cancelUrl: base + 'index.html#bag',
      failureUrl: base + 'index.html?payment=failed#bag',
      clientReferenceId: orderId, metadata: { order: orderId }, lineItems: shown,
      expiresAt: new Date(Date.now() + 2 * 3600 * 1000).toISOString()
    };
  } finally {
    lock.releaseLock();
  }

  // Yoco makes the payment page; its id is kept with the order so we can ask about it later
  try {
    var made = yoco_('post', '/checkouts', checkout, orderId);
    if (!made.id || !/^https:\/\//.test(made.redirectUrl || '')) throw new Error('Yoco sent no payment page');
    patchOrder_(orderId, { checkout_id: String(made.id) });
    return { ok: true, order: orderId, pay_url: made.redirectUrl };
  } catch (err) {
    console.error(orderId + ': ' + (err.message || err));
    patchOrder_(orderId, { status: 'Payment failed', notes: 'The payment page could not be opened, so the customer was not charged.' });
    return { ok: false, error: 'The payment page could not be opened, and you have not been charged. Please try again in a minute.' };
  }
}

// ------------------------------------------------------------------ Yoco
// Nothing the browser says is trusted: an order is Paid only when Yoco itself says so, for the right amount.
// (Yoco's webhooks aren't used: Apps Script answers every call with a redirect, which Yoco may count as a failure.)
function payMode_() { var m = /^sk_(test|live)_/.exec(prop_('YOCO_SECRET_KEY').trim()); return m ? m[1] : ''; }
function cents_(rand) { return Math.round(Number(rand) * 100); }
function yoco_(method, path, body, idempotencyKey) {
  var o = { method: method, contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + prop_('YOCO_SECRET_KEY').trim() } };
  if (body) o.payload = JSON.stringify(body);
  if (idempotencyKey) o.headers['Idempotency-Key'] = idempotencyKey;
  var r = UrlFetchApp.fetch(YOCO + path, o), code = r.getResponseCode();
  if (code < 200 || code > 299) throw new Error('Yoco answered ' + code + ': ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText());
}
function findOrder_(id) { return table_('Orders').filter(function (o) { return o.order_id === id; })[0]; }
function patchOrder_(id, patch) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { var o = findOrder_(id); if (o) update_('Orders', o._row, patch); } finally { lock.releaseLock(); }
}
// Sheets made before Yoco are missing two columns: add them at the end.
function orderColumns_() {
  var sh = sheet_('Orders'), h = headers_(sh);
  ['payment_id', 'checkout_id'].forEach(function (k) {
    if (h.indexOf(k) < 0) { sh.getRange(1, h.length + 1, 1, 1).setValues([[k]]); h.push(k); }
  });
}

// The thank-you page asks this. It answers only whether the order is paid.
function confirm_(b) {
  var id = String(b.order || '');
  if (!/^TWD-\d{6}-\d{4}$/.test(id)) return { ok: false, error: 'Order not found.' };
  var order = findOrder_(id);
  if (!order) return { ok: false, error: 'Order not found.' };
  return { ok: true, paid: settle_(order) };
}

// Runs every 5 minutes (see Triggers): looks up recent orders still waiting for payment.
function checkPayments() {
  if (!payMode_()) return;
  var since = Utilities.formatDate(new Date(Date.now() - 3 * 24 * 3600 * 1000), TZ, 'yyyy-MM-dd HH:mm');
  table_('Orders').forEach(function (o) {
    if (o.status !== 'Awaiting payment' || !o.checkout_id || String(o.created) < since) return;
    try { settle_(o); } catch (err) { console.error(o.order_id + ': ' + (err.message || err)); }
  });
}

// Asks Yoco about one order and records the answer. Returns true when it is paid.
function settle_(order) {
  var open = function (o) { return o.status === 'Awaiting payment' || o.status === 'Payment failed'; };
  if (!open(order)) return order.status !== 'Cancelled';
  if (!order.checkout_id || !payMode_()) return false;
  var c = yoco_('get', '/checkouts/' + encodeURIComponent(order.checkout_id));
  if (c.status !== 'completed' && c.status !== 'expired') return false;

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var o = findOrder_(order.order_id); // read again: another check may have got here first
    if (!o) return false;
    if (!open(o)) return o.status !== 'Cancelled';
    if (c.status === 'expired') {
      if (o.status !== 'Payment failed') update_('Orders', o._row, { status: 'Payment failed' });
      return false;
    }
    if (Number(c.amount) !== cents_(o.total) || c.currency !== 'ZAR') {
      update_('Orders', o._row, { notes: 'Yoco took ' + c.currency + ' ' + (Number(c.amount) / 100).toFixed(2) + ', which does not match the order total. Check before sending.' });
      return false;
    }
    var patch = { status: 'Paid', payment_id: String(c.paymentId || ''), paid_at: now_() };
    if (c.processingMode !== 'live') patch.notes = 'TEST payment: no real money. Do not send.';
    update_('Orders', o._row, patch);
    takeStock_(JSON.parse(o.items_json || '[]'));
    CacheService.getScriptCache().remove('content');
    try { notify_(o); } catch (err) { console.error(o.order_id + ' email: ' + (err.message || err)); }
    return true;
  } finally {
    lock.releaseLock();
  }
}

function takeStock_(lines) {
  var rows = table_('Products');
  lines.forEach(function (l) {
    var p = rows.filter(function (r) { return r.id === l.id; })[0];
    if (!p) return;
    var key = 'stock_' + l.size, cur = num_(p[key]);
    if (cur == null) return; // not counted
    var patch = {};
    patch[key] = Math.max(0, cur - l.qty);
    p[key] = patch[key];
    update_('Products', p._row, patch);
  });
}

// Where customers' replies go: the contact email, or the order-alert address if there is none.
function replyTo_() {
  var s = settings_();
  return String(s.contact_email || s.order_email || '').trim() || undefined;
}

function notify_(order) {
  var to = String(settings_().order_email || '').trim(); // empty: no email for new orders
  var summary = 'Order ' + order.order_id + '\n\n' + order.items + '\n\nSubtotal: R' + order.subtotal +
    '\nDelivery: R' + order.shipping + ' (' + order.delivery + ')\nTotal paid: R' + order.total +
    '\n\n' + order.first_name + ' ' + order.last_name + '\n' + order.email + '\n' + String(order.phone).replace(/^'/, '') +
    (order.address ? '\n' + order.address : '');
  if (to) MailApp.sendEmail({ to: to, subject: 'New order ' + order.order_id + ': R' + order.total, body: summary });
  MailApp.sendEmail({
    to: order.email, replyTo: replyTo_(), name: 'The Watercolourist’s Daughter',
    subject: 'Your order ' + order.order_id,
    body: 'Dear ' + order.first_name + ',\n\nThank you for your order. Here is what you bought:\n\n' + order.items +
      '\n\nTotal paid: R' + order.total + '\n\n' +
      (order.delivery === 'Local pick-up' ? 'We will email you to arrange a time to collect.' : 'We will let you know when it is on its way.') +
      '\n\nWith love,\nGeorgia\nThe Watercolourist’s Daughter'
  });
}

function sentEmail_(order, tracking) {
  MailApp.sendEmail({
    to: order.email, replyTo: replyTo_(), name: 'The Watercolourist’s Daughter',
    subject: 'Your order ' + order.order_id + ' is on its way',
    body: 'Dear ' + order.first_name + ',\n\nYour order is on its way:\n\n' + order.items +
      (tracking ? '\n\nTracking number: ' + tracking : '') +
      (order.address ? '\n\nIt is going to:\n' + order.address : '') +
      '\n\nWith love,\nGeorgia\nThe Watercolourist’s Daughter'
  });
}
function lines_(json) {
  try { return JSON.parse(json || '[]').map(function (l) { return { name: l.name, label: l.label, qty: l.qty, price: l.price }; }); } catch (e) { return []; }
}

// ------------------------------------------------------------------ waiting list
function waitlist_(b) {
  var email = clean_(b.email, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Please check your email address.' };
  var open = { 'napkins': 'Napkins', 'next-batch': 'The next batch' };
  var name = open[b.id], kind = '';
  if (!name) {
    var p = table_('Products').filter(function (r) { return r.id === b.id; })[0];
    if (!p) return { ok: false, error: 'That product could not be found.' };
    name = itemName_(productOut_(p));
    kind = String(p.kind || 'tablecloth');
  }
  append_('Waiting list', { created: now_(), email: email, product: name, size: b.size ? sizeLabel_(String(b.size), kind) : '', notified: '' });
  return { ok: true };
}

// ------------------------------------------------------------------ admin portal: accounts
// Each person signs in with a username and password. Passwords are never stored: only a salted,
// repeatedly hashed copy, kept in the script properties (people with the sheet open can't see them).
// A sign-in gives the browser a random session key that lasts 6 hours from the last use.
// Before any account exists, the first person signs in with ADMIN_PASSWORD, which creates their
// account, and they choose their own password straight away.
var SESSION_SECS = 6 * 60 * 60;
var MAX_TRIES = 5;

function users_() { try { return JSON.parse(prop_('ADMIN_USERS') || '{}'); } catch (e) { return {}; } }
function saveUsers_(u) { PropertiesService.getScriptProperties().setProperty('ADMIN_USERS', JSON.stringify(u)); }
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join(''); }
function hash_(password, salt) {
  var h = salt;
  for (var i = 0; i < 1000; i++) h = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + ':' + salt + ':' + password, Utilities.Charset.UTF_8));
  return h;
}
function same_(a, b) {
  a = String(a); b = String(b);
  var d = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
function userName_(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
function checkUserName_(u) {
  if (!/^[a-z0-9._@-]{2,40}$/.test(u)) throw new Error('A username needs 2 to 40 letters or numbers (no spaces).');
}
function checkPassword_(pw, user) {
  pw = String(pw || '');
  if (pw.length < 8) throw new Error('The password needs at least 8 characters.');
  if (pw.length > 200) throw new Error('That password is too long.');
  if (pw.toLowerCase().indexOf(user) !== -1) throw new Error('The password can’t contain the username.');
  return pw;
}
function setPassword_(acct, pw) {
  acct.salt = Utilities.getUuid().replace(/-/g, '');
  acct.hash = hash_(pw, acct.salt);
  acct.ver = (acct.ver || 0) + 1; // signs out every other device using the old password
  acct.changed = now_();
}
function startSession_(user, acct) {
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  CacheService.getScriptCache().put('sess:' + token, user + '|' + acct.ver, SESSION_SECS);
  return token;
}
function me_(user, acct) { return { username: user, name: acct.name || user, must_change: !!acct.must_change }; }

function login_(b) {
  var user = userName_(b.username), pw = String(b.password || '');
  var cache = CacheService.getScriptCache(), triesKey = 'tries:' + user;
  var tries = Number(cache.get(triesKey) || 0);
  if (tries >= MAX_TRIES) return { ok: false, auth: false, error: 'Too many wrong tries. Wait 15 minutes and try again.' };
  var users = users_(), acct = users[user];
  if (!Object.keys(users).length) {
    // first sign-in ever: the setup password creates this person's account
    var setup = prop_('ADMIN_PASSWORD');
    if (!setup) return { ok: false, auth: false, error: 'The admin hasn’t been set up yet. Ask Matt.' };
    if (user && same_(pw, setup)) {
      try { checkUserName_(user); } catch (e) { return { ok: false, auth: false, error: e.message }; }
      acct = { name: clean_(b.username, 40), must_change: true, created: now_() };
      setPassword_(acct, pw);
      users[user] = acct;
      saveUsers_(users);
      return { ok: true, token: startSession_(user, acct), me: me_(user, acct) };
    }
  } else if (acct && same_(hash_(pw, acct.salt), acct.hash)) {
    cache.remove(triesKey);
    acct.last_sign_in = now_();
    saveUsers_(users);
    return { ok: true, token: startSession_(user, acct), me: me_(user, acct) };
  }
  cache.put(triesKey, String(tries + 1), 15 * 60);
  Utilities.sleep(800);
  return { ok: false, auth: false, error: 'That username or password is not right.' };
}

// The signed-in person for a session key, or null. Each use pushes the 6 hours on again.
function session_(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(String(token))) return null;
  var cache = CacheService.getScriptCache(), v = cache.get('sess:' + token);
  if (!v) return null;
  var parts = v.split('|'), acct = users_()[parts[0]];
  if (!acct || String(acct.ver) !== parts[1]) { cache.remove('sess:' + token); return null; }
  cache.put('sess:' + token, v, SESSION_SECS);
  return { user: parts[0], acct: acct };
}

function accountOp_(b, who) {
  var users = users_();
  var me = users[who.user];
  if (b.op === 'changePassword') {
    // a starting password was typed moments ago to get this session, so it isn't asked for twice
    if (!me.must_change && !same_(hash_(String(b.current || ''), me.salt), me.hash)) return { ok: false, error: 'Your current password is not right.' };
    var next = checkPassword_(b.next, who.user);
    if (next === String(b.current)) return { ok: false, error: 'Choose a password that’s different from the current one.' };
    setPassword_(me, next);
    me.must_change = false;
    saveUsers_(users);
    return { ok: true, token: startSession_(who.user, me), me: me_(who.user, me) };
  }
  if (b.op === 'listUsers') {
    return { ok: true, users: Object.keys(users).sort().map(function (u) {
      return { username: u, name: users[u].name || u, last_sign_in: users[u].last_sign_in || '', must_change: !!users[u].must_change, you: u === who.user };
    }) };
  }
  if (b.op === 'addUser' || b.op === 'resetPassword') {
    var u = userName_(b.username);
    if (b.op === 'addUser') {
      checkUserName_(u);
      if (users[u]) return { ok: false, error: 'There is already someone with that username.' };
      users[u] = { name: clean_(b.name, 40) || u, created: now_() };
    } else if (!users[u]) return { ok: false, error: 'That person could not be found.' };
    else if (u === who.user) return { ok: false, error: 'To change your own password, use “Change your password”.' };
    setPassword_(users[u], checkPassword_(b.password, u));
    users[u].must_change = true; // they choose their own the first time they sign in
    saveUsers_(users);
    return { ok: true };
  }
  if (b.op === 'removeUser') {
    var r = userName_(b.username);
    if (r === who.user) return { ok: false, error: 'You can’t remove yourself. Ask someone else with an account.' };
    if (!users[r]) return { ok: false, error: 'That person could not be found.' };
    delete users[r];
    saveUsers_(users);
    return { ok: true };
  }
  return null;
}

function admin_(b) {
  if (b.op === 'login' || b.op === 'logout') {
    var l = LockService.getScriptLock();
    l.waitLock(20000);
    try {
      if (b.op === 'logout') { if (/^[a-f0-9]{64}$/.test(String(b.token))) CacheService.getScriptCache().remove('sess:' + b.token); return { ok: true }; }
      return login_(b);
    } finally { l.releaseLock(); }
  }
  var who = session_(b.token);
  if (!who) return { ok: false, auth: false, error: 'Please sign in again.' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var acc = accountOp_(b, who);
    if (acc) return acc;
    if (who.acct.must_change) return { ok: false, must_change: true, error: 'Choose your own password first.' };
    var res = adminOp_(b);
    if (res.ok && b.op === 'load') res.me = me_(who.user, who.acct);
    if (b.op !== 'load') CacheService.getScriptCache().remove('content');
    return res;
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  } finally {
    lock.releaseLock();
  }
}

function adminOp_(b) {
  if (b.op === 'load') {
    var orders = table_('Orders').reverse().slice(0, 300).map(function (o) {
      return { order_id: o.order_id, created: String(o.created), status: o.status, name: o.first_name + ' ' + o.last_name, email: o.email,
        phone: String(o.phone || '').replace(/^'/, ''), delivery: o.delivery, address: o.address, items: o.items,
        subtotal: o.subtotal, shipping: o.shipping, total: o.total, notes: o.notes,
        tracking: String(o.tracking || ''), paid_at: String(o.paid_at || ''), lines: lines_(o.items_json) };
    });
    return {
      ok: true,
      products: table_('Products').map(productOut_),
      words: table_('Words').map(function (w) { return { key: w.key, page: w.page, label: w.label, text: String(w.text) }; }),
      settings: table_('Settings').map(function (s) { return { key: s.key, label: s.label, value: s.value }; }),
      orders: orders,
      waitlist: table_('Waiting list').map(function (w) { return { row: w._row, created: String(w.created), email: w.email, product: w.product, size: w.size, notified: yes_(w.notified) }; }),
      todo: table_('To do').map(function (t) { return { row: t._row, task: t.task, where: t.where, done: yes_(t.done) }; }),
      statuses: STATUSES,
      checkout_enabled: !!payMode_(),
      sandbox: payMode_() === 'test'
    };
  }
  if (b.op === 'saveProduct') {
    var p = b.product || {};
    var row = table_('Products').filter(function (r) { return r.id === p.id; })[0];
    if (!row) return { ok: false, error: 'Product not found.' };
    var patch = { name: clean_(p.name, 80), script: clean_(p.script, 40), description: String(p.description || '').slice(0, 3000), visible: p.visible ? 'yes' : 'no' };
    if (!patch.name) return { ok: false, error: 'The product needs a name.' };
    SIZES.forEach(function (s) {
      patch['price_' + s] = blankOrNum_(p.prices && p.prices[s], 'Price');
      patch['stock_' + s] = blankOrNum_(p.stock && p.stock[s], 'Stock', true);
    });
    update_('Products', row._row, patch);
    return { ok: true };
  }
  if (b.op === 'saveWords') {
    var rows = table_('Words');
    Object.keys(b.words || {}).forEach(function (k) {
      var r = rows.filter(function (x) { return x.key === k; })[0];
      if (r) update_('Words', r._row, { text: String(b.words[k]).slice(0, 5000) });
    });
    return { ok: true };
  }
  if (b.op === 'saveSettings') {
    var srows = table_('Settings');
    Object.keys(b.settings || {}).forEach(function (k) {
      var r = srows.filter(function (x) { return x.key === k; })[0];
      if (r) update_('Settings', r._row, { value: String(b.settings[k]).slice(0, 200) });
    });
    return { ok: true };
  }
  if (b.op === 'saveOrder') {
    var o = table_('Orders').filter(function (x) { return x.order_id === b.order_id; })[0];
    if (!o) return { ok: false, error: 'Order not found.' };
    var op = {};
    if (STATUSES.indexOf(b.status) >= 0) op.status = b.status;
    if (b.notes != null) op.notes = String(b.notes).slice(0, 1000);
    if (b.tracking != null) op.tracking = clean_(b.tracking, 80);
    update_('Orders', o._row, op);
    // the first time an order is marked Sent, the customer is told it is on its way
    var emailed = false;
    if (op.status === 'Sent' && o.status !== 'Sent' && o.email) {
      sentEmail_(o, op.tracking != null ? op.tracking : String(o.tracking || ''));
      emailed = true;
    }
    return { ok: true, emailed: emailed };
  }
  if (b.op === 'saveTodo' || b.op === 'saveWaitlist') {
    var name = b.op === 'saveTodo' ? 'To do' : 'Waiting list';
    var col = b.op === 'saveTodo' ? 'done' : 'notified';
    var t = table_(name).filter(function (x) { return x._row === Number(b.row); })[0];
    if (!t) return { ok: false, error: 'That line could not be found. Refresh and try again.' };
    var tp = {}; tp[col] = b.value ? 'yes' : '';
    update_(name, t._row, tp);
    return { ok: true };
  }
  if (b.op === 'addTodo') {
    var task = clean_(b.task, 200);
    if (!task) return { ok: false, error: 'Write the task first.' };
    append_('To do', { task: task, where: clean_(b.where, 40), done: '' });
    return { ok: true };
  }
  return { ok: false, error: 'Unknown admin action' };
}

// ------------------------------------------------------------------ sheet helpers
function sheet_(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }
function headers_(sh) { return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String); }
function table_(name) {
  var sh = sheet_(name);
  if (!sh || sh.getLastRow() < 2) return [];
  var h = headers_(sh);
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getValues();
  return v.map(function (r, i) {
    var o = { _row: i + 2 };
    h.forEach(function (k, j) { o[k] = plain_(r[j]); });
    return o;
  }).filter(function (o) { return h.some(function (k) { return o[k] !== '' && o[k] != null; }); });
}
function update_(name, row, patch) {
  var sh = sheet_(name), h = headers_(sh);
  var cur = sh.getRange(row, 1, 1, h.length).getValues()[0];
  sh.getRange(row, 1, 1, h.length).setValues([h.map(function (k, j) { return cell_(k in patch ? patch[k] : cur[j]); })]);
}
function append_(name, obj) {
  var sh = sheet_(name), h = headers_(sh);
  sh.appendRow(h.map(function (k) { return k in obj ? cell_(obj[k]) : ''; }));
}
// Sheets reads plain text as if someone typed it: "0012345" loses its zeros, dates change format, and
// "=..." runs as a formula. A leading apostrophe keeps text exactly as it is (the sheet doesn't show it).
function cell_(v) { return typeof v === 'string' && v !== '' ? "'" + v : v; }
// Dates typed straight into the sheet come back in the same form the script writes.
function plain_(v) { return Object.prototype.toString.call(v) === '[object Date]' ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm') : v; }
function settings_() {
  var o = {};
  table_('Settings').forEach(function (s) { o[s.key] = s.value; });
  return o;
}

// ------------------------------------------------------------------ small helpers
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function now_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
function num_(v) { if (v === '' || v == null) return null; var n = Number(String(v).replace(/[R\s,]/g, '')); return isNaN(n) ? null : n; }
function yes_(v) { return v === true || /^(yes|y|true|1)$/i.test(String(v == null ? '' : v).trim()); }
function clean_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max); }
function blankOrNum_(v, what, whole) {
  if (v === '' || v == null) return '';
  var n = Number(String(v).replace(/[R\s,]/g, ''));
  if (isNaN(n) || n < 0 || (whole && n % 1)) throw new Error(what + ' must be a number (or left empty).');
  return n;
}
function itemName_(p) { return p.name + (p.script ? ' ' + p.script : '') + (p.kind === 'napkin' ? ' napkins, set of 4' : ''); }
// Napkins have one size, kept in the "small" columns, with its own label.
function sizeLabel_(size, kind) {
  var key = kind === 'napkin' ? 'napkin_size_label' : 'size_' + size + '_label';
  var w = table_('Words').filter(function (x) { return x.key === key; })[0];
  return w ? String(w.text) : size;
}
