// Local test server: serves ./site and runs the REAL apps-script/Code.gs against a pretend
// Google Sheet kept in dev/data.json. Lets us test the admin portal and checkout without
// touching Google or Yoco: /__yoco is a pretend payment page.
//   node dev/server.mjs            -> http://localhost:8767  (first admin sign-in: any username, password "test")
// The Yoco key below is made up. Never put real keys here.
import http from "node:http";
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(ROOT, "..", "site");
const DATA = path.join(ROOT, "data.json");
const PORT = Number(process.env.PORT || 8767);
const PROPS = {
  ADMIN_PASSWORD: "test",
  YOCO_SECRET_KEY: "sk_test_pretend",
};

// ------------------------------------------------------------ pretend Google services
let book = existsSync(DATA) ? JSON.parse(readFileSync(DATA, "utf8")) : { sheets: {}, order: [] };
const persist = () => writeFileSync(DATA, JSON.stringify(book, null, 1));
const cell = (v) => {
  if (typeof v === "string") {
    if (v.startsWith("'")) return v.slice(1);
    // like the real Google Sheets: plain text is read as numbers, dates or formulas
    if (v.startsWith("=")) return "#FORMULA!";
    if (/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(v)) return new Date(v.replace(" ", "T") + ":00+02:00");
    if (v.trim() !== "" && !isNaN(Number(v))) return Number(v);
  }
  return v ?? "";
};
function sheetApi(name) {
  const rows = () => book.sheets[name];
  const width = () => Math.max(0, ...rows().map((r) => r.length));
  return {
    getName: () => name,
    getLastRow: () => rows().length,
    getLastColumn: () => width(),
    appendRow(arr) { rows().push(arr.map(cell)); },
    setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) {
      return {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => rows()[r - 1 + i]?.[c - 1 + j] ?? "")),
        setValues(vals) { vals.forEach((row, i) => { const t = (rows()[r - 1 + i] ||= []); row.forEach((v, j) => { t[c - 1 + j] = cell(v); }); }); },
        setFontWeight() { return this; },
      };
    },
  };
}
const ss = {
  getSheetByName: (n) => (book.sheets[n] ? sheetApi(n) : null),
  insertSheet: (n) => { book.sheets[n] = []; book.order.push(n); return sheetApi(n); },
  getSheets: () => book.order.map(sheetApi),
  deleteSheet: (s) => { delete book.sheets[s.getName()]; book.order = book.order.filter((n) => n !== s.getName()); },
};
// Pretend Yoco Checkout API, shaped like the real one (POST /checkouts, GET /checkouts/{id}).
const checkouts = new Map();
let yocoDown = false;
function yocoApi(url, o) {
  const reply = (code, x) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(x) });
  const m = /^https:\/\/payments\.yoco\.com\/api\/checkouts(?:\/([^/]+))?$/.exec(url);
  if (yocoDown) return reply(500, { description: "down" });
  if (!m || o.headers.Authorization !== `Bearer ${PROPS.YOCO_SECRET_KEY}`) return reply(403, { description: "forbidden" });
  if (o.method === "get") return checkouts.has(m[1]) ? reply(200, checkouts.get(m[1])) : reply(404, { description: "not found" });
  const b = JSON.parse(o.payload);
  if (!Number.isInteger(b.amount) || b.amount < 200 || b.currency !== "ZAR") return reply(400, { description: "bad amount" });
  const id = `ch_${randomUUID().slice(0, 12)}`;
  const c = { ...b, id, status: "created", paymentId: null, processingMode: "test", redirectUrl: `https://pretend.yoco/${id}` };
  checkouts.set(id, c);
  return reply(200, c);
}
const cache = new Map();
const mail = [];
const pad = (n) => String(n).padStart(2, "0");
const G = {
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  ContentService: {
    MimeType: { JSON: "application/json", TEXT: "text/plain" },
    createTextOutput: (s) => ({ s, type: "text/plain", setMimeType(t) { this.type = t; return this; } }),
  },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => PROPS[k] ?? null, setProperty: (k, v) => { PROPS[k] = String(v); }, deleteProperty: (k) => { delete PROPS[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  MailApp: { sendEmail: (m) => { mail.push(m); console.log(`[mail] to ${m.to}: ${m.subject}`); } },
  UrlFetchApp: { fetch: yocoApi },
  Utilities: {
    DigestAlgorithm: { MD5: "md5", SHA_256: "sha256" }, getUuid: () => randomUUID(), Charset: { UTF_8: "utf8" },
    computeDigest: (alg, s) => [...createHash(alg).update(s, "utf8").digest()].map((b) => (b > 127 ? b - 256 : b)),
    formatDate: (d, tz, f) => {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Johannesburg", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
      return f.replace("yyyy", p.year).replace("yy", p.year.slice(2)).replace("MM", p.month).replace("dd", p.day).replace("HH", p.hour).replace("mm", p.minute);
    },
    sleep: () => {},
  },
  console,
};
const ctx = vm.createContext(G);
const loadScript = () => {
  vm.runInContext(readFileSync(path.join(ROOT, "..", "apps-script", "Seed.gs"), "utf8"), ctx);
  vm.runInContext(readFileSync(path.join(ROOT, "..", "apps-script", "Code.gs"), "utf8"), ctx);
};
loadScript();
if (!book.order.length) { console.log(vm.runInContext("setup()", ctx)); persist(); }

// ------------------------------------------------------------ http
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json" };
http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === "/api") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      loadScript(); // pick up edits to Code.gs without restarting
      const parameter = Object.fromEntries(url.searchParams);
      if (req.method === "POST" && /x-www-form-urlencoded/.test(req.headers["content-type"] || "")) {
        for (const [k, v] of new URLSearchParams(body)) parameter[k] = v;
      }
      const e = { parameter, postData: { contents: body, type: req.headers["content-type"] || "" } };
      ctx.__e = e;
      const out = vm.runInContext(req.method === "POST" ? "doPost(__e)" : "doGet(__e)", ctx);
      persist();
      res.writeHead(200, { "content-type": out.type, "access-control-allow-origin": "*" });
      res.end(out.s);
    });
    return;
  }
  if (url.pathname === "/__mail") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(mail)); return; }
  // test controls: list the pretend checkouts, change one, run the 5-minute check, or take Yoco down
  if (url.pathname === "/__yoco") {
    const q = url.searchParams;
    if (q.has("down")) yocoDown = q.get("down") === "1";
    if (q.has("id")) {
      const c = checkouts.get(q.get("id"));
      if (q.has("status")) c.status = q.get("status");
      if (q.has("amount")) c.amount = Number(q.get("amount"));
      if (c.status === "completed") c.paymentId = "p_test123";
    }
    if (q.has("check")) { loadScript(); vm.runInContext("checkPayments()", ctx); persist(); }
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify([...checkouts.values()])); return;
  }
  if (url.pathname === "/js/config.js") {
    res.writeHead(200, { "content-type": "text/javascript" });
    res.end(`window.SHOP_CONFIG = { api: "http://localhost:${PORT}/api" };`);
    return;
  }
  let file = path.join(SITE, decodeURIComponent(url.pathname));
  if (!file.startsWith(SITE)) { res.writeHead(403); res.end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!existsSync(file)) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(PORT, () => console.log(`shop dev server on http://localhost:${PORT} (first admin sign-in: any username, password "test")`));
