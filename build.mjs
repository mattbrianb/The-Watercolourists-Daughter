// Builds the static site into ./site, plus the starting data for the Google Sheet.
// Run: node build.mjs
//
// The wording, prices, stock and settings below are only the STARTING values.
// Once the Google Sheet is connected, Georgie edits them in the admin portal (site/admin/)
// and the live site reads them from the sheet. Photos and page structure stay here.
import { writeFileSync, mkdirSync } from "node:fs";

const OUT = new URL("./site/", import.meta.url);
// While Georgia reviews the site, keep search engines out. Set to false when the domain goes live.
const DRAFT = true;
const GAS = new URL("./apps-script/", import.meta.url);

// ================================================================ editable data (starting values)
const SETTINGS = [
  { key: "shipping_fee", label: "Courier fee in rand, for orders under the free-shipping amount", value: 150 },
  { key: "free_shipping_from", label: "Free courier delivery from this order total (rand)", value: 2200 },
  { key: "pickup_enabled", label: "Offer free local pick-up at checkout (yes or no)", value: "yes" },
  { key: "low_stock_at", label: "Show “only a few left” when stock is at or below", value: 3 },
  { key: "order_email", label: "Email address that receives new orders", value: "" },
];

// Text formatting Georgie can use: *word* for italics, an empty line for a new paragraph,
// {free_from} and {shipping_fee} for the amounts in Settings.
const WORDS = [
  ["Home page", "home_headline", "Big headline on the first screen", "Lindy Acton’s paintings, made for your table"],
  ["Home page", "home_sentence", "Sentence under the headline", "Limited-edition tablecloths printed from her original artworks."],
  ["Home page", "home_button", "Button on the first screen", "Shop the tablecloths"],
  ["Home page", "table_heading", "Heading above the tablecloths", "Your table"],
  ["Home page", "table_intro", "Line beside that heading", "Three paintings, each printed as a tablecloth in two sizes."],
  ["Home page", "letter", "Dear Reader letter (an empty line starts a new paragraph)",
    `This very first launch is inspired by the beginning of Lindy Acton, my mum’s early work as an artist. I fell in love with the lilies when I took a trip to Zimbabwe earlier this year. The painting lives on a gorgeous veranda in the middle of Harare, and has for the last thirty years.

Watercolours are meant to be kept out of direct sunlight, but this magical painting has held its colour under the African sun since my mum was still known as Cripps, her maiden name. The resilience and timelessness of her work spoke to me.

Now it is with the greatest joy that I get to share everything I love with you.`],
  ["Home page", "letter_sign", "Signature under the letter", "Georgia"],
  ["Home page", "sizes_heading", "Heading of the sizes section", "Two sizes, for four or for ten"],
  ["Home page", "fact1_title", "Bottom of page, first heading", "Free shipping over {free_from}"],
  ["Home page", "fact1_text", "Bottom of page, first text", "Anywhere in South Africa. Below that, courier delivery is {shipping_fee}. Local pick-up is available on request."],
  ["Home page", "fact2_title", "Bottom of page, second heading", "Small batches"],
  ["Home page", "fact2_text", "Bottom of page, second text", "When a batch sells out, a waiting list opens for the next drop."],
  ["Home page", "fact3_title", "Bottom of page, third heading", "Cold wash, air dry"],
  ["Home page", "fact3_text", "Bottom of page, third text", "A soft, lightweight poly that lasts. Handle it with care and it will keep its colour."],
  ["Product pages", "product_intro", "Line under every product name", "Exclusive, original art work done by the late *Lindy Acton*. Limited edition table linen."],
  ["Product pages", "details", "Details (also used on the home and Limited edition pages)", "All our ranges are printed in small batches. Once the batch is sold out, a waiting list will be made available for the drop of the next batch."],
  ["Product pages", "care", "Care instructions", "This soft, lightweight poly is a durable fabric. To preserve its longevity, always handle with care.\nCold wash & air dry."],
  ["Product pages", "shipping", "Shipping", "Courier delivery in South Africa is {shipping_fee}.\nFree shipping in South Africa if your order is over {free_from}.\nLocal pick-up is available on request."],
  ["Sizes", "size_small_label", "Smaller size", "1.44m × 2.5m"],
  ["Sizes", "size_small_seats", "Smaller size seats", "4 to 6 seater"],
  ["Sizes", "size_large_label", "Larger size", "1.44m × 3m"],
  ["Sizes", "size_large_seats", "Larger size seats", "8 to 10 seater"],
  ["Other pages", "tablecloths_intro", "Tablecloths page, intro", "Printed from Lindy Acton’s original paintings, in small batches. Each comes in two sizes."],
  ["Other pages", "video_note", "Our story page, note on the video", "The film is being edited and will play here."],
  ["Other pages", "napkins_text", "Napkins page", "Napkins to match each painting are on their way. Until then, the tablecloths are ready to order."],
  ["Other pages", "limited_text", "Limited edition page, second paragraph", "The first batch is three paintings: Fruit & Flora in its Vintage and White palettes, and Apple Lily."],
  ["Other pages", "thanks_text", "Thank-you page after paying", "Thank you for your order. Your payment is being confirmed, and an email with your order details is on its way."],
].map(([page, key, label, text]) => ({ key, page, label, text }));

