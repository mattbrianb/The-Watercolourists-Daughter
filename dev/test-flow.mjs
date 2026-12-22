// End-to-end test of the shop back end through the local dev server.
//   node dev/server.mjs   (in another terminal)   then   node dev/test-flow.mjs
import { createHash } from "node:crypto";
const API = process.env.API || "http://localhost:8767/api";
const post = async (body, form) => {
  const r = await fetch(form ? `${API}?action=itn` : API, form
    ? { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body }
    : { method: "POST", body: JSON.stringify(body) });
  return form ? r.text() : r.json();
};
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); if (!cond) fails++; };
let token = "";
const admin = (op, x = {}) => post({ action: "admin", token, op, ...x });
const login = (username, password) => post({ action: "admin", op: "login", username, password });

// content
const content = await (await fetch(`${API}?action=content`)).json();
ok(content.ok && content.products.length === 6 && content.products.filter((p) => p.kind === "napkin").length === 3, "public content lists 3 tablecloths and 3 napkin sets");
ok(content.settings.checkout_enabled === true, "checkout is enabled with sandbox keys");
ok(!JSON.stringify(content).includes("46f0cd694581a"), "content never exposes the merchant key");

// admin accounts (a fresh server has none: the first sign-in uses the setup password "test")
ok((await post({ action: "admin", op: "load" })).auth === false, "no session: refused");
ok((await post({ action: "admin", token: "f".repeat(64), op: "load" })).auth === false, "made-up session key: refused");
let r0 = await login("tester", "testpass-1");
if (!r0.ok) {
  ok((await login("tester", "nope")).ok === false, "first sign-in with the wrong setup password is refused");
  r0 = await login("Tester", "test");
  ok(r0.ok && r0.me.must_change && r0.me.username === "tester", "first sign-in with the setup password creates the account and asks for a new password");
  token = r0.token;
  ok((await admin("load")).must_change === true, "nothing loads until a new password is chosen");
  ok((await admin("changePassword", { next: "short" })).ok === false, "a short password is refused");
  ok((await admin("changePassword", { next: "my-tester-pw" })).ok === false, "a password containing the username is refused");
  const ch = await admin("changePassword", { next: "testpass-1" });
  ok(ch.ok && !ch.me.must_change, "own password chosen");
  const old = token; token = ch.token;
  ok((await post({ action: "admin", token: old, op: "load" })).auth === false, "changing the password ends the old session");
  ok((await login("tester", "test")).ok === false, "the setup password stops working once an account exists");
  r0 = await login("tester", "testpass-1");
}
ok(r0.ok && !r0.me.must_change, "sign in with username and own password");
token = r0.token;
ok((await login("tester", "wrong-one")).ok === false, "wrong password is refused");
ok((await login("nobody", "testpass-1")).ok === false, "unknown username is refused");
for (let i = 0; i < 5; i++) await login("lockme", "x");
ok(/Too many/.test((await login("lockme", "x")).error), "5 wrong tries lock that username for a while");
ok((await admin("changePassword", { current: "wrong", next: "another-pass" })).ok === false, "changing needs the right current password");
let rr = await admin("changePassword", { current: "testpass-1", next: "another-pass" });
ok(rr.ok, "change own password"); token = rr.token;
rr = await admin("changePassword", { current: "another-pass", next: "testpass-1" }); token = rr.token;
await admin("removeUser", { username: "helper" });
ok((await admin("addUser", { name: "Helper", username: "helper", password: "start-pass-9" })).ok, "add a second person");
ok((await admin("addUser", { name: "Helper", username: "helper", password: "start-pass-9" })).ok === false, "same username twice is refused");
const users = await admin("listUsers");
ok(users.ok && users.users.length >= 2 && !JSON.stringify(users).match(/hash|salt/), "people list never includes password hashes");
const h = await login("helper", "start-pass-9");
ok(h.ok && h.me.must_change, "the new person must choose their own password");
ok((await admin("resetPassword", { username: "helper", password: "reset-pass-9" })).ok, "set a new starting password for someone else");
ok((await post({ action: "admin", token: h.token, op: "load" })).auth === false, "which signs them out");
ok((await admin("removeUser", { username: "tester" })).ok === false, "you can't remove yourself");
ok((await admin("removeUser", { username: "helper" })).ok && (await login("helper", "reset-pass-9")).ok === false, "a removed person can't sign in");
const lo = await login("tester", "testpass-1");
await post({ action: "admin", op: "logout", token: lo.token });
ok((await post({ action: "admin", token: lo.token, op: "load" })).auth === false, "signing out ends the session");
const load = await admin("load");
ok(load.ok && load.words.length > 10 && load.todo.length >= 4, "admin loads words and to-do list");

