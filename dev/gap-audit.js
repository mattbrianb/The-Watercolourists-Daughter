// Paste into the browser console (or load via the dev tools) on any page of the site.
// Flags the two kinds of empty space that look like a mistake:
//   1. a grid whose last row leaves a third or more of its width empty
//   2. side-by-side columns whose heights differ by more than 400px
window.gapAudit = async () => {
  document.querySelectorAll("img[loading=lazy]").forEach((i) => { i.loading = "eager"; });
  document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) {} });
  await new Promise((r) => setTimeout(r, 1500));
  const out = [];
  const shown = (k) => { const s = getComputedStyle(k); const r = k.getBoundingClientRect(); return s.display !== "none" && s.position !== "absolute" && s.position !== "fixed" && r.height > 0 && r.width > 0; };
  document.querySelectorAll("main *").forEach((b) => {
    const cs = getComputedStyle(b);
    if (!/grid|flex/.test(cs.display)) return;
    const r = b.getBoundingClientRect();
    if (r.height < 240 || r.width < 500) return;
    const kids = [...b.children].filter(shown);
    if (kids.length < 2) return;
    const rect = (k) => k.getBoundingClientRect();
    const name = (b.className && String(b.className).split(" ")[0]) || b.tagName.toLowerCase();
    // 1. the last row
    const rowTops = [...new Set(kids.map((k) => Math.round(rect(k).top)))].sort((a, c) => a - c);
    if (rowTops.length > 1) {
      const last = kids.filter((k) => Math.round(rect(k).top) === rowTops[rowTops.length - 1]);
      const first = kids.filter((k) => Math.round(rect(k).top) === rowTops[0]);
      const right = Math.max(...last.map((k) => rect(k).right));
      if (first.length > 1 && last.length < first.length && r.right - right > r.width * 0.3) out.push(`${name}: the last row leaves ${Math.round(r.right - right)}px empty`);
    }
    // 2. columns of very different height
    const top = kids.filter((k) => rect(k).top < r.top + 24);
    if (top.length > 1 && top.every((k) => rect(k).width < r.width * 0.8)) {
      const hs = top.map((k) => Math.round(rect(k).height));
      if (Math.max(...hs) - Math.min(...hs) > 400) out.push(`${name}: columns are ${hs.join(" and ")}px tall`);
    }
  });
  return [...new Set(out)];
};