const PRODUCTS = [
  {
    id: "fruit-flora-vintage", name: "Fruit & Flora", script: "Vintage",
    price_small: 1899, price_large: 2200, stock_small: "", stock_large: "", visible: "yes",
    description: "This artwork is a wonderfully rich, abundant celebration of nature, bringing together an extravagant arrangement of fruit, flowers, foliage and berries in a tapestry of colour and intricate detail.\nThe *Vintage* palette is particularly captivating: its rich burgundy and plum set the mood.",
  },
  {
    id: "fruit-flora-white", name: "Fruit & Flora", script: "White",
    price_small: 1899, price_large: 2200, stock_small: "", stock_large: "", visible: "yes",
    description: "The same abundant arrangement of fruit, flowers, foliage and berries, set on a pale ground.\nThe *White* palette is light and fresh, made for long lunches outside.",
  },
  {
    id: "apple-lily", name: "Apple Lily", script: "",
    price_small: 1899, price_large: 2200, stock_small: "", stock_large: "", visible: "yes",
    description: "Pink lilies and ripe red apples painted large, with the loose, bright colour of her early watercolours.",
  },
];

const TODO = [
  { task: "Write the description for Fruit & Flora White", where: "Products", done: "" },
  { task: "Write the description for Apple Lily", where: "Products", done: "" },
  { task: "Check the prices for Fruit & Flora White and Apple Lily", where: "Products", done: "" },
  { task: "Enter how many of each tablecloth you have (leave a box empty if you don’t want it counted)", where: "Products", done: "" },
  { task: "Write the Napkins page", where: "Words", done: "" },
  { task: "Write the Limited edition page", where: "Words", done: "" },
  { task: "Check the courier fee and add the email address for new orders", where: "Settings", done: "" },
  { task: "Read the delivery and shipping wording and change anything that isn’t right", where: "Words", done: "" },
];

// ================================================================ photos and page structure (Matt edits)
const PHOTOS = {
  "fruit-flora-vintage": {
    cover: "p14",
    photos: [
      ["p22", "The Vintage tablecloth up close: white anemones, oranges and berries on deep plum"],
      ["p21", "The Vintage tablecloth hung behind a bentwood chair with orange flowers in a silver jug"],
      ["p14", "The Vintage tablecloth draped over a wooden fence in a sunny field"],
      ["p15", "The Vintage tablecloth hanging on a fence, its oranges and violets catching the light"],
      ["p25", "The Vintage tablecloth thrown over a bentwood chair beside orange flowers"],
    ],
  },
  "fruit-flora-white": {
    cover: "p04",
    photos: [
      ["p05", "The White tablecloth up close: white anemones, plums and berries on a pale ground"],
      ["p17", "The White tablecloth on a round table set in long grass, a bowl of greens on top"],
      ["p04", "The White tablecloth draped over a wooden fence under a blue sky"],
      ["p16", "The White tablecloth on a garden table with its folds spilling onto the grass"],
      ["p20", "The White tablecloth pooled around a table in the shade"],
    ],
  },
  "apple-lily": {
    cover: "p09",
    photos: [
      ["p10", "The Apple Lily tablecloth up close: pink lilies and red apples on a fence"],
      ["p11", "Pink lilies on the Apple Lily tablecloth, draped over a fence rail"],
      ["p09", "The Apple Lily tablecloth hanging on a fence in a green field"],
      ["p08", "The Apple Lily tablecloth over a fence rail, shadows falling across the grass"],
      ["p06", "The Apple Lily tablecloth hung along a fence under tall pine trees"],
    ],
  },
};

