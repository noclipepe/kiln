#!/usr/bin/env node
// Makes one self-contained HTML file: inlines every local <script src> and <link rel="stylesheet">, and every web-font
// stylesheet (Google Fonts, Fontshare or any other remote CSS with @font-face) together with its font files, so the
// result needs no network. Only the font subsets the page's text actually uses are kept.
// usage: node bundle.mjs page.html [out.html] [--no-fonts]      (default: overwrites page.html)
import fs from "node:fs";
import path from "node:path";
const args = process.argv.slice(2), noFonts = args.includes("--no-fonts"), [src, out = src] = args.filter((a) => !a.startsWith("--"));
if (!src) { console.error("usage: node bundle.mjs page.html [out.html] [--no-fonts]"); process.exit(1); }
const dir = path.dirname(path.resolve(src));
const local = (u) => !/^(https?:)?\/\//.test(u) && !u.startsWith("data:");
let html = fs.readFileSync(src, "utf8"), n = 0, fonts = 0, left = [];
html = html.replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)><\/script>/g, (m, a, u, b) => {
  if (!local(u)) return m;
  n++; return "<script" + (a + b).replace(/\s+$/, "") + ">\n" + fs.readFileSync(path.join(dir, u), "utf8").replace(/<\/script/gi, "<\\/script") + "\n</script>";
});
// which characters the page uses, to choose font subsets
const used = new Set(); for (const ch of html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")) used.add(ch.codePointAt(0));
const needs = (range) => { if (!range) return true; return range.split(",").some((r) => { const m = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(r.trim()); if (!m) return true; const lo = parseInt(m[1].replace(/\?/g, "0"), 16), hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, "F"), 16); for (const c of used) if (c >= lo && c <= hi) return true; return false; }); };
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36" };   // a browser UA, so woff2 is served
async function fontCSS(url) {
  if (url.startsWith("//")) url = "https:" + url;
  const res = await fetch(url, { headers: UA }); if (!res.ok) throw new Error(res.status + " " + url);
  const css = await res.text(); if (!/@font-face/.test(css)) throw new Error("no @font-face in " + url);
  // One entry per font file: a variable font listed once per weight becomes one rule with a weight range, and of
  // several formats only woff2 is kept.
  const seen = new Map(); let o = "";
  for (const block of css.match(/@font-face\s*\{[^}]*\}/g) || []) {
    if (!needs((/unicode-range:\s*([^;}]+)/.exec(block) || [])[1])) continue;
    const urls = [...block.matchAll(/url\((["']?)([^)"']+)\1\)(?:\s*format\((["']?)([^)"']+)\3\))?/g)].map((m) => ({ u: new URL(m[2], url).href, fmt: m[4] || "" }));
    const pick = urls.find((x) => /woff2/.test(x.fmt + x.u)) || urls[0]; if (!pick) continue;
    const w = (/font-weight:\s*([^;}]+)/.exec(block) || [, "400"])[1].trim().split(/\s+/).map(Number);
    const key = pick.u + "|" + ((/font-style:\s*([^;}]+)/.exec(block) || [])[1] || "");
    if (seen.has(key)) { const e = seen.get(key); e.lo = Math.min(e.lo, ...w); e.hi = Math.max(e.hi, ...w); continue; }
    seen.set(key, { block, pick, lo: Math.min(...w), hi: Math.max(...w) });
  }
  for (const e of seen.values()) {
    const r = await fetch(e.pick.u, { headers: UA }); if (!r.ok) throw new Error(r.status + " " + e.pick.u);
    const type = /woff2/.test(e.pick.fmt + e.pick.u) ? "font/woff2" : /woff/.test(e.pick.fmt + e.pick.u) ? "font/woff" : "font/ttf";
    const data = `url(data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}) format("${type.slice(5) === "ttf" ? "truetype" : type.slice(5)}")`;
    o += e.block.replace(/src:\s*[^;}]+/, "src:" + data).replace(/font-weight:\s*[^;}]+/, "font-weight:" + (e.lo === e.hi ? e.lo : e.lo + " " + e.hi)).replace(/font-display:\s*[^;}]+/, "font-display:block") + "\n"; fonts++;
  }
  return o;
}
const links = html.match(/<link\b[^>]*?>/g) || [];
for (const m of links) {
  const u = (m.match(/\bhref=["']([^"']+)["']/) || [])[1]; if (!u) continue;
  if (/rel=["']preconnect["']/.test(m) && !noFonts) { html = html.replace(m, ""); continue; }
  if (!/rel=["']stylesheet["']/.test(m)) continue;
  if (local(u)) { n++; html = html.replace(m, () => "<style>\n" + fs.readFileSync(path.join(dir, u), "utf8") + "\n</style>"); continue; }
  if (noFonts) { left.push(u); continue; }
  try { const css = await fontCSS(u.replace(/&amp;/g, "&")); html = html.replace(m, () => "<style>\n" + css + "</style>"); } catch (e) { left.push(u + "  (" + e.message + ")"); }
}
fs.writeFileSync(out, html);
console.log("bundled " + n + " file(s)" + (fonts ? " and " + fonts + " font file(s)" : "") + " into " + out + " (" + Math.round(html.length / 1024) + " KB)");
if (left.length) console.log("STILL LOADED FROM THE NETWORK (the file is not self-contained):\n  " + left.join("\n  "));
const rest = (html.match(/(?:src|href)=["'](https?:)?\/\/[^"']+/g) || []).filter((x) => /^src=|\.css|fonts/.test(x) && !left.some((l) => x.includes(l.split("  ")[0])));
if (rest.length) console.log("other remote resources: " + rest.length);