// admin edits
const vintage = load.products.find((p) => p.id === "fruit-flora-vintage");
let r = await admin("saveProduct", { product: { ...vintage, stock: { small: 2, large: 0 } } });
ok(r.ok, "set Vintage stock to 2 small, 0 large");
r = await admin("saveProduct", { product: { ...vintage, prices: { small: "abc", large: 2200 } } });
ok(!r.ok && /number/.test(r.error), "a non-number price is refused with a plain message");
r = await admin("saveWords", { words: { home_sentence: "Test sentence from the admin." } });
const c2 = await (await fetch(`${API}?action=content`)).json();
ok(r.ok && c2.words.home_sentence === "Test sentence from the admin.", "wording change shows in public content at once");
await admin("saveWords", { words: { home_sentence: load.words.find((w) => w.key === "home_sentence").text } });
r = await admin("saveSettings", { settings: { order_email: "orders@example.com" } });
ok(r.ok, "settings save");
await admin("saveSettings", { settings: { contact_email: "hello@example.com" } });
const c3 = await (await fetch(`${API}?action=content`)).json();
ok(c3.settings.contact_email === "hello@example.com" && !JSON.stringify(c3).includes("orders@example.com"), "the contact email is public, the order-alert address is not");

// checkout rules
const base = "http://localhost:8767/";
const customer = { first: "Test", last: "Buyer", email: "buyer@example.com", phone: "0820000000" };
const address = { line1: "1 Test Road", city: "Cape Town", postcode: "8001", province: "Western Cape" };
r = await post({ action: "checkout", items: [{ id: "fruit-flora-vintage", size: "large", qty: 1 }], customer, delivery: "courier", address, base });
ok(!r.ok && /sold out/.test(r.error), "sold-out size cannot be bought");
r = await post({ action: "checkout", items: [{ id: "fruit-flora-vintage", size: "small", qty: 3 }], customer, delivery: "courier", address, base });
ok(!r.ok && /Only 2/.test(r.error), "cannot buy more than in stock");
r = await post({ action: "checkout", items: [{ id: "fruit-flora-vintage", size: "small", qty: 1, price: 1 }], customer, delivery: "courier", address, base });
const f = Object.fromEntries(r.payfast?.fields || []);
ok(r.ok && f.amount === "2049.00", `price comes from the sheet, plus R150 courier (got ${f.amount})`);
ok(r.payfast?.url === "https://sandbox.payfast.co.za/eng/process", "sends to the PayFast sandbox");
r = await post({ action: "checkout", items: [{ id: "fruit-flora-vintage", size: "small", qty: 1 }, { id: "apples-lilies", size: "large", qty: 1 }], customer, delivery: "pickup", address: {}, base });
ok(r.ok && Object.fromEntries(r.payfast.fields).amount === "4098.00", "pick-up needs no address and costs nothing");
r = await post({ action: "checkout", items: [{ id: "napkins-fruit-flora-vintage", size: "small", qty: 2 }], customer, delivery: "courier", address, base });
ok(r.ok && Object.fromEntries(r.payfast.fields).amount === "1310.00" && /napkins, set of 4 50cm x 50cm/.test(Object.fromEntries(r.payfast.fields).item_description), "two napkin sets are R1 160 plus courier, named as napkins");
r = await post({ action: "checkout", items: [{ id: "napkins-fruit-flora-vintage", size: "large", qty: 1 }], customer, delivery: "courier", address, base });
ok(!r.ok && /not available in that size/.test(r.error), "napkins have no second size");
r = await post({ action: "checkout", items: [{ id: "fruit-flora-vintage", size: "large", qty: 1 }], customer, delivery: "courier", address, base });
await admin("saveSettings", { settings: { free_shipping_from: "" } });
r = await post({ action: "checkout", items: [{ id: "apples-lilies", size: "large", qty: 2 }], customer, delivery: "courier", address, base });
ok(r.ok && Object.fromEntries(r.payfast.fields).amount === "4548.00", "no free delivery: a R4 398 order still pays the R150 courier");

