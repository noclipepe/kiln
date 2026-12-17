#!/usr/bin/env node
// Look at a page the way a user would: load it in headless Chrome, optionally hover / click / drag / wait, then screenshot.
// No dependencies (Node 22+, any installed Chrome or Edge). Prints console errors.
//
//   node shot.mjs page.html out.png [steps...]
//   steps, run in order:   wait=800   scroll=#pricing   click=#next   hover=.row:nth-child(3)   down=#play   up   drag=#seek:0.2:0.7   eval=js   shot=mid.png
//   options:               --size=1440x900   --slow=8   --chrome=<path to chrome.exe>
//
//   --slow=N runs the page's clock N times slower (timers, requestAnimationFrame time, CSS animations and transitions),
//   and every wait= is then counted in the page's own time. Use it to catch the middle of a transition exactly:
//   with --slow=8, "click=#next wait=300 shot=mid.png" captures the state 300 ms into the transition, every time.
//   frames=name:count:every  takes a burst: frames=tr:6:120 writes tr-1.png ... tr-6.png, 120 ms (page time) apart.
//
//   node shot.mjs index.html rest.png wait=1500
//   node shot.mjs index.html end.png wait=1000 click=#next wait=250 shot=mid.png wait=1500      (mid.png = the middle of a transition)
//   node shot.mjs index.html press.png wait=800 down=#play wait=120
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process"; import { pathToFileURL } from "node:url";
const args = process.argv.slice(2), opt = {}, pos = [];
for (const a of args) { const m = /^--(\w+)=(.*)$/.exec(a); if (m) opt[m[1]] = m[2]; else pos.push(a); }
const [page, out, ...steps] = pos;
if (!page || !out) { console.error("usage: node shot.mjs page.html out.png [wait=ms click=sel hover=sel down=sel up drag=sel:from:to eval=js shot=file.png] [--size=1440x900] [--chrome=path]"); process.exit(1); }
const [W, H] = (opt.size || "1440x900").split("x").map(Number), SLOW = Math.max(1, +opt.slow || 1);
const candidates = [opt.chrome, process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].filter(Boolean);
const exe = candidates.find((p) => fs.existsSync(p));
if (!exe) { console.error("Chrome not found. Pass --chrome=<path>."); process.exit(1); }
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "shot-"));
const proc = spawn(exe, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile, `--window-size=${W},${H}`, "--hide-scrollbars", "--mute-audio",
  "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const waiting = new Map();
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
async function main() {
  let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {} }
  if (!port) throw new Error("Chrome did not start");
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); }
    else if (m.method === "Runtime.exceptionThrown") console.log("PAGE ERROR:", m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === "Runtime.consoleAPICalled" && (m.params.type === "error" || m.params.type === "warning")) console.log("CONSOLE " + m.params.type + ":", m.params.args.map((a) => a.value ?? a.description).join(" ")); };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  if (SLOW > 1) await send("Page.addScriptToEvaluateOnNewDocument", { source: `(k=>{const pn=performance.now.bind(performance),t0=pn(),dn=Date.now.bind(Date),d0=dn();
    performance.now=()=>t0+(pn()-t0)/k;Date.now=()=>Math.round(d0+(dn()-d0)/k);
    const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>raf(()=>cb(performance.now()));
    const st=window.setTimeout.bind(window),si=window.setInterval.bind(window);
    window.setTimeout=(f,ms,...a)=>st(f,(ms||0)*k,...a);window.setInterval=(f,ms,...a)=>si(f,(ms||0)*k,...a);
    const tick=()=>{try{document.getAnimations().forEach(a=>{if(!a.__slow){a.__slow=1;a.playbackRate=a.playbackRate/k}})}catch(e){}raf(tick)};raf(tick)})(${SLOW})` });
  const url = /^(https?|file):/.test(page) ? page : pathToFileURL(path.resolve(page.split("?")[0])).href + (page.includes("?") ? page.slice(page.indexOf("?")) : "");
  await send("Page.navigate", { url }); await sleep(600 * Math.min(SLOW, 3));
  const shot = async (file) => { const r = await send("Page.captureScreenshot", { format: file.endsWith(".jpg") ? "jpeg" : "png" }); fs.writeFileSync(file, Buffer.from(r.data, "base64")); console.log("wrote", file); };
  const point = async (sel, fx = .5, fy = .5) => { const r = await send("Runtime.evaluate", { returnByValue: true, expression: `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect();return [r.left+r.width*${fx},r.top+r.height*${fy}]})()` });
    if (!r.result.value) throw new Error("no element matches " + sel); return r.result.value; };
  const mouse = (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : extra.buttons ?? 0, clickCount: 1, ...extra });
  let last = [W / 2, H / 2];
  const glide = async (x, y, buttons = 0) => { for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", last[0] + (x - last[0]) * i / 12, last[1] + (y - last[1]) * i / 12, { buttons }); await sleep(16); } last = [x, y]; };
  for (const s of steps) { const k = s.split("=")[0], v = s.slice(k.length + 1);
    if (k === "wait") await sleep(+v * SLOW);
    else if (k === "frames") { const [name, n, every] = v.split(":"); for (let i = 1; i <= +n; i++) { await shot(`${name}-${i}.png`); if (i < +n) await sleep(+every * SLOW); } }
    else if (k === "shot") await shot(v);
    // scroll=#section (to an element) | scroll=600 (to a pixel offset) | scroll=bottom. Instant, whatever the page's scroll-behavior.
    else if (k === "scroll") { await send("Runtime.evaluate", { expression: `(()=>{const v=${JSON.stringify(v)},o={behavior:"instant"};if(v==="bottom")scrollTo({top:document.documentElement.scrollHeight,...o});else if(/^[0-9]+$/.test(v))scrollTo({top:+v,...o});else{const e=document.querySelector(v);if(!e)throw new Error("scroll: no element "+v);e.scrollIntoView({block:"start",...o});}})()` }); await sleep(250 * SLOW); }
    else if (k === "eval") await send("Runtime.evaluate", { expression: v });
    else if (k === "hover") { const [x, y] = await point(v); await glide(x, y); }
    else if (k === "down") { const [x, y] = await point(v); await glide(x, y); await mouse("mousePressed", x, y, { buttons: 1 }); }
    else if (k === "up") await mouse("mouseReleased", last[0], last[1]);
    else if (k === "click") { const [x, y] = await point(v); await glide(x, y); await mouse("mousePressed", x, y, { buttons: 1 }); await sleep(90); await mouse("mouseReleased", x, y); }
    else if (k === "drag") { const m = /^(.*):([\d.]+):([\d.]+)$/.exec(v); if (!m) throw new Error("drag=selector:from:to  (fractions of the element's width)");
      const [x1, y1] = await point(m[1], +m[2]), [x2] = await point(m[1], +m[3]); await glide(x1, y1); await mouse("mousePressed", x1, y1, { buttons: 1 }); await glide(x2, y1, 1); await mouse("mouseReleased", x2, y1); }
    else throw new Error("unknown step " + s); }
  await shot(out);
}
main().catch((e) => { console.error("shot failed:", e.message); process.exitCode = 1; }).finally(async () => { try { ws && ws.close(); } catch {} proc.kill(); await sleep(300); try { fs.rmSync(profile, { recursive: true, force: true }); } catch {} });
