// Builds the static site into ./site, plus the starting data for the Google Sheet.
// Run: node build.mjs
//
// The wording, prices, stock and settings below are only the STARTING values.
// Once the Google Sheet is connected, Georgie edits them in the admin portal (site/admin/)
// and the live site reads them from the sheet. Photos and page structure stay here.
import { writeFileSync, mkdirSync, readFileSync, existsSync, unlinkSync } from "node:fs";

const OUT = new URL("./site/", import.meta.url);
// The site's own address: used for canonical links, link previews and the sitemap.
const SITE_URL = "https://thewatercolouristsdaughter.co.za/";
// true keeps search engines out of every page (it was on while Georgia reviewed the site).
const DRAFT = false;
// "Set the table" is off until there is full artwork of each print (Georgia, Dec 2026). true brings the page
// and its menu links back; the pieces are js/table.js, css/table.css and img/w/c-*, n-*, t-linen.
const TABLE_PAGE = false;
const GAS = new URL("./apps-script/", import.meta.url);
// Pixel sizes of every web photo (written by the photo-resize step), so images reserve the right space.
const DIMS = JSON.parse(readFileSync(new URL("./photos.json", import.meta.url), "utf8"));

// ================================================================ editable data (starting values)
const SETTINGS = [
  { key: "shipping_fee", label: "Courier fee in rand, added to every courier order", value: 150 },
  { key: "free_shipping_from", label: "Free courier delivery from this order total (leave empty for no free delivery)", value: "" },
  { key: "pickup_enabled", label: "Offer free local pick-up at checkout (yes or no)", value: "yes" },
  { key: "low_stock_at", label: "Show “only a few left” when stock is at or below", value: 3 },
  { key: "contact_email", label: "Contact email shown on the website (replies to order emails go here too)", value: "" },
  { key: "order_email", label: "Email me each new order at this address (leave empty for no emails)", value: "" },
];

// Text formatting Georgie can use: *word* for italics, an empty line for a new paragraph,
// {free_from} and {shipping_fee} for the amounts in Settings.
const WORDS = [
  ["Home page", "home_sentence", "Sentence under “A Legacy on Linen”", "*Limited edition* tablecloths & napkins with original artwork done by the *late Lindy Acton*"],
  ["Home page", "home_button", "Button on the first screen", "Shop the limited edition"],
  ["Home page", "table_heading", "Heading above the tablecloths", "Your table"],
  ["Home page", "table_intro", "Line beside that heading", "Three paintings, each printed as a tablecloth in two sizes."],
  ["Home page", "napkins_heading", "Heading above the napkins", "Napkins"],
  ["Home page", "napkins_intro", "Line beside that heading", "The same three prints, 50cm square, sold as a set of 4."],
  ["Home page", "why_short", "Wine band: the short version of Why limited edition",
    `When my mum passed away, I was left with a choice. I could keep the magnificent collection of work she had created tucked away, treasured privately, or I could find a way to share the extraordinary talent, beauty and brilliance that had been placed in my hands.

I chose to share it.`],
  ["Home page", "sizes_heading", "Heading of the sizes section", "Two sizes, for four or for ten"],
  ["Home page", "fact1_title", "Bottom of page, first heading", "Courier delivery {shipping_fee}"],
  ["Home page", "fact1_text", "Bottom of page, first text", "To your door, anywhere in South Africa. Local pick-up is available on request."],
  ["Home page", "fact2_title", "Bottom of page, second heading", "Limited edition"],
  ["Home page", "fact2_text", "Bottom of page, second text", "Every piece comes with a certificate, stamped with our logo and signed by Georgia."],
  ["Home page", "fact3_title", "Bottom of page, third heading", "Cold wash, air dry"],
  ["Home page", "fact3_text", "Bottom of page, third text", "A soft, lightweight poly that lasts. Handle it with care and it will keep its colour."],
  ["Product pages", "product_intro", "Line under every tablecloth name", "Exclusive, original art work done by the *late Lindy Acton*. Limited edition table linen made by *The Watercolourist’s Daughter*."],
  ["Product pages", "details", "Details, on tablecloth pages", "All our ranges are printed in small batches. Once the batch is sold out, a waiting list will be made available for the drop of the next batch."],
  ["Product pages", "napkin_details", "Details, on napkin pages", "All the napkins are a generous 50x50cm in size. I love generous!\n\nSold as a set of 4."],
  ["Product pages", "napkin_about", "Lines under every napkin description", "All the napkins are a generous 50x50cm in size.\n\nSold as a set of 4."],
  ["Product pages", "care", "Care instructions", "This soft, lightweight poly is a durable fabric. To preserve its longevity, always handle with care.\nCold wash & air dry."],
  ["Product pages", "shipping", "Shipping", "Courier delivery in South Africa is {shipping_fee}.\nLocal pick-up is available on request."],
  ["Sizes", "size_small_label", "Tablecloth, smaller size", "1.44m × 2.5m"],
  ["Sizes", "size_small_seats", "Tablecloth, smaller size seats", "4 to 6 seater"],
  ["Sizes", "size_large_label", "Tablecloth, larger size", "1.44m × 3m"],
  ["Sizes", "size_large_seats", "Tablecloth, larger size seats", "8 to 10 seater"],
  ["Sizes", "napkin_size_label", "Napkin size", "50cm x 50cm"],
  ["Sizes", "napkin_size_note", "Line under the napkin size", "sold as a set of 4 napkins"],
  ["Other pages", "tablecloths_intro", "Tablecloths page, under “The Table Cloth”",
    "This tablecloth is designed with the idea in mind that you embrace and indulge in the explosion of colour.\nA beautiful way to step out of your comfort zone. It is more than just a cloth, it is a work of art, it is the foundation of bringing together people you love, creating priceless memories and the beginning of being a part of something truly meaningful."],
  ["Other pages", "napkins_text", "Napkins page, green band",
    "The famous saying that dynamite comes in small packages couldn’t be more true for our exquisite napkins. These 3 beauties are the same prints as our *limited edition* tablecloths.\nPerfect to have a matching set or let them hero on their own on a beautiful white tablecloth. I’ll leave the designing to YOU!"],
  ["Other pages", "why_text", "Why limited edition page (an empty line starts a new paragraph)",
    `It is no secret that, when an artist passes away, their work often becomes one of the most enduring ways in which they are remembered. Their paintings become a window into who they were, a way of keeping a little piece of them present long after they are gone.

When my mum passed away, I was left with a choice. I could keep the magnificent collection of work she had created tucked away, treasured privately, or I could find a way to share the extraordinary talent, beauty and brilliance that had been placed in my hands.

I chose to share it.

The Watercolourist’s Daughter was born from a deep love, an immense admiration and a devotion to ensuring that the woman behind the paintings is never forgotten. It is my way of giving her work a life beyond the walls of our home, allowing it to find its way into the homes and hearts of others.

When you purchase a piece from The Watercolourist’s Daughter, you are doing more than bringing something beautiful into your home. You are becoming part of the story, and part of the continued legacy of an extraordinary woman.

That is why nothing we create is intended to be mass-produced or endlessly replicated. Each piece is released as a limited work of art, with its own sense of individuality, meaning and permanence.

Much like an original limited-edition print, every piece will carry its own mark of authenticity. Your tablecloth or napkins will come with a certificate, personally stamped with our logo, individually signed by me, Georgia, the founder of The Watercolourist’s Daughter, and accompanied by its own unique story.

Once a tablecloth or napkin has reached the end of its limited release, it will never be reproduced again on tablecloths or napkins.

I want every person who owns a piece to know that they have something more than a beautiful product. They have a small, tangible part of a much bigger story. A piece of a legacy that I hold incredibly close to my heart.

My mum’s life, her talent, her extraordinary eye for detail and the beauty she brought into the world deserve to be celebrated, shared and remembered.

I cannot bring her back, but I can continue to share what she left behind. I can give her work new life, introduce it to people who may never have known her, and ensure that the brilliance of what she created continues to be part of people’s everyday lives.

And perhaps, in doing so, a little more of her will live on in all the homes her art finds its way into.`],
  ["Other pages", "batch_intro", "Limited edition page, above what is left", "This is what is left of the first release."],
  ["Other pages", "video_note", "Video page, line under the film", "Welcome to the beginning of The Watercolourist’s Daughter."],
  ["Other pages", "ordering_how", "Ordering page, how ordering works",
    "Choose your painting and size, add it to your bag, and pay by card on Yoco’s secure page. You’ll get an email with your order straight away, and another when it is on its way."],
  ["Other pages", "thanks_text", "Thank-you page after paying", "Thank you for your order. Your payment is being confirmed, and an email with your order details is on its way."],
].map(([page, key, label, text]) => ({ key, page, label, text }));