// ================================================================ helpers
const W = Object.fromEntries(WORDS.map((w) => [w.key, w.text]));
const S = Object.fromEntries(SETTINGS.map((s) => [s.key, s.value]));
const rand = (n) => "R" + Number(n).toLocaleString("en-ZA").replace(/[,  ]/g, " ");
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const VARS = { free_from: rand(S.free_shipping_from), shipping_fee: rand(S.shipping_fee) };
// Same rules as fmt() in site/js/site.js: keep them in step.
function fmt(text, block = false) {
  let h = esc(text).replace(/\{(\w+)\}/g, (m, k) => VARS[k] ?? m).replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  if (block) return h.split(/\n\s*\n/).map((p) => `<p>${p.trim().replace(/\n/g, "<br>")}</p>`).join("\n");
  return h.replace(/\n/g, "<br>");
}
const w = (key) => `data-w="${key}">${fmt(W[key])}`; // usage: <h1 ${w("x")}</h1>
const plain = (p) => `${p.name}${p.script ? " " + p.script : ""}`;
const lockup = (p) => `${esc(p.name)}${p.script ? ` <span class="lockup-script">${esc(p.script)}</span>` : ""}`;
const fromPrice = (p) => Math.min(...[p.price_small, p.price_large].filter((n) => n !== "" && n != null));

const img = (id, alt, { sizes = "100vw", cls = "", eager = false } = {}) =>
  `<img src="img/w/${id}-1024.jpg" srcset="img/w/${id}-560.jpg 560w, img/w/${id}-1024.jpg 1024w" sizes="${sizes}" width="1024" height="1536" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ""} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
const rabbit = () => `<img src="img/rabbit.png" width="240" height="180" alt="">`;

function head(title, desc) {
  return `<!doctype html>
<html lang="en-ZA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${DRAFT ? '<meta name="robots" content="noindex, nofollow">\n' : ""}<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="img/w/p21-1024.jpg">
<meta name="theme-color" content="#4a1420">
<link rel="icon" href="img/rabbit.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=Forum&family=Pinyon+Script&display=swap">
<script>document.documentElement.classList.add("js")</script>
<link rel="stylesheet" href="css/site.css">
<script src="js/config.js"></script>
<script src="js/shop-data.js"></script>
<script src="js/site.js" defer></script>
</head>`;
}

const NAV = [
  { href: "index.html", label: "Home page" },
  { label: "Your table", children: [{ href: "tablecloths.html", label: "Tablecloths" }, { href: "napkins.html", label: "Napkins" }] },
  { label: "Our story", children: [{ href: "our-story.html", label: "Her legacy" }, { href: "our-story.html#video", label: "Video" }] },
  { href: "limited-edition.html", label: "Limited edition" },
];

function header(current) {
  const cur = (h) => (h === current ? ' aria-current="page"' : "");
  const menu = NAV.map((n) => !n.children
    ? `<li><a class="menu-top" href="${n.href}"${cur(n.href)}>${n.label}</a></li>`
    : `<li><span class="menu-top">${n.label}</span><ul>${n.children.map((c) => `<li><a href="${c.href}"${cur(c.href)}>${c.label}</a></li>`).join("")}</ul></li>`).join("");
  const inline = [["tablecloths.html", "Tablecloths"], ["our-story.html", "Our story"], ["limited-edition.html", "Limited edition"]]
    .map(([h, l]) => `<a href="${h}"${cur(h)}>${l}</a>`).join("");
  return `<a class="skip" href="#main">Skip to content</a>
<div class="preview-flag" data-preview-flag hidden>You’re seeing your preview edits from the admin, on this device only. <a href="admin/index.html">Back to admin</a></div>
<header class="bar">
  <div class="bar-in">
    <details class="menu" data-menu>
      <summary aria-label="Menu"><span class="burger" aria-hidden="true"><i></i><i></i><i></i></span><span class="menu-word">Menu</span></summary>
      <nav class="menu-panel" aria-label="Site"><ul class="menu-list">${menu}</ul></nav>
    </details>
    <nav class="bar-links" aria-label="Main">${inline}</nav>
    <a class="bar-mark" href="index.html" aria-label="The Watercolourist’s Daughter, home">${rabbit()}</a>
    <a class="bag-btn" href="#bag" data-bag-open><span>Bag</span> <span class="bag-count" data-bag-count>0</span></a>
  </div>
