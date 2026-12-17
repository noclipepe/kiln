/*!
 * Glass: nine kinds of glass for the web, one API. Part of Kiln. MIT.
 *
 *   Glass.apply(el, { type: "blocks" })      or      <div data-glass-type="blocks">
 *   types: liquid, fluted, frosted, blocks, rain, dichroic, cathedral, bubble, lenticular
 *
 * Needs styles/liquid-glass/liquid-glass.js on the page first: every type is built on its lens optics (rim, light, edge).
 * Every type is real refraction of whatever is behind the element (an SVG displacement filter used as
 * backdrop-filter, Chromium). Other browsers get the same element as frosted glass with the type's surface pattern.
 * Every type works at any size (a full pane or a 44px button), reacts to press, and has a signature transition:
 * handle.play().
 */
(function () {
  "use strict";
  if (window.Glass) return;
  const NS = "http://www.w3.org/2000/svg", UA = navigator.userAgent;
  let REFRACT = /Chrome\/\d+/.test(UA) && !/Firefox|FxiOS|CriOS|EdgiOS/.test(UA);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const CSS = `@layer kit{
.gl{isolation:isolate}
.gl>:not(.gl-o){position:relative;z-index:1}
.gl-o{position:absolute;inset:0;z-index:0;border-radius:inherit;overflow:hidden;pointer-events:none}
.gl-o i{position:absolute;inset:0;border-radius:inherit;background-repeat:no-repeat;background-size:100% 100%}
.gl-o .gl-rim{box-shadow:inset 0 0 0 1px rgb(255 255 255/.16),inset 1px 1.5px 0 rgb(255 255 255/.42),inset -1px -1.5px 0 rgb(255 255 255/.14)}
.gl-edge .gl-o .gl-rim{box-shadow:inset 0 0 0 1px rgb(255 255 255/.22),inset 1.5px 2px 1px rgb(255 255 255/.6),inset -1.5px -2px 1px rgb(255 255 255/.22),inset 0 0 18px rgb(255 255 255/.10)}
.gl-fb{-webkit-backdrop-filter:blur(var(--gl-fb,10px)) saturate(1.3);backdrop-filter:blur(var(--gl-fb,10px)) saturate(1.3);background-color:rgb(255 255 255/.06)}
.gl-press{cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
}`;
  let booted = false, root = null, uid = 0;
  function boot() { if (booted) return; booted = true; const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); }
  function svgRoot() { if (!root) { root = document.createElementNS(NS, "svg"); root.setAttribute("aria-hidden", "true"); root.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none"; document.body.appendChild(root); } return root; }
  function sv(tag, attrs, parent) { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }

  /* one shared loop */
  const jobs = new Set(); let raf = 0, last = 0;
  function loop(now) { const dt = clamp((now - last) / 1000, 0, 0.1); last = now; jobs.forEach((f) => { if (f(dt, now / 1000) === false) jobs.delete(f); }); raf = jobs.size ? requestAnimationFrame(loop) : 0; }
  function run(f) { jobs.add(f); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } return f; }
  const ptr = { x: 0.5, y: 0.5, on: false };
  addEventListener("pointermove", (e) => { ptr.x = e.clientX / innerWidth; ptr.y = e.clientY / innerHeight; ptr.on = true; }, { passive: true });

  // maps are made at the screen's own pixel density and never stretched (only above ~6 megapixels are they capped)
  const dens = (w, h) => Math.min(Math.max(1, window.devicePixelRatio || 1), Math.sqrt(6e6 / Math.max(1, w * h)));
  /* a displacement field -> a map image. fn(x, y) returns [dx, dy] in px (where to look, relative to here). */
  function fieldMap(w, h, fn) {
    const rs = dens(w, h), W = Math.max(2, Math.round(w * rs)), H = Math.max(2, Math.round(h * rs));
    const fx = new Float32Array(W * H), fy = new Float32Array(W * H); let max = 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const d = fn((i + .5) / rs, (j + .5) / rs); const k = j * W + i; fx[k] = d[0]; fy[k] = d[1]; const m = Math.max(Math.abs(d[0]), Math.abs(d[1])); if (m > max) max = m; }
    return encode(W, H, fx, fy, max);
  }
  function encode(W, H, fx, fy, max) {
    const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), im = x.createImageData(W, H), d = im.data;
    for (let k = 0; k < W * H; k++) { d[k * 4] = Math.round(128 + clamp(fx[k] / max, -1, 1) * 127); d[k * 4 + 1] = Math.round(128 + clamp(fy[k] / max, -1, 1) * 127); d[k * 4 + 2] = 128; d[k * 4 + 3] = 255; }
    x.putImageData(im, 0, 0); return { url: c.toDataURL(), max };
  }
  /* round lenses (drops, bubbles): returns map + a mask (alpha where a lens is) + a highlight layer */
  function lensField(w, h, list, kind) {
    const rs = dens(w, h), W = Math.max(2, Math.round(w * rs)), H = Math.max(2, Math.round(h * rs));
    const fx = new Float32Array(W * H), fy = new Float32Array(W * H); let max = 1;
    const mc = document.createElement("canvas"); mc.width = W; mc.height = H; const mx = mc.getContext("2d");
    const hc = document.createElement("canvas"); hc.width = Math.round(w * rs); hc.height = Math.round(h * rs); const hx = hc.getContext("2d"); hx.scale(rs, rs);
    for (const q of list) {
      const cx = q[0], cy = q[1], r = q[2], ry = r * (q[3] || 1);
      const x0 = Math.max(0, Math.floor((cx - r) * rs)), x1 = Math.min(W - 1, Math.ceil((cx + r) * rs)), y0 = Math.max(0, Math.floor((cy - ry) * rs)), y1 = Math.min(H - 1, Math.ceil((cy + ry) * rs));
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const ux = ((i + .5) / rs - cx) / r, uy = ((j + .5) / rs - cy) / ry, d2 = ux * ux + uy * uy; if (d2 >= 1) continue;
        const k = j * W + i, e = 1 - d2 * d2;
        // drop: a tiny wide-angle lens, the picture inside is upside down. bubble: a soft magnifier with a hard bent rim.
        const g = kind === "drop" ? -(1.15 + 0.5 * d2) : -(0.45 * e) + 1.6 * Math.pow(d2, 5);
        fx[k] = ux * r * g * (kind === "drop" ? 1 : -1) * (kind === "drop" ? 1 : 1); fy[k] = uy * ry * g * (kind === "drop" ? 1 : -1);
        if (kind !== "drop") { fx[k] = -ux * r * 0.45 * e + ux * r * 1.5 * Math.pow(d2, 4); fy[k] = -uy * ry * 0.45 * e + uy * ry * 1.5 * Math.pow(d2, 4); }
        const m = Math.max(Math.abs(fx[k]), Math.abs(fy[k])); if (m > max) max = m;
      }
      mx.fillStyle = "#fff"; mx.beginPath(); mx.ellipse(cx * rs, cy * rs, r * rs, ry * rs, 0, 0, 7); mx.fill();
      // highlight: a bright crescent toward the light, a soft dark one away from it
      const gr = hx.createRadialGradient(cx - r * .35, cy - ry * .4, r * .05, cx, cy, Math.max(r, ry));
      gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(.35, "rgba(255,255,255,.06)"); gr.addColorStop(.82, "rgba(255,255,255,0)"); gr.addColorStop(.97, kind === "drop" ? "rgba(10,20,30,.28)" : "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      hx.fillStyle = gr; hx.beginPath(); hx.ellipse(cx, cy, r, ry, 0, 0, 7); hx.fill();
    }
    const m = encode(W, H, fx, fy, max); return { url: m.url, max: m.max, mask: mc.toDataURL(), hi: hc.toDataURL() };
  }

  // 1 across a cell, easing to 0 at its seam: the picture does not tear where two cells meet
  const seam = (e, wd) => { const t = clamp((1 - e) / (wd || 0.16), 0, 1); return t * t * (3 - 2 * t); };
  const TYPES = {
    /* clear, thick, bends at the rim */
    liquid: { d: { refraction: 1.2, bezel: "auto", frost: 0.6, dispersion: 0.06, saturation: 1.3 },
      play: (t) => ({ amount: 1 + 0.9 * Math.sin(Math.PI * t) * (1 - t) }) },
    /* ribs: every flute shows a squeezed slice */
    fluted: { d: { pitch: 22, zoom: 1.55, strength: null, frost: 0.5, saturation: 1.15 },
      play: (t) => ({ amount: t < .45 ? 1 - t / .45 : spring((t - .45) / .55) }) },
    /* matte, with a clear pattern cut through it */
    frosted: { d: { frost: 7, pattern: "dots", pitch: 34, cut: 0.42, saturation: 1.1 },
      play: (t) => ({ amount: t < .4 ? 1 - t / .4 : (t - .4) / .6 }) },
    /* a wall of blocks, each its own lens */
    blocks: { d: { cell: 64, zoom: 1.4, frost: 0.4, saturation: 1.1 },
      play: (t) => ({ amount: Math.cos(Math.PI * 2 * t) * (t < .5 ? 1 : spring((t - .5) / .5)) }) },
    /* misted glass with drops that refract and run down */
    rain: { d: { frost: 3.2, drops: 1, speed: 1, saturation: 1.1, seed: 3 },
      play: (t) => ({ amount: 1, rush: Math.sin(Math.PI * t) * 9 }) },
    /* iridescent: color splits and shifts with the angle of view */
    dichroic: { d: { refraction: 1, split: 0.55, frost: 0.3, saturation: 1.5, hue: 0 },
      play: (t) => ({ amount: 1 + Math.sin(Math.PI * t) * .6, spin: 360 * (1 - Math.pow(1 - t, 3)) }) },
    /* old window glass: slow waves */
    cathedral: { d: { wave: 26, depth: 1, frost: 0.5, saturation: 1.1, seed: 4 },
      play: (t) => ({ amount: 1 + 1.6 * Math.sin(Math.PI * t) * (1 - t) }) },
    /* seeded bubbles trapped in the glass */
    bubble: { d: { density: 1, size: 1, frost: 0.35, saturation: 1.1, seed: 7 },
      play: (t) => ({ amount: t < .3 ? 1 - t / .3 : spring((t - .3) / .7) }) },
    /* fine ridges: the picture splits and flips as the angle changes */
    lenticular: { d: { pitch: 7, shift: 16, frost: 0.3, saturation: 1.1 },
      play: (t) => ({ amount: 1, view: Math.cos(Math.PI * 2 * t) }) },
  };
  function spring(t) { t = clamp(t, 0, 1); return 1 - Math.exp(-6 * t) * Math.cos(t * 11) * (1 - t); }

  const COMMON = { press: null, edge: false, frosted: false, text: null, rim: true, follow: true, seed: 1, scale: null, bezel: null, rimRefraction: 0.55 };
  function apply(node, opts) {
    boot();
    if (typeof node === "string") node = document.querySelector(node);
    if (!node) return null;
    if (node.__gl) { if (opts) node.__gl.set(opts); return node.__gl; }
    opts = opts || {};
    const type = TYPES[opts.type] ? opts.type : "liquid", T = TYPES[type];
    const o = Object.assign({}, COMMON, T.d, opts); o.type = type;
    // frosted mode: the same type, matte. For glass that sits over text or other fine detail (a header over a scrolling page).
    if (o.frosted) o.frost = Math.max(o.frost || 0, 7);
    const id = "gl-f" + (++uid), R = rng(o.seed || 1);
    if (getComputedStyle(node).position === "static") node.style.position = "relative";
    node.classList.add("gl", "gl-" + type); if (o.edge) node.classList.add("gl-edge");
    const ov = document.createElement("i"); ov.className = "gl-o"; ov.setAttribute("aria-hidden", "true");
    const pat = document.createElement("i"), run2 = document.createElement("i"), rim = document.createElement("i"); rim.className = "gl-rim";
    ov.append(pat, run2); if (o.rim) ov.append(rim); node.prepend(ov);
    const st = { node, o, type, amount: 1, f: null, parts: {}, w: 0, h: 0, k: 1 };
    let extra = { view: 0, spin: 0, rush: 0 }, runY = 0, pressV = 0, pressX = 0, pressT = 0;

    function build() {
      const w = node.offsetWidth, h = node.offsetHeight; if (!w || !h) return; st.w = w; st.h = h;
      const m = Math.min(w, h), k = st.k = (type !== "cathedral" && o.scale) || clamp(m / 170, 0.3, 1);          // small pieces get a finer pattern
      const cs = getComputedStyle(node), rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2);
      pat.style.cssText = ""; run2.style.cssText = ""; pat.style.backgroundSize = "100% 100%";
      // every type shares one lens: the rim, its light and the antialiased shape come from the Liquid Glass optics
      const LG = window.LiquidGlass, lens = type === "liquid" || type === "dichroic";
      const K = LG && LG.optics ? LG.optics(node, w, h, { shape: o.text != null ? { text: o.text, family: o.family, weight: o.weight || cs.fontWeight } : null, bezel: o.bezel == null ? "auto" : o.bezel,
        refraction: o.text != null ? null : lens ? o.refraction : (o.rimRefraction == null ? 0.55 : o.rimRefraction), rim: o.rim === false ? 0 : 0.8, highlight: 0.5, depth: 0.3 }) : null;
      if (K) { rim.style.boxShadow = "none"; rim.style.backgroundImage = "url(" + K.shade + ")"; }
      if (o.text != null) { if (K) { const u = "url(" + K.mask + ")"; node.style.maskImage = node.style.webkitMaskImage = u; node.style.maskSize = node.style.webkitMaskSize = "100% 100%"; } else textMask(w, h, cs); } else { node.style.maskImage = node.style.webkitMaskImage = ""; }
      if (!REFRACT || o.edge) { if (!o.edge) { node.classList.add("gl-fb"); node.style.setProperty("--gl-fb", Math.max(4, (o.frost || 1) * 2.2) + "px"); } surface(w, h, k, rad, null); return; }
      const f = sv("filter", { id, x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
      const P = st.parts = { disp: [], blur: null };
      const img = (url, res, hh, y) => sv("feImage", { href: url, x: 0, y: y || 0, width: w, height: hh || h, preserveAspectRatio: "none", result: res }, f);
      const blur = (inn, sd, res) => sv("feGaussianBlur", { in: inn, stdDeviation: [].concat(sd).map((v) => Math.max(v, 0.6).toFixed(2)).join(" "), result: res }, f);   // never below 0.6: hides the pixel-by-pixel sampling of the displacement
      const disp = (inn, map, scale, res, ch) => { const n = sv("feDisplacementMap", { in: inn, in2: map, scale, xChannelSelector: "R", yChannelSelector: ch || "G", result: res }, f); n.__s = scale; P.disp.push(n); return n; };
      let out = "out";
      if (type === "liquid") { blur("SourceGraphic", o.frost, "out"); }
      else if (type === "dichroic") {
        const map = fieldMap(w, h, (x, y) => [Math.sin((x + y) / (38 * k + 20)) * 5 * k, Math.cos((x - y) / (46 * k + 20)) * 5 * k]);
        img(map.url, "map"); blur("SourceGraphic", o.frost, "src"); disp("src", "map", map.max * 2, "out");
      } else if (type === "fluted") {
        // zoom: how wide a slice each rib shows, in rib widths. 1.55 by default: diagonals step but do not grow long spikes. strength: "strong" is 2.2.
        const zoom = o.strength === "strong" ? 2.2 : o.strength === "soft" ? 1.3 : o.zoom;
        const p = Math.max(4, o.pitch * k), n = Math.max(1, Math.round(w / p)), W = Math.min(8192, Math.round(w * dens(w, 1))), fx = new Float32Array(W * 2), fy = new Float32Array(W * 2);
        for (let i = 0; i < W; i++) { const s = (((i + .5) / W * n) % 1) - .5; fx[i] = fx[i + W] = s * 2 * seam(Math.abs(s) * 2, 0.3); }   // wide, soft seams: the tips of the steps are rounded
        const map = encode(W, 2, fx, fy, 1); img(map.url, "map"); blur("SourceGraphic", [Math.max(o.frost, 0.7 + (zoom - 1) * 0.9), o.frost], "src"); disp("src", "map", (w / n) * (zoom - 1), "fl", "B");
        sv("feGaussianBlur", { in: "fl", stdDeviation: "0.9 0.3", result: "out" }, f);
      } else if (type === "lenticular") {
        const p = Math.max(3, o.pitch * (0.6 + 0.4 * k)), n = Math.max(2, Math.round(w / p)), W = Math.min(8192, Math.round(w * dens(w, 1))), fx = new Float32Array(W * 2), fy = new Float32Array(W * 2);
        for (let i = 0; i < W; i++) { const u = ((i + .5) / W * n) % 2; fx[i] = fx[i + W] = Math.sin(Math.PI * u); }      // a smooth ridge, not a square one: no comb teeth
        const map = encode(W, 2, fx, fy, 1); img(map.url, "map"); blur("SourceGraphic", [Math.max(o.frost, 0.6 + o.shift * 0.05), o.frost], "src"); P.view = disp("src", "map", 0, "out", "B"); P.disp = [];
      } else if (type === "cathedral") {
        const bf = 1 / Math.max(8, o.wave * (0.5 + 0.5 * k));
        P.turb = sv("feTurbulence", { type: "fractalNoise", baseFrequency: (bf * 0.7).toFixed(4) + " " + bf.toFixed(4), numOctaves: 1, seed: o.seed, result: "map" }, f);
        blur("SourceGraphic", Math.max(o.frost, 1), "src"); disp("src", "map", 30 * o.depth * (0.5 + 0.5 * k), "out");
      } else if (type === "blocks") {
        const c = Math.max(14, o.cell * k), nx = Math.max(1, Math.round(w / c)), ny = Math.max(1, Math.round(h / c)), cw = w / nx, ch = h / ny;
        const map = fieldMap(w, h, (x, y) => { const u = ((x / cw) % 1) - .5, v = ((y / ch) % 1) - .5, q = seam(Math.abs(u) * 2) * seam(Math.abs(v) * 2);
          return [u * cw * (o.zoom - 1) * q, v * ch * (o.zoom - 1) * q]; });
        img(map.url, "map"); blur("SourceGraphic", Math.max(o.frost, 0.6 + (o.zoom - 1) * 0.8), "src"); disp("src", "map", map.max * 2, "out");
      } else if (type === "bubble") {
        const list = [], n = Math.round(clamp(w * h / 9000, 3, 90) * o.density);
        for (let i = 0; i < n; i++) { const r = (5 + Math.pow(R(), 2.2) * 34) * o.size * (0.45 + 0.55 * k); list.push([R() * w, R() * h, r]); }
        const L = lensField(w, h, list, "bubble"); img(L.url, "map"); blur("SourceGraphic", o.frost, "src"); disp("src", "map", L.max * 2, "out"); st.hi = L.hi;
      } else if (type === "rain") {
        const mk = (n, rmin, rmax, hh, tall) => { const l = []; for (let i = 0; i < n; i++) { const r = (rmin + Math.pow(R(), 2) * (rmax - rmin)) * (0.5 + 0.5 * k), x = R() * w, y = R() * hh; l.push([x, y, r, tall]); if (tall > 1) for (let t = 1; t < 5; t++) l.push([x + (R() - .5) * r * .5, (y - r * 1.6 * t + hh * 4) % hh, r * (0.5 - t * 0.08), 1]); } return l; };
        const A = lensField(w, h, mk(Math.round(clamp(w * h / 4200, 4, 160) * o.drops), 3, 13, h, 1), "drop");
        const one = mk(Math.round(clamp(w / 60, 2, 18) * o.drops), 9, 20, h, 1.35), two = one.concat(one.map((q) => [q[0], q[1] + h, q[2], q[3]]));
        const B = lensField(w, h * 2, two, "drop");
        img(A.url, "mapA"); P.mapB = img(B.url, "mapB", h * 2, -h); img(A.mask, "mA"); P.maskB = img(B.mask, "mB", h * 2, -h);
        P.blur = blur("SourceGraphic", o.frost, "mist"); P.bsd = o.frost;
        blur("SourceGraphic", 0.6, "sharp"); disp("sharp", "mapA", A.max * 2, "dA"); disp("sharp", "mapB", B.max * 2, "dB");
        sv("feComposite", { in: "dA", in2: "mA", operator: "in", result: "cA" }, f); sv("feComposite", { in: "dB", in2: "mB", operator: "in", result: "cB" }, f);
        const mg = sv("feMerge", { result: "out" }, f); ["mist", "cA", "cB"].forEach((n) => sv("feMergeNode", { in: n }, mg)); st.hi = A.hi; st.hiB = B.hi;
      } else if (type === "frosted") {
        const p = Math.max(8, o.pitch * (0.45 + 0.55 * k)), mc = document.createElement("canvas"), md = dens(w, h); mc.width = Math.round(w * md); mc.height = Math.round(h * md); const x = mc.getContext("2d"); x.scale(md, md);
        x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.globalCompositeOperation = "destination-out"; x.fillStyle = x.strokeStyle = "#000";
        if (typeof o.pattern === "function") o.pattern(x, w, h, p);
        else if (o.pattern === "lines") { x.lineWidth = p * o.cut * .5; for (let i = -h; i < w + h; i += p) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke(); } }
        else if (o.pattern === "grid") { x.lineWidth = Math.max(1.5, p * o.cut * .28); for (let i = p / 2; i < w; i += p) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let j = p / 2; j < h; j += p) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); } }
        else if (typeof o.pattern === "string" && o.pattern.slice(0, 5) === "text:") { const tx = o.pattern.slice(5); x.font = "800 " + Math.round(h * .62) + "px " + cs.fontFamily; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(tx, w / 2, h / 2, w * .9); }
        else { const nx = Math.max(1, Math.round(w / p)), ny = Math.max(1, Math.round(h / p)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { x.beginPath(); x.arc((i + .5) * w / nx, (j + .5) * h / ny, Math.min(w / nx, h / ny) * o.cut * .5, 0, 7); x.fill(); } }
        st.maskUrl = mc.toDataURL(); img(st.maskUrl, "mask"); P.blur = blur("SourceGraphic", o.frost, "bl"); P.bsd = o.frost;
        sv("feComposite", { in: "bl", in2: "mask", operator: "in", result: "fr" }, f); sv("feComposite", { in: "SourceGraphic", in2: "mask", operator: "out", result: "cl" }, f);
        const mg = sv("feMerge", { result: "out" }, f); sv("feMergeNode", { in: "fr" }, mg); sv("feMergeNode", { in: "cl" }, mg);
      }
      if (K) { img(K.url, "rimmap"); const ab = type === "dichroic" ? o.split : type === "liquid" ? o.dispersion : 0, sc = K.max * 2;
        if (ab > 0) { [["1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0", 1 + ab], ["0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0", 1], ["0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0", 1 - ab]].forEach((c, i) => {
            disp("out", "rimmap", sc * c[1], "d" + i); sv("feColorMatrix", { in: "d" + i, type: "matrix", values: c[0], result: "c" + i }, f); });
          sv("feBlend", { in: "c0", in2: "c1", mode: "screen", result: "rg" }, f); sv("feBlend", { in: "rg", in2: "c2", mode: "screen", result: "rimd" }, f); }
        else disp("out", "rimmap", sc, "rimd");
        out = "rimd"; }
      if (type !== "liquid") { sv("feGaussianBlur", { in: out, stdDeviation: 0.45, result: "aa" }, f); out = "aa"; }
      if (type === "dichroic") { P.hue = sv("feColorMatrix", { in: out, type: "hueRotate", values: o.hue, result: "hue" }, f); out = "hue"; }
      sv("feColorMatrix", { in: out, type: "saturate", values: o.saturation }, f);
      if (st.f) st.f.replaceWith(f); else svgRoot().appendChild(f); st.f = f;
      node.style.backdropFilter = node.style.webkitBackdropFilter = "url(#" + id + ")";
      surface(w, h, k, rad, P); setAmount(st.amount, true);
    }
    /* what you see on the surface itself: ribs, joints, mist, highlights */
    function surface(w, h, k, rad) {
      const p = Math.max(4, (o.pitch || 22) * k), n = Math.max(1, Math.round(w / p));
      if (type === "fluted") { pat.style.backgroundImage = "linear-gradient(90deg,rgb(0 0 0/.20),rgb(255 255 255/.16) 12%,rgb(255 255 255/0) 34%,rgb(0 0 0/0) 70%,rgb(0 0 0/.22))"; pat.style.backgroundSize = (w / n) + "px 100%"; pat.style.backgroundRepeat = "repeat"; }
      else if (type === "lenticular") { const pp = Math.max(3, o.pitch * (0.6 + 0.4 * k)), nn = Math.max(2, Math.round(w / pp)); pat.style.backgroundImage = "linear-gradient(90deg,rgb(255 255 255/.14),rgb(255 255 255/0) 45%,rgb(0 0 0/.16))"; pat.style.backgroundSize = (w / nn) + "px 100%"; pat.style.backgroundRepeat = "repeat"; }
      else if (type === "blocks") { const c = Math.max(14, o.cell * k), nx = Math.max(1, Math.round(w / c)), ny = Math.max(1, Math.round(h / c));
        pat.style.backgroundImage = "linear-gradient(90deg,rgb(20 28 34/.55) 0 1.5px,rgb(255 255 255/.35) 1.5px 3px,transparent 3px),linear-gradient(rgb(20 28 34/.55) 0 1.5px,rgb(255 255 255/.35) 1.5px 3px,transparent 3px),radial-gradient(closest-side,rgb(255 255 255/0) 60%,rgb(255 255 255/.10))";
        pat.style.backgroundSize = (w / nx) + "px " + (h / ny) + "px"; pat.style.backgroundRepeat = "repeat"; }
      else if (type === "frosted") { pat.style.backgroundColor = "rgb(255 255 255/.13)"; if (st.maskUrl) { pat.style.maskImage = pat.style.webkitMaskImage = "url(" + st.maskUrl + ")"; pat.style.maskSize = pat.style.webkitMaskSize = "100% 100%"; } }
      else if (type === "dichroic") { pat.style.mixBlendMode = "soft-light"; pat.style.opacity = ".85"; }
      else if (type === "cathedral") { pat.style.backgroundImage = "linear-gradient(115deg,rgb(255 255 255/.10),rgb(255 255 255/0) 40%,rgb(255 255 255/.06) 70%,rgb(0 0 0/.05))"; }
      else if ((type === "bubble" || type === "rain") && st.hi) { pat.style.backgroundImage = "url(" + st.hi + ")"; if (type === "rain") { pat.style.backgroundColor = "rgb(255 255 255/.05)"; if (st.hiB) { run2.style.backgroundImage = "url(" + st.hiB + ")"; run2.style.inset = "auto 0 auto 0"; run2.style.top = "0"; run2.style.height = (h * 2) + "px"; run2.style.borderRadius = "0"; } } }
      else if (type === "liquid") pat.style.backgroundImage = "linear-gradient(160deg,rgb(255 255 255/.10),rgb(255 255 255/0) 45%)";
    }
    function textMask(w, h, cs) {
      const c = document.createElement("canvas"), d = dens(w, h); c.width = Math.round(w * d); c.height = Math.round(h * d); const x = c.getContext("2d");
      const fam = o.family || cs.fontFamily, wt = o.weight || 800; x.font = wt + " 100px " + fam; const mt = x.measureText(o.text), asc = mt.actualBoundingBoxAscent, dsc = mt.actualBoundingBoxDescent;
      const kk = Math.min(c.width / mt.width, c.height / (asc + dsc)) * 0.98; x.font = wt + " " + (100 * kk) + "px " + fam; x.textAlign = "center"; x.fillStyle = "#fff"; x.fillText(o.text, c.width / 2, (c.height + (asc - dsc) * kk) / 2);
      const u = "url(" + c.toDataURL() + ")"; node.style.maskImage = node.style.webkitMaskImage = u; node.style.maskSize = node.style.webkitMaskSize = "100% 100%"; node.style.maskRepeat = node.style.webkitMaskRepeat = "no-repeat";
    }
    function setAmount(a, force) {
      if (!force && Math.abs(a - st.amount) < 0.003) return; st.amount = a; const P = st.parts; if (!st.f || !P) return;
      if (P.disp) P.disp.forEach((n) => n.setAttribute("scale", (n.__s * a).toFixed(2)));
      if (P.blur && type === "frosted") P.blur.setAttribute("stdDeviation", Math.max(0.01, P.bsd * clamp(a, 0, 2)).toFixed(2));
    }
    /* live: pointer angle, running drops, press wobble, transitions */
    let playT = -1, playDur = 0.7, base = o.frosted ? 0.4 : 1;
    const tick = run((dt, now) => {
      if (!node.isConnected) return false;
      let a = base, view = null;
      if (playT >= 0) { playT += dt / playDur; const r = T.play(Math.min(playT, 1)); a = base * r.amount; extra.spin = r.spin || 0; extra.rush = r.rush || 0; if (r.view != null) view = r.view; if (playT >= 1) { playT = -1; extra.spin = 0; extra.rush = 0; } }
      // press: the glass gives, then rings
      pressV += (-(pressX - pressT) * 380 - pressV * 17) * dt; pressX += pressV * dt; a *= 1 + pressX;
      setAmount(a);
      const P = st.parts, r = node.getBoundingClientRect(), lx = o.follow && ptr.on ? clamp((ptr.x * innerWidth - (r.left + r.width / 2)) / Math.max(r.width, 260), -1, 1) : 0.35 * Math.sin(now * 0.5), ly = o.follow && ptr.on ? clamp((ptr.y * innerHeight - (r.top + r.height / 2)) / Math.max(r.height, 260), -1, 1) : 0;
      if (type === "lenticular" && P.view) P.view.setAttribute("scale", ((view != null ? view : lx) * o.shift * (0.5 + 0.5 * st.k) * (1 + pressX)).toFixed(2));
      if (type === "dichroic") { const hue = (o.hue + lx * 150 + ly * 60 + extra.spin) % 360; if (P.hue) P.hue.setAttribute("values", hue.toFixed(1));
        pat.style.backgroundImage = "linear-gradient(" + (115 + lx * 70).toFixed(0) + "deg,hsl(" + (190 + hue).toFixed(0) + " 95% 62%/.55),hsl(" + (300 + hue).toFixed(0) + " 95% 66%/.35) 38%,hsl(" + (40 + hue).toFixed(0) + " 95% 62%/.5) 68%,hsl(" + (150 + hue).toFixed(0) + " 90% 60%/.45))"; }
      if (type === "rain" && !reduce()) { runY = (runY + dt * (26 * o.speed + extra.rush * 60)) % st.h; const y = (runY - st.h).toFixed(1); if (P.mapB) { P.mapB.setAttribute("y", y); P.maskB.setAttribute("y", y); } run2.style.transform = "translateY(" + y + "px)"; }
    });
    build();
    const ro = window.ResizeObserver ? new ResizeObserver(() => { if (node.offsetWidth !== st.w || node.offsetHeight !== st.h) build(); }) : null; if (ro) ro.observe(node);
    if (o.text != null && document.fonts) document.fonts.ready.then(build);
    const pressable = o.press != null ? o.press : node.matches("button,a,[role=button],[role=switch],[role=tab],[data-glass-press]");
    if (pressable) { node.classList.add("gl-press");
      node.addEventListener("pointerdown", () => { pressT = 0.55; }); const up = () => { pressT = 0; };
      node.addEventListener("pointerup", up); node.addEventListener("pointerleave", up); node.addEventListener("pointercancel", up);
      node.addEventListener("pointerenter", () => { pressV += 1.6; }); }
    const api = { node, type,
      set(n) { const live = Object.keys(n).every((k2) => k2 === "amount" || k2 === "hue" || k2 === "speed" || k2 === "shift"); Object.assign(o, n); if ("amount" in n) base = n.amount; if (!live) build(); return api; },
      // the type's signature transition. Call it when the state this glass belongs to changes; put your change at `at` (0..1).
      play(dur, at, fn) { playDur = dur || 0.7; playT = 0; if (fn) setTimeout(fn, playDur * 1000 * (at == null ? 0.42 : at)); return api; },
      destroy() { jobs.delete(tick); if (ro) ro.disconnect(); if (st.f) st.f.remove(); ov.remove(); node.style.backdropFilter = node.style.webkitBackdropFilter = ""; node.classList.remove("gl", "gl-" + type, "gl-fb", "gl-edge"); delete node.__gl; } };
    node.__gl = api; return api;
  }

  function auto(scope) { (scope || document).querySelectorAll("[data-glass-type]:not([data-glass-ui])").forEach((n) => { if (n.__gl) return; let extra = {}; if (n.dataset.glassOpts) { try { extra = JSON.parse(n.dataset.glassOpts); } catch (e) {} } apply(n, Object.assign({ type: n.dataset.glassType }, extra)); }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => auto()); else setTimeout(() => auto(), 0);
  window.Glass = { apply, auto, types: Object.keys(TYPES), defaults: TYPES, common: COMMON, get refraction() { return REFRACT; }, setRefraction(v) { REFRACT = !!v; } };
})();