// signature matches PayFast's documented method (PHP urlencode, non-blank fields, passphrase last)
const enc = (v) => encodeURIComponent(String(v).trim()).replace(/%20/g, "+").replace(/[!'()*~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const sig = (pairs, keepBlank) => createHash("md5").update(pairs.filter(([k, v]) => k !== "signature" && (keepBlank || v !== "")).map(([k, v]) => `${k}=${enc(v)}`).join("&")).digest("hex"); // shared sandbox merchant: no passphrase
const first = await post({ action: "checkout", items: [{ id: "fruit-flora-vintage", size: "small", qty: 1 }], customer, delivery: "courier", address, base });
const ff = first.payfast.fields;
ok(Object.fromEntries(ff).signature === sig(ff), "checkout signature is correct");

// payment notice (ITN) as PayFast would send it
const orderId = first.order;
const itn = [
  ["m_payment_id", orderId], ["pf_payment_id", "1234567"], ["payment_status", "COMPLETE"],
  ["item_name", Object.fromEntries(ff).item_name], ["item_description", ""], ["amount_gross", "2049.00"], ["amount_fee", "-47.13"], ["amount_net", "2001.87"],
  ["custom_str1", ""], ["custom_int1", ""], ["name_first", "Test"], ["name_last", "Buyer"], ["email_address", "buyer@example.com"], ["merchant_id", "10000100"],
];
const body = (pairs) => pairs.map(([k, v]) => `${k}=${enc(v)}`).join("&");
ok((await post(body([...itn, ["signature", "0000"]]), true)) === "bad signature", "a forged notice is ignored");
const tampered = itn.map(([k, v]) => [k, k === "amount_gross" ? "1.00" : v]);
ok((await post(body([...tampered, ["signature", sig(tampered, true)]]), true)) === "amount mismatch", "a wrong amount is not marked paid");
ok((await post(body([...itn, ["signature", sig(itn, true)]]), true)) === "ok", "a real notice marks the order paid");
ok((await post(body([...itn, ["signature", sig(itn, true)]]), true)) === "already done", "a repeated notice does nothing twice");

const after = await admin("load");
const order = after.orders.find((o) => o.order_id === orderId);
ok(order?.status === "Paid", "order shows as Paid in the admin");
ok(after.products.find((p) => p.id === "fruit-flora-vintage").stock.small === 1, "stock went from 2 to 1");
const mail = await (await fetch(API.replace("/api", "/__mail"))).json();
ok(mail.some((m) => m.to === "orders@example.com" && m.subject.includes(orderId)), "Georgie gets an order email");
ok(mail.some((m) => m.to === "buyer@example.com"), "the buyer gets a confirmation email");
ok(mail.filter((m) => m.to === "buyer@example.com").every((m) => m.replyTo === "hello@example.com"), "customers' replies go to the contact email");

r = await admin("saveOrder", { order_id: orderId, status: "Sent", notes: "Posted with PUDO", tracking: "TCG123456" });
const sentOrder = (await admin("load")).orders.find((o) => o.order_id === orderId);
ok(r.ok && r.emailed && sentOrder.status === "Sent" && sentOrder.tracking === "TCG123456", "order can be marked Sent with a tracking number");
const mail2 = await (await fetch(API.replace("/api", "/__mail"))).json();
ok(mail2.some((m) => m.to === "buyer@example.com" && /on its way/.test(m.subject) && /TCG123456/.test(m.body)), "the buyer is emailed that it is on its way, with the tracking number");
r = await admin("saveOrder", { order_id: orderId, status: "Sent", notes: "again" });
ok(r.ok && !r.emailed, "saving a sent order again does not email twice");
ok(sentOrder.lines.length === 1 && sentOrder.lines[0].qty === 1, "the dashboard gets each order's lines for its sales count");

// the sheet must keep text exactly as typed
ok(/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(sentOrder.created) && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(sentOrder.paid_at), "order dates come back as plain dates, so 'this month' counts them");
r = await admin("saveOrder", { order_id: orderId, status: "Sent", notes: "=1+1", tracking: "0012345" });
await admin("saveOrder", { order_id: orderId, status: "Sent", notes: "=1+1" });
const kept = (await admin("load")).orders.find((o) => o.order_id === orderId);
ok(kept.tracking === "0012345", "a tracking number keeps its leading zeros, even after a second save");
ok(kept.notes === "=1+1", "text starting with = is stored as text, not run as a formula");
r = await post({ action: "checkout", items: [{ id: "fruit-flora-fresh", size: "small", qty: 1 }], customer: { ...customer, first: "=SUM(1)", phone: "0820000000" }, delivery: "courier", address, base });
const odd = (await admin("load")).orders.find((o) => o.order_id === r.order);
ok(odd.name.startsWith("=SUM(1)") && odd.phone === "0820000000", "a customer's name and phone number are stored as typed");

// waiting list
r = await post({ action: "waitlist", email: "wait@example.com", id: "fruit-flora-vintage", size: "large" });
ok(r.ok && (await admin("load")).waitlist.some((w) => w.email === "wait@example.com"), "waiting-list sign-up lands in the sheet");

r = await post({ action: "waitlist", email: "napkin@example.com", id: "napkins", size: "" });
ok(r.ok && (await admin("load")).waitlist.some((w) => w.product === "Napkins"), "napkins waiting list works");
r = await post({ action: "waitlist", email: "x@example.com", id: "not-a-thing", size: "" });
ok(!r.ok, "an unknown waiting list is refused");

// put the test stock back so the browser tests start clean
await admin("saveProduct", { product: { ...vintage, stock: { small: "", large: "" } } });
console.log(fails ? `\n${fails} failed` : "\nall passed");
process.exit(fails ? 1 : 0);