</header>`;
}

const provinces = ["Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo", "Mpumalanga", "North West", "Northern Cape", "Western Cape"];
const footer = `<footer class="foot" id="site-footer">
  <div class="container foot-in">
    <a class="foot-mark" href="index.html">${rabbit()}<span>The Watercolourist’s Daughter</span></a>
    <nav class="foot-nav" aria-label="Footer">
      <div><p class="foot-h">Your table</p><a href="tablecloths.html">Tablecloths</a><a href="napkins.html">Napkins</a></div>
      <div><p class="foot-h">Our story</p><a href="our-story.html">Her legacy</a><a href="our-story.html#video">Video</a></div>
      <div><p class="foot-h">Ordering</p><a href="limited-edition.html">Limited edition</a><a href="index.html#delivery">Shipping and care</a></div>
    </nav>
    <p class="foot-small">© 2026 The Watercolourist’s Daughter. Paintings by Lindy Acton. Photographs by Kelly.</p>
  </div>
</footer>
<aside class="bag" id="bag" aria-label="Your bag" data-bag hidden>
  <div class="bag-in">
    <div class="bag-top"><h2 data-bag-title>Your bag</h2><button type="button" class="bag-close" data-bag-close>Close</button></div>
    <div data-bag-view>
      <ul class="bag-list" data-bag-list></ul>
      <p class="bag-empty" data-bag-empty>Your bag is empty.</p>
      <div class="bag-foot" data-bag-foot hidden>
        <p class="bag-total"><span>Subtotal</span> <span data-bag-total>R0</span></p>
        <p class="bag-note" data-bag-ship></p>
        <button type="button" class="btn btn-solid btn-wide" data-checkout>Checkout</button>
      </div>
    </div>
    <form class="checkout" data-checkout-form hidden novalidate>
      <button type="button" class="bag-back" data-checkout-back>Back to your bag</button>
      <fieldset>
        <legend>Your details</legend>
        <div class="field-row">
          <label class="field"><span>First name</span><input name="first" autocomplete="given-name" required></label>
          <label class="field"><span>Surname</span><input name="last" autocomplete="family-name" required></label>
        </div>
        <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
        <label class="field"><span>Phone (for the courier)</span><input name="phone" type="tel" autocomplete="tel"></label>
      </fieldset>
      <fieldset>
        <legend>Delivery</legend>
        <label class="choice"><input type="radio" name="delivery" value="courier" checked> <span>Courier to your door <em data-ship-courier></em></span></label>
        <label class="choice" data-pickup-choice><input type="radio" name="delivery" value="pickup"> <span>Local pick-up <em>free, we’ll email to arrange</em></span></label>
        <div class="address" data-address>
          <label class="field"><span>Street address</span><input name="line1" autocomplete="address-line1" required></label>
          <label class="field"><span>Suburb</span><input name="line2" autocomplete="address-line2"></label>
          <div class="field-row">
            <label class="field"><span>City or town</span><input name="city" autocomplete="address-level2" required></label>
            <label class="field"><span>Postal code</span><input name="postcode" autocomplete="postal-code" inputmode="numeric" required></label>
          </div>
          <label class="field"><span>Province</span><select name="province" autocomplete="address-level1">${provinces.map((p) => `<option>${p}</option>`).join("")}</select></label>
        </div>
      </fieldset>
      <div class="sum">
        <p><span>Subtotal</span><span data-sum-sub></span></p>
        <p><span>Delivery</span><span data-sum-ship></span></p>
        <p class="sum-total"><span>Total</span><span data-sum-total></span></p>
      </div>
      <p class="form-error" data-checkout-error role="alert"></p>
      <button type="submit" class="btn btn-solid btn-wide" data-pay>Pay securely with PayFast</button>
      <p class="bag-note">You’ll pay on PayFast’s secure page by card or instant EFT, then come back here.</p>
    </form>
  </div>
</aside>
<div class="scrim" data-scrim hidden></div>`;

function page(file, { title, desc, current, body, cls = "" }) {
  writeFileSync(new URL(file, OUT), `${head(title, desc)}