// kind: "tablecloth" has two sizes (small, large); "napkin" has one (kept in the "small" columns).
const PRODUCTS = [
  {
    id: "fruit-flora-vintage", kind: "tablecloth", name: "Fruit & Flora", script: "Vintage",
    price_small: 1899, price_large: 2199, stock_small: "", stock_large: "", visible: "yes",
    description: "This artwork is a wonderfully rich, abundant celebration of nature, bringing together an extravagant arrangement of fruit, flowers, foliage and berries in a tapestry of colour and intricate detail.\nThe Vintage palette is particularly captivating: its rich burgundy and plum set the mood.",
  },
  {
    id: "fruit-flora-fresh", kind: "tablecloth", name: "Fruit & Flora", script: "Fresh",
    price_small: 1899, price_large: 2199, stock_small: "", stock_large: "", visible: "yes",
    description: "The same abundant arrangement of fruit, flowers, foliage and berries, set on a white background.\nThe White palette is light and fresh, made for long lunches outside on a beautiful summer’s day.",
  },
  {
    id: "apples-lilies", kind: "tablecloth", name: "Apples & Lilies", script: "",
    price_small: 1899, price_large: 2199, stock_small: "", stock_large: "", visible: "yes",
    description: "Pink & white lilies and ripe red apples painted largely with the loose, bright colour of her early-style watercolours.",
  },
  {
    id: "napkins-fruit-flora-vintage", kind: "napkin", name: "Fruit & Flora", script: "Vintage",
    price_small: 580, price_large: "", stock_small: "", stock_large: "", visible: "yes",
    description: "Our *Fruit & Flora Vintage* napkin is complimented with a beautiful burnt orange border making it stand out perfectly against our tablecloths.",
  },
  {
    id: "napkins-fruit-flora-fresh", kind: "napkin", name: "Fruit & Flora", script: "Fresh",
    price_small: 580, price_large: "", stock_small: "", stock_large: "", visible: "yes",
    description: "Our *Fruit & Flora Fresh* napkin is complimented with a beautiful deep, rich plum border making the centre white pop.",
  },
  {
    id: "napkins-apples-lilies", kind: "napkin", name: "Apples & Lilies", script: "",
    price_small: 580, price_large: "", stock_small: "", stock_large: "", visible: "yes",
    description: "The Apples & Lilies napkins are a personal favourite. Their deep richness and bright green border hold their own precious story and really hero your table.",
  },
];
const CLOTHS = PRODUCTS.filter((p) => p.kind === "tablecloth");
const NAPKINS = PRODUCTS.filter((p) => p.kind === "napkin");
const sizesOf = (p) => (p.kind === "napkin" ? ["small"] : ["small", "large"]);
const noun = (p) => (p.kind === "napkin" ? "napkins" : "tablecloth");