<body class="${cls}">
${header(current ?? file)}
<main id="main">
${body}
</main>
${footer}
</body>
</html>
`);
}

const card = (p, sizes) => {
  const ph = PHOTOS[p.id];
  const alt = ph.photos.find((x) => x[0] === ph.cover)?.[1] ?? plain(p);
  return `
      <li data-card="${p.id}">
        <a class="card" href="${p.id}.html">
          <span class="card-img">${img(ph.cover, alt, { sizes })}${img(ph.photos[0][0], "", { sizes, cls: "card-alt" })}<span class="card-flag" data-pf="flag" hidden></span></span>
          <h3 class="lockup" data-pf="lockup">${lockup(p)}</h3>
          <span class="card-price" data-pf="from">From ${rand(fromPrice(p))}</span>
        </a>
      </li>`;
};
const cardList = (list, sizes) => list.map((p) => card(p, sizes)).join("");
const CARD_SIZES = "(min-width: 60rem) 30vw, (min-width: 40rem) 45vw, 90vw";

// ================================================================ pages
page("index.html", {
  title: "The Watercolourist’s Daughter · Tablecloths from Lindy Acton’s paintings",
  desc: "Limited-edition tablecloths printed from the original paintings of Lindy Acton, in small batches, from South Africa.",
  body: `
<section class="hero" aria-labelledby="hero-h">
  <div class="hero-pics">
    ${img("p21", "Fruit & Flora Vintage hung behind a bentwood chair with orange flowers in a silver jug", { sizes: "(min-width: 48rem) 34vw, 100vw", eager: true, cls: "hp hp-main" })}
    ${img("p17", "Fruit & Flora White on a round table set in long grass", { sizes: "34vw", cls: "hp hp-side", eager: true })}
    ${img("p10", "Apple Lily draped over a fence rail, pink lilies and red apples", { sizes: "34vw", cls: "hp hp-side", eager: true })}
  </div>
  <div class="hero-text container">
    <h1 id="hero-h" ${w("home_headline")}</h1>
    <p ${w("home_sentence")}</p>
    <a class="btn btn-light" href="tablecloths.html" ${w("home_button")}</a>
  </div>
</section>

<section class="sec" aria-labelledby="table-h">
  <div class="container">
    <div class="sec-head">
      <h2 id="table-h" ${w("table_heading")}</h2>
      <p ${w("table_intro")}</p>
    </div>
    <ul class="cards">${cardList(PRODUCTS, CARD_SIZES)}
    </ul>
  </div>
</section>