const TODO = [
  { task: "Enter how many of each tablecloth and napkin set you have (leave a box empty if you don’t want it counted)", where: "Products", done: "" },
  { task: "Check the courier fee and the contact email", where: "Settings", done: "" },
  { task: "Read the Details wording on tablecloths: it still mentions a next batch, and Why limited edition says a design is never reprinted", where: "Words", done: "" },
];

// ================================================================ photos and page structure (Matt edits)
// Photo ids: p## and s## are the first gallery downloads; a/b/c/d#### are the photographer's
// SHOT_01/02/03/04 frames, f-* the front-on fence photos cropped closer. The first photo in each list is the main picture on the product page.
const PHOTOS = {
  "fruit-flora-vintage": {
    detail: "d-vintage", cover: "f-vintage",
    photos: [
      ["p12", "Fruit & Flora Vintage hung along a fence beneath tall pine trees"],
      ["p14", "The Vintage tablecloth draped over a wooden fence in a sunny field"],
      ["p22", "The Vintage tablecloth up close behind a bentwood chair and a jug of orange flowers"],
      ["p15", "The Vintage tablecloth hanging on a fence, its oranges and violets catching the light"],
      ["p25", "The Vintage tablecloth thrown over a bentwood chair beside orange flowers"],
      ["p21", "The Vintage tablecloth hung behind a bentwood chair with orange flowers in a silver jug"],
      ["s05", "An apricot resting on the Vintage cloth, seen from above"],
    ],
    scenes: [["s05", "An apricot on the Vintage cloth, seen from above"], ["s04", "The Vintage print close up, with an apricot"]],
  },
  "fruit-flora-fresh": {
    detail: "d-white", cover: "f-fresh",
    photos: [
      ["p02", "Fruit & Flora Fresh hung along a fence beneath tall pine trees"],
      ["p04", "The Fresh tablecloth draped over a wooden fence under a blue sky"],
      ["p18", "The Fresh tablecloth on a round table set in long grass, a bowl of greens on top"],
      ["p05", "The Fresh tablecloth up close: white anemones, plums and berries"],
      ["p20", "The Fresh tablecloth pooled around a table in the shade"],
      ["p16", "The Fresh tablecloth on a garden table under dark trees"],
      ["s02", "A loaf wrapped in a Fresh napkin on a wooden board, the cloth beneath"],
    ],
    scenes: [["s02", "A loaf wrapped in a Fresh napkin, tied with string, on a wooden board"], ["s15", "Napkins in all three paintings folded on a wooden board"]],
  },
  "apples-lilies": {
    detail: "d-apple-lily", cover: "f-apple-lily",
    photos: [
      ["p06", "Apples & Lilies hung along a fence beneath tall pine trees"],
      ["p09", "The Apples & Lilies tablecloth hanging on a fence in a green field"],
      ["p26", "A jug of kale on a wicker stool against the Apples & Lilies print"],
      ["p11", "Pink lilies on the Apples & Lilies tablecloth, draped over a fence rail"],
      ["p31", "Apples & Lilies spread on the grass with a basket of berries and a silver jug"],
      ["p28", "Apples & Lilies hung behind a wicker stool with a jug of kale"],
      ["s16", "A red pepper on a white plate set on Apples & Lilies, seen from above"],
    ],
    scenes: [["s16", "A red pepper on a white plate set on Apples & Lilies, seen from above"], ["s10", "Apples and pears on an Apples & Lilies napkin, seen from above"]],
  },
  "napkins-fruit-flora-vintage": {
    detail: "b0029", cover: "b0047",
    photos: [
      ["b0047", "A Fruit & Flora Vintage napkin laid flat, with its burnt orange border"],
      ["b0029", "A folded Vintage napkin on painted cloth"],
      ["d0003", "A Vintage napkin pegged to a line against a white wall"],
      ["d0042", "A Vintage napkin hanging from two pegs"],
      ["s06", "An apricot resting on the Vintage print"],
      ["d0041", "Vintage and Fresh napkins draped on a line"],
    ],
  },
  "napkins-fruit-flora-fresh": {
    detail: "b0026", cover: "b0024",
    photos: [
      ["b0024", "A Fruit & Flora Fresh napkin laid flat, with its deep plum border"],
      ["b0026", "A folded Fresh napkin on painted cloth"],
      ["d0011", "A Fresh napkin pegged to a line against a white wall"],
      ["d0044", "A Fresh napkin hanging from two pegs"],
      ["s01", "A loaf wrapped in a Fresh napkin and tied with string"],
      ["d0039", "Two napkins draped on a line"],
    ],
  },
  "napkins-apples-lilies": {
    detail: "b0040", cover: "b0045",
    photos: [
      ["b0045", "An Apples & Lilies napkin laid flat, with its bright green border"],
      ["b0040", "A folded Apples & Lilies napkin on painted cloth"],
      ["d0005", "An Apples & Lilies napkin pegged to a line against a white wall"],
      ["d0007", "An Apples & Lilies napkin on a line, up close"],
      ["s03", "A bunch of rosemary tied with an Apples & Lilies napkin"],
      ["s09", "Apples and pears on an Apples & Lilies napkin, on a wooden board"],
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
const wb = (key) => `data-wb="${key}">${fmt(W[key], true)}`; // paragraphs
const plain = (p) => `${p.name}${p.script ? " " + p.script : ""}`;
const lockup = (p) => `${esc(p.name)}${p.script ? ` <span class="lockup-script">${esc(p.script)}</span>` : ""}`;
const fromPrice = (p) => Math.min(...[p.price_small, p.price_large].filter((n) => n !== "" && n != null));
const priceLine = (p) => (p.kind === "napkin" ? `Set of 4, ${rand(p.price_small)}` : `From ${rand(fromPrice(p))}`);

const img = (id, alt, { sizes = "100vw", cls = "", eager = false } = {}) => {
  const [iw, ih] = DIMS[id] || [1024, 1536];
  return `<img src="img/w/${id}-1024.jpg" srcset="img/w/${id}-560.jpg 560w, img/w/${id}-1024.jpg 1024w" sizes="${sizes}" width="${iw}" height="${ih}" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ""} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
};
const rabbit = () => `<img src="img/rabbit.png" width="240" height="180" alt="">`;

function head(title, desc, extra = "", file = "", hide = false) {
  const url = SITE_URL + (file === "index.html" ? "" : file);
  return `<!doctype html>
<html lang="en-ZA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${DRAFT || hide ? '<meta name="robots" content="noindex, nofollow">\n' : `<link rel="canonical" href="${url}">\n`}<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE_URL}img/w/p16-1024.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#4a1420">
<link rel="icon" href="img/rabbit.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=Forum&family=Pinyon+Script&display=swap">
<script>document.documentElement.classList.add("js")</script>
<link rel="stylesheet" href="css/site.css">
<script src="js/config.js"></script>
<script src="js/shop-data.js"></script>
<script src="js/site.js" defer></script>${extra}
</head>`;
}

const NAV = [
  { href: "index.html", label: "Home page" },
  { label: "Your table", children: [{ href: "tablecloths.html", label: "Tablecloths" }, { href: "napkins.html", label: "Napkins" }, ...(TABLE_PAGE ? [{ href: "set-the-table.html", label: "Set the table" }] : [])] },
  { href: "video.html", label: "The video" },
  { href: "limited-edition.html", label: "Limited edition" },
];

function header(current) {
  const cur = (h) => (h === current ? ' aria-current="page"' : "");
  const menu = NAV.map((n) => !n.children
    ? `<li><a class="menu-top" href="${n.href}"${cur(n.href)}>${n.label}</a></li>`
    : `<li><span class="menu-top">${n.label}</span><ul>${n.children.map((c) => `<li><a href="${c.href}"${cur(c.href)}>${c.label}</a></li>`).join("")}</ul></li>`).join("");
  const inline = [["tablecloths.html", "Tablecloths"], ["napkins.html", "Napkins"], ["limited-edition.html", "Limited edition"]]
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
      <div><p class="foot-h">Your table</p><a href="tablecloths.html">Tablecloths</a><a href="napkins.html">Napkins</a>${TABLE_PAGE ? `<a href="set-the-table.html">Set the table</a>` : ""}</div>
      <div><p class="foot-h">The story</p><a href="limited-edition.html">Why limited edition</a><a href="video.html">The video</a><a href="https://www.instagram.com/thewatercolouristsdaughter/" target="_blank" rel="noopener">Instagram</a></div>
      <div><p class="foot-h">Ordering</p><a href="ordering.html">Delivery and care</a><a href="ordering.html#contact" data-contact-link hidden>Email us</a></div>
    </nav>
    <p class="foot-small">© 2026 The Watercolourist’s Daughter. Paintings by Lindy Acton.</p>
  </div>
</footer>
<aside class="bag" id="bag" aria-label="Your bag" data-bag hidden>
  <div class="bag-in">
    <div class="bag-top"><h2 data-bag-title>Your bag</h2><button type="button" class="bag-close" data-bag-close>Close</button></div>
    <div data-bag-view>
      <p class="form-error" data-pay-failed role="alert" hidden>That payment didn’t go through, so your order hasn’t been placed. Your bag is still here if you’d like to try again.</p>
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
      <button type="submit" class="btn btn-solid btn-wide" data-pay>Pay securely with Yoco</button>
      <p class="bag-note">You’ll pay by card on Yoco’s secure page, then come back here.</p>
    </form>
  </div>
</aside>
<div class="scrim" data-scrim hidden></div>`;

const LISTED = []; // pages that go in the sitemap
function page(file, { title, desc, current, body, cls = "", extra = "", hide = false }) {
  if (!hide) LISTED.push(file);
  writeFileSync(new URL(file, OUT), `${head(title, desc, extra, file, hide)}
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

// A product card that turns over: the styled photo on the front, the painting up close on the back.
const card = (p, sizes) => {
  const ph = PHOTOS[p.id];
  const alt = ph.photos.find((x) => x[0] === ph.cover)?.[1] ?? ph.photos[0][1];
  const label = p.kind === "napkin" ? `${plain(p)} napkins` : plain(p);
  return `
      <li class="flip" data-card="${p.id}">
        <a class="card" href="${p.id}.html">
          <span class="card-img flip-box">
            <span class="flip-inner">
              <span class="flip-face flip-front">${img(ph.cover, alt, { sizes })}<span class="card-flag" data-pf="flag" hidden></span></span>
              <span class="flip-face flip-back" aria-hidden="true">${img(ph.detail, "", { sizes })}
                <span class="flip-info"><span class="lockup" data-pf="lockup">${lockup(p)}</span><span data-pf="from">${priceLine(p)}</span><span class="flip-cta">See the ${noun(p)}</span></span>
              </span>
            </span>
          </span>
          <h3 class="lockup" data-pf="lockup">${lockup(p)}</h3>
          <span class="card-price" data-pf="from">${priceLine(p)}</span>
        </a>
        <button type="button" class="flip-turn" aria-pressed="false" aria-label="Turn ${esc(label)} over for a closer look"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/></svg></button>
      </li>`;
};
const cardList = (list, sizes) => list.map((p) => card(p, sizes)).join("");
const CARD_SIZES = "(min-width: 60rem) 30vw, (min-width: 40rem) 45vw, 90vw";

// ================================================================ home
page("index.html", {
  title: "The Watercolourist’s Daughter · A legacy on linen",
  desc: "Limited edition tablecloths and napkins with original artwork by the late Lindy Acton, from South Africa.",
  body: `
<section class="hero" aria-labelledby="hero-h">
  <figure class="hero-pic">${img("p16", "Fruit & Flora Fresh on a round garden table under dark trees, a bowl of greens on top", { sizes: "(min-width: 60rem) 50vw, 100vw", eager: true })}</figure>
  <div class="hero-text">
    <h1 id="hero-h" class="hero-lock"><span class="hero-s">A</span> <span class="hero-l">Legacy <span class="hero-s hero-on">on</span></span> <span class="hero-l">Linen</span></h1>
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
    <ul class="cards">${cardList(CLOTHS, CARD_SIZES)}
    </ul>
  </div>
</section>

<section class="sec sec-tint" aria-labelledby="nap-h">
  <div class="container">
    <div class="sec-head">
      <h2 id="nap-h" ${w("napkins_heading")}</h2>
      <p ${w("napkins_intro")}</p>
    </div>
    <ul class="cards">${cardList(NAPKINS, CARD_SIZES)}
    </ul>
  </div>
</section>

<section class="letter" aria-labelledby="why-h">
  <div class="container letter-in">
    <figure class="letter-pic" data-reveal>${img("p11", "Pink lilies from the Apples & Lilies painting, printed on cloth and draped over a fence", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
    <div class="letter-text">
      <h2 id="why-h" class="why-lock"><span class="script">Why</span> limited edition</h2>
      <div class="letter-body" ${wb("why_short")}</div>
      <a class="link-light" href="limited-edition.html">Read the whole story</a>
    </div>
  </div>
</section>

<section class="sec sizes" aria-labelledby="sizes-h">
  <div class="container sizes-in">
    <div class="sizes-text">
      <h2 id="sizes-h" ${w("sizes_heading")}</h2>
      <dl class="size-list">
        ${["small", "large"].map((s) => `<div class="size-row"><dt ${w(`size_${s}_label`)}</dt><dd class="size-seats" ${w(`size_${s}_seats`)}</dd><dd class="size-price" data-size-from="${s}">${rand(CLOTHS[0][`price_${s}`])}</dd></div>`).join("\n        ")}
      </dl>
${TABLE_PAGE ? `      <a class="link-quiet" href="set-the-table.html">See them laid on the table</a>
` : ""}    </div>
    <figure class="sizes-pic">${img("p18", "Fruit & Flora Fresh laid over a garden table, the cloth falling to the grass", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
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

// ================================================================ tablecloths
const sizeRows = (p) => sizesOf(p).map((s) => `
            <div class="rs-row"><dt ${w(`size_${s}_label`)}</dt><dd class="rs-seats" ${w(`size_${s}_seats`)}</dd><dd class="rs-price" data-price-for="${s}">${rand(p[`price_${s}`])}</dd><dd class="rs-avail" data-avail-for="${s}"></dd></div>`).join("");

page("tablecloths.html", {
  title: "Tablecloths · The Watercolourist’s Daughter",
  desc: "Fruit & Flora Vintage, Fruit & Flora Fresh and Apples & Lilies: limited edition tablecloths printed from Lindy Acton’s paintings.",
  body: `
<section class="cloth-intro" aria-labelledby="tc-h">
  <div class="cloth-panel">
    <h1 id="tc-h" class="cloth-lock"><span class="script">The</span> Table cloth</h1>
    <p ${w("tablecloths_intro")}</p>
${TABLE_PAGE ? `    <a class="link-quiet" href="set-the-table.html">Lay them on the table</a>
` : ""}  </div>
</section>

<section class="sec" aria-label="The tablecloths">
  <div class="container">
    <div class="rows">${CLOTHS.map((p, i) => {
      const ph = PHOTOS[p.id];
      return `
      <article class="row${i % 2 ? " row-flip" : ""}" data-row="${p.id}" aria-labelledby="row-${p.id}">
        <div class="row-pics">
          <a class="row-main" href="${p.id}.html" tabindex="-1" aria-hidden="true">${img(ph.cover, "", { sizes: "(min-width: 60rem) 34vw, 70vw" })}</a>
          <figure class="row-detail">${img(ph.detail, `${plain(p)} up close: the painted detail printed on the cloth`, { sizes: "(min-width: 60rem) 18vw, 40vw" })}</figure>
        </div>
        <div class="row-text">
          <h2 id="row-${p.id}" class="lockup" data-pf="lockup">${lockup(p)}</h2>
          <p class="row-desc" data-pf="description">${fmt(p.description)}</p>
          <dl class="row-sizes">${sizeRows(p)}
          </dl>
          <a class="btn btn-solid" href="${p.id}.html">Choose your size</a>
        </div>
      </article>`;
    }).join("")}
    </div>
  </div>
</section>`,
});

// ================================================================ product pages (tablecloths and napkins)
for (const p of PRODUCTS) {
  const ph = PHOTOS[p.id];
  const [first] = ph.photos;
  const nap = p.kind === "napkin";
  const pair = PRODUCTS.find((o) => o.id === (nap ? p.id.replace(/^napkins-/, "") : `napkins-${p.id}`));
  const more = [pair, ...PRODUCTS.filter((o) => o.kind === p.kind && o !== p)].filter(Boolean);
  const thumbs = ph.photos.map(([id, alt], i) => {
    const [tw, th] = DIMS[id] || [1024, 1536];
    return `
        <li><button type="button" class="thumb" data-thumb="${id}" data-alt="${esc(alt)}" aria-label="Show photo ${i + 1} of ${ph.photos.length}" aria-pressed="${i === 0}"><img src="img/w/${id}-560.jpg" width="560" height="${Math.round(560 * th / tw)}" alt="" loading="lazy" decoding="async"></button></li>`;
  }).join("");
  const rows = sizesOf(p).map((s, i) => `
        <label class="size-row2">
          <input type="radio" name="size" value="${s}" form="buy-${p.id}"${i === 0 ? " checked" : ""}>
          <span class="sr-label" ${nap ? w("napkin_size_label") : w(`size_${s}_label`)}</span>
          <span class="sr-price" data-price-for="${s}">${rand(p[`price_${s}`])}</span>
          <span class="sr-seats" ${nap ? w("napkin_size_note") : w(`size_${s}_seats`)}</span>
          <span class="sr-avail" data-avail-for="${s}">Available</span>
        </label>`).join("");

  page(`${p.id}.html`, {
    title: `${plain(p)} ${noun(p)} · The Watercolourist’s Daughter`,
    desc: nap
      ? `${plain(p)} napkins: 50cm square, sold as a set of 4, printed from an original painting by Lindy Acton.`
      : `${plain(p)}: a limited edition tablecloth printed from an original painting by Lindy Acton.`,
    current: nap ? "napkins.html" : "tablecloths.html",
    cls: "is-product",
    body: `
<section class="product container" data-product="${p.id}" data-gallery aria-labelledby="p-h">
  <div class="p-left">
  <figure class="gallery-main">${img(first[0], first[1], { sizes: "(min-width: 60rem) 52vw, 100vw", eager: true })}</figure>
  <div class="p-text">
    <h1 id="p-h" class="lockup" data-pf="lockup">${lockup(p)}</h1>
    ${nap ? `<p class="p-kind">Napkins</p>` : `<p class="buy-intro" ${w("product_intro")}</p>`}
    <p class="p-desc" data-pf="description">${fmt(p.description)}</p>
    ${nap ? `<div class="p-about" ${wb("napkin_about")}</div>` : ""}
    <fieldset class="size-rows">
      <legend class="visually-hidden">${nap ? "Size" : "Choose a size"}</legend>${rows}
    </fieldset>
    <p class="stock-msg" data-stock-msg></p>
  </div>
  </div>
  <div class="p-right">
  <div class="p-buy">
    <form class="buy-form" id="buy-${p.id}" data-buy data-id="${p.id}" data-img="img/w/${ph.cover}-560.jpg">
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
      <p>${nap ? "These are sold out." : "This size is sold out."} Leave your email and we’ll tell you if any come back.</p>
      <div class="waitlist-row">
        <label class="visually-hidden" for="wl-${p.id}">Email</label>
        <input id="wl-${p.id}" type="email" name="email" autocomplete="email" placeholder="Your email" required>
        <button type="submit" class="btn btn-solid">Join the waiting list</button>
      </div>
      <p class="buy-msg" data-waitlist-msg role="status"></p>
    </form>
    <div class="info">
      <details><summary>Description</summary><p data-pf="description">${fmt(p.description)}</p></details>
      <details><summary>Details</summary>${nap ? `<div class="info-body" ${wb("napkin_details")}</div>` : `<p ${w("details")}</p>`}</details>
      <details><summary>Care instructions</summary><p ${w("care")}</p></details>
      <details><summary>Shipping</summary><p ${w("shipping")}</p></details>
    </div>
  </div>
  <ul class="thumbs">${thumbs}
  </ul>
  </div>
</section>

<section class="sec" aria-labelledby="more-h">
  <div class="container">
    <h2 id="more-h" class="sec-title">More for your table</h2>
    <ul class="cards">${cardList(more, CARD_SIZES)}
    </ul>
  </div>
</section>`,
  });
}

// ================================================================ napkins
page("napkins.html", {
  title: "Napkins · The Watercolourist’s Daughter",
  desc: "Limited edition napkins in the same three prints as the tablecloths: 50cm square, sold as a set of 4.",
  body: `
<section class="nap-hero" aria-labelledby="n-h">
  <figure class="nap-pic">${img("a0082", "Three hands holding up one napkin in each painting against a white wall", { sizes: "(min-width: 60rem) 60vw, 100vw", eager: true })}</figure>
  <h1 id="n-h">Napkins</h1>
  <div class="nap-band"><p ${w("napkins_text")}</p></div>
</section>

<section class="sec" aria-labelledby="nl-h">
  <div class="container">
    <h2 id="nl-h" class="sec-title">The three prints</h2>
    <ul class="cards">${cardList(NAPKINS, CARD_SIZES)}
    </ul>
  </div>
</section>

<section class="sec napkin-uses" aria-labelledby="nu-h">
  <div class="container">
    <h2 id="nu-h" class="sec-title">Around the table</h2>
    <ul class="mosaic">${[
      ["d0040", "Napkins in all three paintings draped along a line"],
      ["s01", "A loaf wrapped in a napkin and tied with string"],
      ["s03", "A bunch of rosemary tied with a napkin"],
      ["s08", "Apples and pears on an Apples & Lilies napkin"],
      ["s13", "Napkins folded on a wooden board beside the cloth"],
      ["d0020", "Three napkins hanging from a line against a white wall"],
    ].map(([id, alt]) => `<li>${img(id, alt, { sizes: "(min-width: 60rem) 30vw, 50vw" })}</li>`).join("")}</ul>
  </div>
</section>`,
});

// ================================================================ why limited edition
const availTable = (list, caption, cols) => `
      <table class="batch">
        <caption class="visually-hidden">${caption}</caption>
        <thead><tr><th scope="col">${cols[0]}</th>${cols.slice(1).map((c) => `<th scope="col" ${c}</th>`).join("")}</tr></thead>
        <tbody>${list.map((p) => `
          <tr data-row="${p.id}"><th scope="row"><a href="${p.id}.html" class="lockup" data-pf="lockup">${lockup(p)}</a></th>${sizesOf(p).map((s) => `<td data-avail-for="${s}">Available</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>`;

page("limited-edition.html", {
  title: "Why limited edition · The Watercolourist’s Daughter",
  desc: "Why every tablecloth and napkin is a limited release, signed and certified, and never reprinted.",
  body: `
<section class="why" aria-labelledby="le-h">
  <div class="why-in">
    <h1 id="le-h" class="why-title"><span class="why-w">Why</span> Limited edition</h1>
    <div class="why-body" ${wb("why_text")}</div>
  </div>
</section>

<section class="sec" aria-labelledby="left-h">
  <div class="container batch-in">
    <div class="batch-text">
      <h2 id="left-h" class="sec-title">What is left</h2>
      <p class="batch-intro" ${w("batch_intro")}</p>
      ${availTable(CLOTHS, "Tablecloths left in the first release", ["Tablecloth", w("size_small_label"), w("size_large_label")])}
      ${availTable(NAPKINS, "Napkin sets left in the first release", ["Napkins", `>Set of 4`])}
      <a class="btn btn-solid" href="tablecloths.html">Shop the tablecloths</a>
    </div>
    <figure class="batch-pic">${img("p12", "Fruit & Flora Vintage hung along a fence beneath pine trees", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
  </div>
</section>`,
});

// ================================================================ the video
page("video.html", {
  title: "The video · The Watercolourist’s Daughter",
  desc: "A film about Lindy Acton, her paintings and the linen made from them.",
  body: `
<section class="sec sec-first video-page" aria-labelledby="v-h">
  <div class="container video-in">
    <h1 id="v-h" class="sec-title">The Video</h1>
    <!-- Georgia's film, taken from her reel (the words are part of the picture). To replace it, swap site/video/the-video.mp4. -->
    <figure class="video-portrait"><video controls playsinline preload="metadata" poster="img/lindy-at-college.jpg" width="720" height="1280" aria-label="A film about Lindy Acton, told in old family photographs with captions">
      <source src="video/the-video.mp4" type="video/mp4">
      <a href="video/the-video.mp4">Watch the film</a>
    </video></figure>
    <p class="video-caption" ${w("video_note")}</p>
    <a class="link-quiet" href="https://www.instagram.com/thewatercolouristsdaughter/" target="_blank" rel="noopener">Follow The Watercolourist’s Daughter on Instagram</a>
  </div>
</section>`,
});

// ================================================================ delivery and care
page("ordering.html", {
  title: "Delivery and care · The Watercolourist’s Daughter",
  desc: "How ordering works, delivery across South Africa, local pick-up and caring for your table linen.",
  body: `
<section class="sec sec-first" aria-labelledby="o-h">
  <div class="container ordering-in">
    <figure class="ordering-pic">${img("p20", "Fruit & Flora Fresh pooled around a garden table in the shade", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
    <div class="ordering-text">
      <h1 id="o-h">Delivery and care</h1>
      <section aria-labelledby="o1"><h2 id="o1">How ordering works</h2><p ${w("ordering_how")}</p></section>
      <section aria-labelledby="o2"><h2 id="o2">Delivery</h2><p ${w("shipping")}</p></section>
      <section aria-labelledby="o3"><h2 id="o3">Caring for your linen</h2><p ${w("care")}</p></section>
      <section aria-labelledby="o4"><h2 id="o4">Limited edition</h2><p ${w("fact2_text")}</p><a class="link-quiet" href="limited-edition.html">Why limited edition</a></section>
      <section id="contact" aria-labelledby="o5" data-contact hidden><h2 id="o5">Questions?</h2><p>Email us at <a class="contact-mail" href="ordering.html" data-contact-link data-contact-text>our contact address</a>.</p></section>
    </div>
  </div>
</section>`,
});

// ================================================================ set the table
if (TABLE_PAGE) page("set-the-table.html", {
  title: "Set the table · The Watercolourist’s Daughter",
  desc: "See each of Lindy Acton’s paintings two ways: as napkins on white linen, then as the whole tablecloth.",
  current: "set-the-table.html",
  cls: "is-table",
  extra: `\n<link rel="stylesheet" href="css/table.css">\n<script src="js/table.js" defer></script>`,
  body: `
<section class="tt" data-tt aria-labelledby="tt-h">
  <h1 id="tt-h" class="visually-hidden">Set the table</h1>
  <div class="tt-sticky" aria-hidden="false">
    <div class="tt-room">
      <div class="tt-light tt-l-night"></div><div class="tt-light tt-l-day"></div><div class="tt-light tt-l-dusk"></div>
      <div class="tt-stage">
        <svg class="tt-defs" aria-hidden="true" focusable="false"><defs>
          <linearGradient id="twd-steel" x1="0" x2="1" y1="0" y2="0"><stop offset="0" class="st-a"/><stop offset="0.45" class="st-b"/><stop offset="1" class="st-a"/></linearGradient>
          <linearGradient id="twd-blade" x1="0" x2="1" y1="0" y2="0"><stop offset="0" class="st-b"/><stop offset="0.6" class="st-c"/><stop offset="1" class="st-a"/></linearGradient>
        </defs></svg>
        <div class="tt-table" data-table>
          <div class="tt-wood"></div>
          <div class="tt-linen"></div>
          <div class="tt-cloths" data-cloths></div>
          <div class="tt-places" data-places></div>
          <div class="tt-centre" data-centre>
            <span class="tt-candle"><i></i></span>
            <span class="tt-bowl"><i></i></span>
            <span class="tt-candle"><i></i></span>
          </div>
        </div>
      </div>
    </div>
    <div class="tt-card" data-card aria-live="polite"></div>
    <ol class="tt-dots" data-dots aria-hidden="true"></ol>
  </div>
  <div class="tt-steps" data-steps></div>
  <div class="tt-static container">
    <h2 class="tt-static-intro">Each painting, laid on the table in turn</h2>
    <ul class="cards">${cardList(CLOTHS, CARD_SIZES)}
    </ul>
  </div>
</section>`,
});

// ================================================================ thank you
page("thank-you.html", {
  hide: true, // only reached after paying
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
      <p data-order-paid role="status"></p>
      <a class="btn btn-solid" href="index.html">Back to the home page</a>
    </div>
    <figure>${img("p25", "Fruit & Flora Vintage thrown over a bentwood chair beside orange flowers", { sizes: "(min-width: 60rem) 40vw, 100vw" })}</figure>
  </div>
</section>`,
});

// pages Georgia asked to remove, and pages that were renamed
for (const gone of ["our-story.html", "fruit-flora-white.html", "apple-lily.html", ...(TABLE_PAGE ? [] : ["set-the-table.html"])]) {
  const f = new URL(gone, OUT);
  if (existsSync(f)) unlinkSync(f);
}

// ================================================================ data files
const pick = (k) => Object.fromEntries(Object.entries(PHOTOS).map(([id, p]) => [id, p[k]]));
const SEED = { products: PRODUCTS, words: WORDS, settings: SETTINGS, todo: TODO, covers: pick("cover"), details: pick("detail"), scenes: Object.fromEntries(Object.entries(PHOTOS).map(([id, p]) => [id, p.scenes || []])) };
writeFileSync(new URL("sitemap.xml", OUT), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${LISTED.map((f) => `<url><loc>${SITE_URL}${f === "index.html" ? "" : f}</loc></url>`).join("\n")}
</urlset>
`);
writeFileSync(new URL("robots.txt", OUT), DRAFT ? "User-agent: *\nDisallow: /\n" : `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);
writeFileSync(new URL("js/shop-data.js", OUT), `// Generated by build.mjs: the starting content. The live site reads the Google Sheet when it is connected.\nwindow.SHOP_SEED = ${JSON.stringify(SEED, null, 1)};\n`);
mkdirSync(GAS, { recursive: true });
writeFileSync(new URL("Seed.gs", GAS), `// Generated by build.mjs: the starting rows setup() writes into an empty sheet.\nvar SEED = ${JSON.stringify(SEED, null, 1)};\n`);

console.log("built", ["index", "tablecloths", "napkins", ...PRODUCTS.map((p) => p.id), "limited-edition", "video", "ordering", ...(TABLE_PAGE ? ["set-the-table"] : []), "thank-you"].join(", "));