<section class="letter" aria-labelledby="letter-h">
  <div class="container letter-in">
    <figure class="letter-pic" data-reveal>${img("p11", "Pink lilies from the Apple Lily painting, printed on cloth and draped over a fence", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
    <div class="letter-text">
      <h2 id="letter-h" class="script">Dear Reader,</h2>
      <div class="letter-body" data-wb="letter">${fmt(W.letter, true)}</div>
      <p class="sign" ${w("letter_sign")}</p>
      <a class="link-light" href="our-story.html">Read her legacy</a>
    </div>
  </div>
</section>

<section class="sec sizes" aria-labelledby="sizes-h">
  <div class="container sizes-in">
    <div class="sizes-text">
      <h2 id="sizes-h" ${w("sizes_heading")}</h2>
      <dl class="size-list">
        ${["small", "large"].map((s) => `<div class="size-row"><dt ${w(`size_${s}_label`)}</dt><dd class="size-seats" ${w(`size_${s}_seats`)}</dd><dd class="size-price" data-size-from="${s}">${rand(PRODUCTS[0][`price_${s}`])}</dd></div>`).join("\n        ")}
      </dl>
      <p ${w("details")}</p>
    </div>
    <figure class="sizes-pic">${img("p18", "Fruit & Flora White laid over a garden table, the cloth falling to the grass", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
  </div>
</section>

<section class="sec delivery" id="delivery" aria-labelledby="del-h">
  <div class="container">
    <h2 id="del-h" class="visually-hidden">Shipping and care</h2>
    <div class="facts">
      ${[1, 2, 3].map((i) => `<div><h3 ${w(`fact${i}_title`)}</h3><p ${w(`fact${i}_text`)}</p></div>`).join("\n      ")}
    </div>
  </div>
</section>
`,
});

page("tablecloths.html", {
  title: "Tablecloths · The Watercolourist’s Daughter",
  desc: "Fruit & Flora Vintage, Fruit & Flora White and Apple Lily: tablecloths printed from Lindy Acton’s paintings.",
  body: `
<section class="sec sec-first" aria-labelledby="tc-h">
  <div class="container">
    <div class="sec-head">
      <h1 id="tc-h">Tablecloths</h1>
      <p ${w("tablecloths_intro")}</p>
    </div>
    <ul class="cards">${cardList(PRODUCTS, CARD_SIZES)}
    </ul>
  </div>
</section>`,
});

for (const p of PRODUCTS) {
  const ph = PHOTOS[p.id];
  const [first] = ph.photos;
  const thumbs = ph.photos.map(([id, alt], i) => `
          <li><button type="button" class="thumb" data-thumb="${id}" data-alt="${esc(alt)}" aria-label="Show photo ${i + 1} of ${ph.photos.length}" aria-pressed="${i === 0}"><img src="img/w/${id}-560.jpg" width="560" height="840" alt="" loading="lazy" decoding="async"></button></li>`).join("");
  const sizeOpts = ["small", "large"].map((s, i) => `
            <label class="size-opt">
              <span class="size-opt-price" data-price-for="${s}">${rand(p[`price_${s}`])}</span>
              <input type="radio" name="size" value="${s}"${i === 0 ? " checked" : ""}>
              <span class="size-opt-box" ${w(`size_${s}_label`)}</span>
              <span class="size-opt-seats" ${w(`size_${s}_seats`)}</span>
            </label>`).join("");

  page(`${p.id}.html`, {
    title: `${plain(p)} tablecloth · The Watercolourist’s Daughter`,
    desc: `${plain(p)}: a limited-edition tablecloth printed from an original painting by Lindy Acton.`,
    current: "tablecloths.html",
    cls: "is-product",
    body: `
<section class="product container" aria-labelledby="p-h">
  <div class="gallery" data-gallery>
    <figure class="gallery-main">${img(first[0], first[1], { sizes: "(min-width: 60rem) 52vw, 100vw", eager: true })}</figure>
    <ul class="thumbs">${thumbs}
    </ul>
  </div>
  <div class="buy" data-product="${p.id}">
    <h1 id="p-h" class="lockup" data-pf="lockup">${lockup(p)}</h1>
    <p class="buy-intro" ${w("product_intro")}</p>
    <form class="buy-form" data-buy data-id="${p.id}" data-img="img/w/${ph.cover}-560.jpg">
      <fieldset class="size-pick">
        <legend class="visually-hidden">Size</legend>${sizeOpts}
      </fieldset>
      <p class="stock-msg" data-stock-msg></p>
      <div class="buy-bar" data-buy-bar>
        <div class="qty" role="group" aria-label="Quantity">
          <button type="button" data-qty="-1" aria-label="One fewer">−</button>
          <input type="number" name="qty" value="1" min="1" max="10" inputmode="numeric" aria-label="Quantity">
          <button type="button" data-qty="1" aria-label="One more">+</button>
        </div>
        <button type="submit" class="btn btn-add">Add to bag</button>
      </div>
      <p class="buy-msg" data-buy-msg role="status"></p>
    </form>
    <form class="waitlist" data-waitlist hidden novalidate>
      <p>This size is sold out. Leave your email and we’ll tell you when the next batch arrives.</p>
      <div class="waitlist-row">
        <label class="visually-hidden" for="wl-${p.id}">Email</label>
        <input id="wl-${p.id}" type="email" name="email" autocomplete="email" placeholder="Your email" required>
        <button type="submit" class="btn btn-solid">Join the waiting list</button>
      </div>
      <p class="buy-msg" data-waitlist-msg role="status"></p>
    </form>
    <div class="info">
      <details open><summary>Description</summary><p data-pf="description">${fmt(p.description)}</p></details>
      <details><summary>Details</summary><p ${w("details")}</p></details>
      <details><summary>Care instructions</summary><p ${w("care")}</p></details>
      <details><summary>Shipping</summary><p ${w("shipping")}</p></details>
    </div>
  </div>
</section>

<section class="sec" aria-labelledby="more-h">
  <div class="container">
    <h2 id="more-h" class="sec-title">More for your table</h2>
    <ul class="cards cards-2">${cardList(PRODUCTS.filter((o) => o !== p), "(min-width: 40rem) 45vw, 90vw")}
    </ul>
  </div>
</section>`,
  });
}

page("our-story.html", {
  title: "Her legacy · The Watercolourist’s Daughter",
  desc: "Georgia on her mother, the artist Lindy Acton, and the lily painting that kept its colour on a Harare veranda for thirty years.",
  body: `
<section class="story" aria-labelledby="story-h">
  <figure class="story-pic">${img("p23", "Fruit & Flora Vintage hung in long grass behind a bentwood chair and a jug of orange flowers", { sizes: "(min-width: 60rem) 50vw, 100vw", eager: true })}</figure>
  <div class="story-text">
    <h1 id="story-h">Her legacy</h1>
    <p class="script">Dear Reader,</p>
    <div class="letter-body" data-wb="letter">${fmt(W.letter, true)}</div>
    <p class="sign" ${w("letter_sign")}</p>
  </div>
</section>

<section class="sec video" id="video" aria-labelledby="video-h">
  <div class="container">
    <h2 id="video-h" class="sec-title">Video</h2>
    <!-- SLOT: Georgia's film. Swap the figure for <video controls poster="img/w/p13-1024.jpg" src="video/her-legacy.mp4"></video> once the file is ready. -->
    <figure class="video-frame">${img("p13", "Fruit & Flora Vintage on a fence under tall pines", { sizes: "100vw" })}<p class="video-note" ${w("video_note")}</p></figure>
  </div>
</section>`,
});

page("napkins.html", {
  title: "Napkins · The Watercolourist’s Daughter",
  desc: "Napkins printed from Lindy Acton’s paintings, to match the tablecloths.",
  body: `
<section class="sec sec-first simple" aria-labelledby="n-h">
  <div class="container simple-in">
    <div>
      <h1 id="n-h">Napkins</h1>
      <p ${w("napkins_text")}</p>
      <a class="btn btn-solid" href="tablecloths.html">See the tablecloths</a>
    </div>
    <figure>${img("p24", "Fruit & Flora Vintage folded over a bentwood chair beside orange flowers", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
  </div>
</section>`,
});

page("limited-edition.html", {
  title: "Limited edition · The Watercolourist’s Daughter",
  desc: "Every range is printed in small batches. When a batch sells out, a waiting list opens for the next.",
  body: `
<section class="sec sec-first simple" aria-labelledby="le-h">
  <div class="container simple-in">
    <div>
      <h1 id="le-h">Limited edition</h1>
      <p ${w("details")}</p>
      <p ${w("limited_text")}</p>
      <a class="btn btn-solid" href="tablecloths.html">Shop the first batch</a>
    </div>
    <figure>${img("p12", "Fruit & Flora Vintage hung along a fence beneath pine trees", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
  </div>
</section>`,
});

page("thank-you.html", {
  title: "Thank you · The Watercolourist’s Daughter",
  desc: "Your order has been received.",
  current: "",
  body: `
<section class="sec sec-first simple" aria-labelledby="ty-h">
  <div class="container simple-in">
    <div>
      <h1 id="ty-h">Thank you</h1>
      <p ${w("thanks_text")}</p>
      <p data-order-ref></p>
      <a class="btn btn-solid" href="index.html">Back to the home page</a>
    </div>
    <figure>${img("p25", "Fruit & Flora Vintage thrown over a bentwood chair beside orange flowers", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
  </div>
</section>`,
});

// ================================================================ data files
const SEED = { products: PRODUCTS, words: WORDS, settings: SETTINGS, todo: TODO, covers: Object.fromEntries(Object.entries(PHOTOS).map(([id, p]) => [id, p.cover])) };
writeFileSync(new URL("js/shop-data.js", OUT), `// Generated by build.mjs: the starting content. The live site reads the Google Sheet when it is connected.\nwindow.SHOP_SEED = ${JSON.stringify(SEED, null, 1)};\n`);
mkdirSync(GAS, { recursive: true });
writeFileSync(new URL("Seed.gs", GAS), `// Generated by build.mjs: the starting rows setup() writes into an empty sheet.\nvar SEED = ${JSON.stringify(SEED, null, 1)};\n`);

console.log("built", ["index", "tablecloths", ...PRODUCTS.map((p) => p.id), "our-story", "napkins", "limited-edition", "thank-you"].join(", "));
