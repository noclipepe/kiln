/*
 * LiquidGlass — real refracting glass for HTML elements (no dependencies).
 *
 * What it does
 *  - Refraction: every glass element gets its own displacement map, computed from
 *    a convex glass profile with Snell's law, and used as an SVG backdrop-filter.
 *    The rim bends and flips whatever is behind it, like a real slab of glass.
 *  - Chromatic split at the rim (R, G, B are refracted by different amounts).
 *  - Lens mode: the whole surface magnifies.
 *  - Light: a thin rim highlight and a soft inner glow that turn toward the pointer.
 *  - Motion: spring physics for press (jelly wobble), drag (squash along velocity),
 *    toggle, slider and tab bar "droplet" that turns into a lens while it moves.
 *  - Fallback: browsers that cannot refract (Safari, Firefox) get frosted glass
 *    with the same light and the same motion.
 *
 * Quick start
 *   <script src="liquid-glass.js"></script>
 *   <div data-glass>panel</div>                 regular glass (frosted inside, for text)
 *   <button data-glass="clear">▶</button>       clear glass (buttons, chips)
 *   <div data-glass="lens" data-glass-drag></div>   draggable magnifying lens
 *   <div data-glass-toggle="on"></div>          switch
 *   <div data-glass-slider="0.4"></div>         slider / progress
 *   <nav data-glass-tabs><button>Home</button><button>Search</button></nav>
 *
 * Elements are picked up automatically on DOMContentLoaded. For elements added
 * later call LiquidGlass.auto(). Full API: API.md; rules: SKILL.md.
 */
(function () {
  "use strict";
  if (window.LiquidGlass) return;

  const NS = "http://www.w3.org/2000/svg";
  const UA = navigator.userAgent;
  // SVG filters inside backdrop-filter render only in Chromium (Chrome, Edge, Arc, Brave, Opera).
  let REFRACT = /Chrome\/\d+/.test(UA) && !/Firefox|FxiOS|CriOS|EdgiOS/.test(UA);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------------------------------------------------------------- CSS */
  const CSS = `
.lg-raw{isolation:isolate;-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat}
.lg-raw-s{position:absolute;inset:0;z-index:-1;pointer-events:none;background-size:100% 100%;background-repeat:no-repeat}
:where(.lg){position:relative}
.lg{isolation:isolate;--lg-a:143deg;--lg-lx:-.6;--lg-ly:-.8;--lg-x:50%;--lg-y:0%;--lg-glow:0;--lg-rim:1;
  background:var(--lg-tint,rgba(255,255,255,.08));color:var(--lg-ink,#fff);text-shadow:var(--lg-ink-shadow,0 1px 8px rgba(0,0,0,.28));
  transition:background-color .4s,color .4s;
  box-shadow:0 0 0 .5px rgba(0,0,0,.10),var(--lg-shadow,0 1px 2px rgba(0,0,0,.12),0 8px 16px -6px rgba(0,0,0,.22),0 26px 52px -20px rgba(0,0,0,.38));
  -webkit-tap-highlight-color:transparent}
.lg.lg-dark{--lg-tint:rgba(18,20,28,.4)}
/* adaptive ink: when what is behind the glass is light, the glass turns milky and its content dark */
.lg-on-light{--lg-ink:var(--lg-ink-dark,#15171c);--lg-ink-shadow:0 1px 0 rgba(255,255,255,.3)}
.lg.lg-on-light{--lg-tint:rgba(255,255,255,.22)}
.lg svg{filter:drop-shadow(var(--lg-ink-shadow,0 1px 6px rgba(0,0,0,.28)))}
.lg-on-light svg{filter:none}
/* lens: thick glass. Dark inner edge away from the light, bright crescent toward it, deeper shadow */
.lg.lg-lens{--lg-tint:radial-gradient(closest-side,transparent 70%,rgba(0,0,0,.07) 90%,rgba(255,255,255,.20) 100%);--lg-rim-w:2px;text-shadow:none;
  --lg-shadow:0 2px 5px rgba(0,0,0,.20),0 14px 26px -8px rgba(0,0,0,.34),0 34px 60px -22px rgba(0,0,0,.50)}
.lg.lg-lens::after{box-shadow:
    inset calc(var(--lg-lx)*-3px) calc(var(--lg-ly)*-3px) 3px -1.5px rgba(255,255,255,.9),
    inset calc(var(--lg-lx)*3px) calc(var(--lg-ly)*3px) 3px -1.5px rgba(255,255,255,.5),
    inset calc(var(--lg-lx)*-14px) calc(var(--lg-ly)*-14px) 22px -14px rgba(255,255,255,.55),
    inset calc(var(--lg-lx)*18px) calc(var(--lg-ly)*18px) 26px -16px rgba(0,0,0,.42),
    inset 0 0 0 1px rgba(0,0,0,.06)}
/* small glass (buttons, chips): thinner, quieter inner light so the middle stays clean */
.lg.lg-small::after{box-shadow:
    inset calc(var(--lg-lx)*-1.6px) calc(var(--lg-ly)*-1.6px) 1.5px -1px rgba(255,255,255,calc(.7*var(--lg-rim))),
    inset calc(var(--lg-lx)*1.4px) calc(var(--lg-ly)*1.4px) 1.5px -1px rgba(255,255,255,calc(.35*var(--lg-rim))),
    inset calc(var(--lg-lx)*5px) calc(var(--lg-ly)*5px) 9px -6px rgba(0,0,0,.16)}
.lg.lg-fb{-webkit-backdrop-filter:blur(var(--lg-fb-blur,14px)) saturate(1.7) brightness(1.06);backdrop-filter:blur(var(--lg-fb-blur,14px)) saturate(1.7) brightness(1.06)}
/* rim: a thin bright line, strongest on the side that faces the light and on the opposite side */
.lg::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:var(--lg-rim-w,1.5px);pointer-events:none;z-index:3;
  background:linear-gradient(var(--lg-a),
    rgba(255,255,255,calc(1*var(--lg-rim))) 0%,rgba(255,255,255,calc(.62*var(--lg-rim))) 14%,
    rgba(255,255,255,calc(.20*var(--lg-rim))) 40%,rgba(255,255,255,calc(.14*var(--lg-rim))) 60%,
    rgba(255,255,255,calc(.45*var(--lg-rim))) 86%,rgba(255,255,255,calc(.85*var(--lg-rim))) 100%);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
  mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
/* inner light: soft glow inside the edge + a spot that follows the pointer */
.lg::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:2;
  background:radial-gradient(var(--lg-glow-size,180px) circle at var(--lg-x) var(--lg-y),rgba(255,255,255,calc(.20*var(--lg-glow))),rgba(255,255,255,calc(.06*var(--lg-glow))) 45%,transparent 72%);
  box-shadow:
    inset calc(var(--lg-lx)*-2.2px) calc(var(--lg-ly)*-2.2px) 2.5px -1.2px rgba(255,255,255,calc(.75*var(--lg-rim))),
    inset calc(var(--lg-lx)*2px) calc(var(--lg-ly)*2px) 2.5px -1.2px rgba(255,255,255,calc(.40*var(--lg-rim))),
    inset calc(var(--lg-lx)*-7px) calc(var(--lg-ly)*-7px) 14px -8px rgba(255,255,255,calc(.42*var(--lg-rim))),
    inset calc(var(--lg-lx)*9px) calc(var(--lg-ly)*9px) 16px -9px rgba(0,0,0,.20),
    inset 0 0 18px rgba(255,255,255,.07)}
.lg-press{cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.lg-drag{cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.lg-drag.is-dragging{cursor:grabbing}

/* toggle */
.lg-toggle{--w:64px;--h:30px;position:relative;display:inline-block;flex:none;width:var(--w);height:var(--h);cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.lg-toggle-track{position:absolute;inset:0;border-radius:99px;background:var(--lg-toggle-off,rgba(120,124,140,.36));
  box-shadow:inset 0 1px 3px rgba(0,0,0,.28),inset 0 0 0 .5px rgba(255,255,255,.12),0 .5px 0 rgba(255,255,255,.18);overflow:hidden}
.lg-toggle-track::after{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--lg-toggle-on,#30d158);opacity:var(--on,0);box-shadow:inset 0 1px 3px rgba(0,0,0,.22)}
/* slider */
.lg-slider[data-size=l]{--h:10px;height:44px}
.lg-toggle[data-size=l]{--w:78px;--h:38px}
.lg-slider{--h:6px;position:relative;display:block;height:28px;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.lg-slider-track{position:absolute;left:0;right:0;top:50%;height:var(--h);margin-top:calc(var(--h)/-2);border-radius:99px;background:color-mix(in srgb,currentColor 24%,transparent);box-shadow:inset 0 .5px 1.5px rgba(0,0,0,.25);overflow:hidden}
.lg-slider-fill{position:absolute;left:0;top:0;bottom:0;width:calc(var(--v,0)*100%);background:var(--lg-accent,currentColor);border-radius:inherit}
/* thumb shared by toggle and slider: white at rest, clear glass while pressed */
.lg-thumb{position:absolute;top:50%;left:0;border-radius:99px;pointer-events:none;will-change:transform;
  --lg-shadow:0 1px 2px rgba(0,0,0,.18),0 4px 10px -2px rgba(0,0,0,.28);--lg-tint:transparent}
.lg-thumb{text-shadow:none}
.lg-thumb-fill{position:absolute;inset:0;border-radius:inherit;background:#fff;box-shadow:inset 0 -1px 1px rgba(0,0,0,.06)}
/* tabs */
.lg-tabs{color:var(--lg-ink,#fff);text-shadow:var(--lg-ink-shadow,0 1px 8px rgba(0,0,0,.28));transition:color .4s;display:flex;align-items:stretch;touch-action:none;user-select:none;-webkit-user-select:none}
.lg-tabs>:where(:not(.lg-drop):not(.lg-pill):not(.lg-bar)){position:relative;z-index:1;flex:1 1 0;cursor:pointer;background:none;border:0;color:inherit;font:inherit;-webkit-tap-highlight-color:transparent;
  opacity:.62;transition:opacity .25s,color .25s}
.lg-tabs>.is-active{opacity:1;color:var(--lg-accent,inherit)}
.lg-bar{position:absolute!important;inset:0;border-radius:inherit;z-index:0;pointer-events:none}
.lg-pill{position:absolute;left:0;top:0;border-radius:99px;background:color-mix(in srgb,currentColor 16%,transparent);box-shadow:inset 0 0 0 .5px color-mix(in srgb,currentColor 14%,transparent);pointer-events:none;z-index:0;will-change:transform}
.lg-drop{position:absolute;left:0;top:0;border-radius:99px;pointer-events:none;z-index:2;will-change:transform;--lg-tint:rgba(255,255,255,.03);
  --lg-shadow:0 2px 4px rgba(0,0,0,.12),0 10px 22px -6px rgba(0,0,0,.30)}
@media (prefers-reduced-motion:reduce){.lg-tabs>*{transition:none}}
`;

  let styled = false, svgRoot = null, uid = 0;
  function boot() {
    if (styled) return;
    styled = true;
    const s = document.createElement("style");
    s.setAttribute("data-liquid-glass", "");
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  function svg() {
    if (svgRoot) return svgRoot;
    svgRoot = document.createElementNS(NS, "svg");
    svgRoot.setAttribute("aria-hidden", "true");
    svgRoot.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
    document.body.appendChild(svgRoot);
    return svgRoot;
  }
  function sv(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  /* ------------------------------------------------- springs + ticker */
  const jobs = new Set();
  let raf = 0, lastT = 0;
  function loop(now) {
    const dt = clamp((now - lastT) / 1000, 0, 1 / 24); lastT = now;
    jobs.forEach((f) => { if (f(dt) === false) jobs.delete(f); });
    raf = jobs.size ? requestAnimationFrame(loop) : 0;
  }
  function run(f) { jobs.add(f); if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(loop); } }

  // Damped spring. k = stiffness, c = damping. Lower c = more wobble.
  function Spring(x, k, c) { this.x = x; this.t = x; this.v = 0; this.k = k || 320; this.c = c || 22; }
  Spring.prototype.step = function (dt) {
    let n = Math.max(1, Math.ceil(dt / (1 / 240))); const h = dt / n;
    while (n--) { this.v += (-this.k * (this.x - this.t) - this.c * this.v) * h; this.x += this.v * h; }
    return this;
  };
  Spring.prototype.done = function (eps) { eps = eps || 0.001; return Math.abs(this.v) < eps * 10 && Math.abs(this.x - this.t) < eps; };
  Spring.prototype.snap = function (x) { this.x = this.t = x; this.v = 0; };

  /* --------------------------------------------- the glass profile */
  // Convex "squircle" bezel: height y(t) = (1-(1-t)^4)^(1/4), t = 0 at the outer edge, 1 where the flat top starts.
  // A ray that falls straight down is bent by Snell's law at the surface; the table stores how far it lands
  // from where it would have landed without glass, normalised to 0..1.
  const LUT_N = 256, IOR = 1.5;
  const LUT = (function () {
    const a = new Float32Array(LUT_N + 1); let max = 0;
    for (let i = 0; i <= LUT_N; i++) {
      const t = clamp(i / LUT_N, 0.002, 1), u = 1 - t, y = Math.pow(1 - u * u * u * u, 0.25);
      const slope = (u * u * u) / Math.pow(1 - u * u * u * u, 0.75);
      const ti = Math.atan(slope), tr = Math.asin(Math.sin(ti) / IOR);
      a[i] = (0.22 + y) * Math.tan(ti - tr); // 0.22 = gap between the glass and the content behind it
      if (a[i] > max) max = a[i];
    }
    for (let i = 0; i <= LUT_N; i++) a[i] /= max;
    return a;
  })();
  function bend(t) { const f = clamp(t, 0, 1) * LUT_N, i = Math.floor(f), g = f - i; return LUT[i] * (1 - g) + LUT[Math.min(i + 1, LUT_N)] * g; }

  // Displacement map for a rounded rectangle. R = x shift, G = y shift, 128 = none.
  // Returns the data URL and the largest shift in px (the filter "scale" is twice that).
  function buildMap(w, h, r, bezel, shiftPx, zoom) {
    const ms = Math.min(Math.max(1, window.devicePixelRatio || 1), Math.sqrt(6e6 / Math.max(1, w * h))), W = Math.max(2, Math.round(w * ms)), H = Math.max(2, Math.round(h * ms));   // screen density, never stretched
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const ctx = c.getContext("2d"), img = ctx.createImageData(W, H), d = img.data;
    const hw = w / 2, hh = h / 2, rr = Math.min(r, hw, hh);
    const mag = zoom > 1 ? 1 - 1 / zoom : 0;
    // A round lens behaves like a droplet: the middle is magnified, the image squeezes toward the rim and meets the
    // outside world exactly at the edge, so straight lines visibly curve. Other shapes use a plain zoom.
    const round = mag > 0 && Math.abs(w - h) < 2 && rr >= Math.min(hw, hh) - 0.5, R = Math.min(hw, hh);
    const maxShift = Math.max(1, shiftPx + (round ? mag * R * 0.54 : mag * Math.hypot(hw, hh)));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const px = (x + 0.5) * (w / W) - hw, py = (y + 0.5) * (h / H) - hh;
        const qx = Math.abs(px) - (hw - rr), qy = Math.abs(py) - (hh - rr);
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        const dist = -(Math.min(Math.max(qx, qy), 0) + Math.hypot(ox, oy) - rr); // > 0 inside
        let dx = 0, dy = 0;
        if (dist > -1) {
          if (dist < bezel) {
            let nx, ny;
            if (qx > 0 && qy > 0) { const l = Math.hypot(ox, oy) || 1; nx = ox / l; ny = oy / l; }
            else if (qx > qy) { nx = 1; ny = 0; } else { nx = 0; ny = 1; }
            if (px < 0) nx = -nx; if (py < 0) ny = -ny;
            const m = bend(Math.max(dist, 0) / bezel) * shiftPx;
            dx = -nx * m; dy = -ny * m; // look inward: the rim shows a squeezed, flipped copy of the inside
          }
          if (round) { const l = Math.hypot(px, py), q = Math.min(l / R, 1), q2 = q * q, k = mag * (1 - q2 * q2); dx -= px * k; dy -= py * k; }
          else if (mag) { dx -= px * mag; dy -= py * mag; }
        }
        const i = (y * W + x) * 4;
        d[i] = Math.round(128 + clamp(dx / maxShift, -1, 1) * 127);
        d[i + 1] = Math.round(128 + clamp(dy / maxShift, -1, 1) * 127);
        d[i + 2] = 128; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { url: c.toDataURL(), max: maxShift };
  }

  // k = 0: content on the glass is light (hold back highlights). k = 1: content is dark (lift everything to milk).
  function toneTable(o, k) {
    const tv = [];
    for (let i = 0; i <= 8; i++) {
      const x = i / 8;
      const a = x * o.brightness * (1 - o.dim * x * x) + o.lift * (1 - x);
      const b = 0.34 + 0.66 * Math.pow(x, 0.9);
      tv.push(clamp(a + (b - a) * k, 0, 1).toFixed(4));
    }
    return tv.join(" ");
  }
  function buildFilter(id, w, h, o, map) {
    const f = sv("filter", { id, x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
    sv("feImage", { href: map.url, x: 0, y: 0, width: w, height: h, preserveAspectRatio: "none", result: "map" }, f);
    // a little blur before bending hides the nearest-pixel sampling of feDisplacementMap; more blur = frost
    sv("feGaussianBlur", { in: "SourceGraphic", stdDeviation: Math.max(o.frost, 0.35), result: "src" }, f);
    const scale = map.max * 2 * (254 / 255) * (255 / 254), ab = o.aberration, disp = [];
    if (ab > 0) {
      [["1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0", 1 + ab], ["0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0", 1], ["0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0", 1 - ab]].forEach((ch, i) => {
        const dm = sv("feDisplacementMap", { in: "src", in2: "map", scale: scale * ch[1], xChannelSelector: "R", yChannelSelector: "G", result: "d" + i }, f);
        dm.__k = ch[1]; disp.push(dm);
        sv("feColorMatrix", { in: "d" + i, type: "matrix", values: ch[0], result: "c" + i }, f);
      });
      sv("feBlend", { in: "c0", in2: "c1", mode: "screen", result: "rg" }, f);
      sv("feBlend", { in: "rg", in2: "c2", mode: "screen", result: "out" }, f);
    } else {
      const dm = sv("feDisplacementMap", { in: "src", in2: "map", scale, xChannelSelector: "R", yChannelSelector: "G", result: "out" }, f);
      dm.__k = 1; disp.push(dm);
    }
    // a magnified image is sampled pixel by pixel: soften the steps
    if (o.zoom > 1.2) sv("feGaussianBlur", { in: "out", stdDeviation: 0.55, result: "out" }, f);
    sv("feColorMatrix", { in: "out", type: "saturate", values: o.saturation, result: "sat" }, f);
    // tone curve: lifts shadows a little (brightness) and holds back highlights (dim),
    // so white text stays readable when something white passes behind the glass
    const ct = sv("feComponentTransfer", { in: "sat" }, f);
    f.__fn = ["feFuncR", "feFuncG", "feFuncB"].map((n) => sv(n, { type: "table", tableValues: toneTable(o, 0) }, ct));
    f.__disp = disp; f.__scale = scale;
    return f;
  }

  /* ------------------------------------------------------- surfaces */
  const PRESETS = {
    //         frost = blur inside (px)   refraction = rim shift as a multiple of the bezel width
    regular: { frost: 2.6, bezel: "auto", refraction: 1.35, aberration: 0.10, saturation: 1.5, brightness: 1.04, dim: 0.34, lift: 0.02, zoom: 1, adapt: true },
    clear:   { frost: 0.6, bezel: "auto", refraction: 1.0, aberration: 0.05, saturation: 1.35, brightness: 1.04, dim: 0.2, lift: 0.02, zoom: 1, adapt: true },
    lens:    { frost: 0, bezel: "auto", refraction: 0.55, aberration: 0.025, saturation: 1.15, brightness: 1.03, dim: 0, lift: 0, zoom: 1.7, adapt: false },
  };
  const surfaces = new Set();

  function parseOpts(v) {
    if (!v) return {};
    v = String(v).trim();
    if (v[0] === "{") { try { return JSON.parse(v); } catch (e) { console.warn("LiquidGlass: bad JSON in data-glass", v); return {}; } }
    return { preset: v };
  }

  function apply(node, opts) {
    boot();
    if (typeof node === "string") node = document.querySelector(node);
    if (!node) return null;
    if (node.__lg) return node.__lg;
    opts = opts || {};
    const o = Object.assign({ press: null, dark: false }, PRESETS[opts.preset] || PRESETS.regular, opts);
    const st = { node, o, id: "lg-f" + (++uid), w: 0, h: 0, filter: null, amount: 1, lx: -0.6, ly: -0.8, glow: 0, gx: 0.5, gy: 0, tone: 0, onLight: false, inkNode: o.inkNode || node };
    const isLens = o.zoom > 1;
    if (isLens) node.classList.add("lg-lens");
    node.__lg = st;
    node.classList.add("lg");
    if (o.dark) node.classList.add("lg-dark");
    if (o.tint) node.style.setProperty("--lg-tint", o.tint);

    st.rebuild = function () {
      const w = node.offsetWidth, h = node.offsetHeight;
      if (!w || !h || (w === st.w && h === st.h && st.ready)) return;
      st.w = w; st.h = h; st.ready = true;
      if (!REFRACT || o.refraction === false) {
        node.classList.add("lg-fb");
        node.style.setProperty("--lg-fb-blur", (o.preset === "lens" ? 1.5 : Math.max(2, o.frost * 4.5)) + "px");
        return;
      }
      const cs = getComputedStyle(node);
      const r = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2);
      const m = Math.min(w, h);
      // lens: a wide bezel (thick glass). Everything else: a thin band, so small buttons keep a clean middle.
      let bezel = o.bezel === "auto" ? (isLens ? clamp(m * 0.2, 8, 60) : clamp(m * 0.17, 6, 30)) : +o.bezel;
      bezel = Math.min(bezel, Math.max(r, 6), m / 2);
      node.classList.toggle("lg-small", !isLens && m < 120);
      const map = buildMap(w, h, r, bezel, bezel * o.refraction, o.zoom);
      const f = buildFilter(st.id, w, h, o, map);
      if (st.filter) st.filter.replaceWith(f); else svg().appendChild(f);
      st.filter = f;
      st.setAmount(st.amount, true);
      if (st.tone > 0.001) st.setTone(st.tone);
    };
    st.setTone = function (k) { st.tone = k; if (st.filter) { const tv = toneTable(o, k); st.filter.__fn.forEach((n) => n.setAttribute("tableValues", tv)); } };
    // 0..1: how much the glass bends. Used to fade refraction in and out (thumbs, tab droplet).
    st.setAmount = function (a, force) {
      a = clamp(a, 0, 1.5);
      if (!force && Math.abs(a - st.amount) < 0.004) return;
      st.amount = a;
      if (!st.filter) return;
      const on = a > 0.01, v = on ? "url(#" + st.id + ")" : "none";
      if (st.bf !== v) { st.bf = v; node.style.backdropFilter = v; node.style.webkitBackdropFilter = v; }
      if (on) st.filter.__disp.forEach((dm) => dm.setAttribute("scale", (st.filter.__scale * dm.__k * a).toFixed(2)));
    };
    st.rebuild();
    if (window.ResizeObserver) { st.ro = new ResizeObserver(() => st.rebuild()); st.ro.observe(node); }
    surfaces.add(st); if (o.adapt) startInk();

    const wantsPress = o.press != null ? o.press : node.matches("button,a,[role=button],[data-glass-press]");
    if (wantsPress) press(node);
    return st;
  }

  /* ------------------------------------------- light follows the pointer */
  let ptr = null, lightOn = false;
  const DEF_LX = -0.6, DEF_LY = -0.8;
  function lightJob(dt) {
    let busy = false;
    const e = 1 - Math.exp(-dt * 9);
    surfaces.forEach((st) => {
      const n = st.node;
      if (!n.isConnected) { surfaces.delete(st); if (st.filter) st.filter.remove(); return; }
      let tx = DEF_LX, ty = DEF_LY, tg = 0, gx = st.gx, gy = st.gy;
      if (ptr) {
        const b = n.getBoundingClientRect();
        if (b.width) {
          const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
          const ddx = Math.max(b.left - ptr.x, 0, ptr.x - b.right), ddy = Math.max(b.top - ptr.y, 0, ptr.y - b.bottom);
          const prox = clamp(1 - Math.hypot(ddx, ddy) / 260, 0, 1);
          const vx = ptr.x - cx, vy = ptr.y - cy, l = Math.hypot(vx, vy) || 1;
          const p = prox * prox * (3 - 2 * prox);
          tx = DEF_LX + (vx / l - DEF_LX) * p; ty = DEF_LY + (vy / l - DEF_LY) * p;
          tg = p * (st.pressed ? 1.6 : 0.75);
          gx = (ptr.x - b.left) / b.width; gy = (ptr.y - b.top) / b.height;
        }
      }
      st.lx += (tx - st.lx) * e; st.ly += (ty - st.ly) * e; st.glow += (tg - st.glow) * e;
      st.gx = gx; st.gy = gy;
      const l = Math.hypot(st.lx, st.ly) || 1, ux = st.lx / l, uy = st.ly / l;
      const s = n.style;
      s.setProperty("--lg-a", (Math.atan2(-ux, uy) * 180 / Math.PI).toFixed(1) + "deg");
      s.setProperty("--lg-lx", ux.toFixed(3)); s.setProperty("--lg-ly", uy.toFixed(3));
      s.setProperty("--lg-glow", st.glow.toFixed(3));
      s.setProperty("--lg-x", (gx * 100).toFixed(1) + "%"); s.setProperty("--lg-y", (gy * 100).toFixed(1) + "%");
      if (Math.abs(tx - st.lx) + Math.abs(ty - st.ly) + Math.abs(tg - st.glow) > 0.004) busy = true;
    });
    if (!busy) { lightOn = false; return false; }
  }
  function wakeLight() { if (!lightOn) { lightOn = true; run(lightJob); } }
  window.addEventListener("pointermove", (e) => { ptr = { x: e.clientX, y: e.clientY }; wakeLight(); }, { passive: true });
  window.addEventListener("pointerdown", (e) => { ptr = { x: e.clientX, y: e.clientY }; wakeLight(); }, { passive: true });
  document.addEventListener("pointerleave", () => { ptr = null; wakeLight(); });
  window.addEventListener("blur", () => { ptr = null; wakeLight(); });

  /* ------------------------------------------------------ adaptive ink */
  // Real Liquid Glass flips its content to dark when it sits over something light. A page cannot read its own
  // pixels, so the engine estimates the brightness behind each glass element a few times per second from what it
  // can know: canvases, images and video (sampled), boxes with a background, and large text (per-letter boxes).
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lumOf = (r, g, b) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
  let cctx = null, pctx = null; const ccache = new Map();
  function colorOf(str) { // any CSS color -> { l: luminance, a: alpha }
    if (!str || str === "transparent" || str === "rgba(0, 0, 0, 0)") return { l: 0, a: 0 };
    let v = ccache.get(str);
    if (!v) {
      if (!cctx) { const c = document.createElement("canvas"); c.width = c.height = 1; cctx = c.getContext("2d", { willReadFrequently: true }); }
      cctx.clearRect(0, 0, 1, 1); cctx.fillStyle = "#000"; cctx.fillStyle = str; cctx.fillRect(0, 0, 1, 1);
      const d = cctx.getImageData(0, 0, 1, 1).data, a = d[3] / 255;
      v = { l: a ? lumOf(d[0], d[1], d[2]) : 0, a }; // canvas returns straight (non-premultiplied) values
      if (ccache.size < 400) ccache.set(str, v);
    }
    return v;
  }
  function gradOf(str) { // average of the color stops of a CSS gradient
    const m = str.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)|#[0-9a-f]{3,8}\b/gi);
    if (!m) return null;
    let l = 0, a = 0; m.forEach((c) => { const v = colorOf(c); l += v.l * v.a; a += v.a; });
    return a > 0.02 ? { l: l / a, a: a / m.length } : null;
  }
  const PW = 48, PH = 30;
  let under = [], pageLum = 1, scanAt = -1e9, inkTimer = 0;
  function scanUnder() {
    under = [];
    const root = getComputedStyle(document.documentElement), body = getComputedStyle(document.body);
    const pb = [body.backgroundColor, root.backgroundColor].map(colorOf).find((c) => c.a > 0.5);
    pageLum = pb ? pb.l : 1;
    const all = document.body.getElementsByTagName("*");
    for (let i = 0; i < all.length && under.length < 500; i++) {
      const el = all[i], tag = el.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || el.closest(".lg,.lg-tabs,.lg-toggle,.lg-slider,svg")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const it = { el, a: 0, l: 0, kind: "" };
      if (tag === "CANVAS" || tag === "IMG" || tag === "VIDEO") { it.kind = "px"; it.a = 1; }
      else {
        const g = cs.backgroundImage && cs.backgroundImage !== "none" ? gradOf(cs.backgroundImage) : null, bg = colorOf(cs.backgroundColor);
        if (g || bg.a > 0.03) {
          it.kind = "box"; it.l = g ? g.l : bg.l; it.a = g ? g.a : bg.a;
          if (parseFloat(cs.borderTopLeftRadius) >= 0.45 * Math.min(el.offsetWidth, el.offsetHeight)) it.a *= 0.8;
          const mk = cs.maskImage || cs.webkitMaskImage; if (mk && mk !== "none") it.a *= 0.35;
        } else if (parseFloat(cs.fontSize) >= 56 && Array.prototype.some.call(el.childNodes, (n) => n.nodeType === 3 && n.nodeValue.trim())) {
          const c = colorOf(cs.color), sw = parseFloat(cs.webkitTextStrokeWidth) || 0;
          if (c.a > 0.05) { it.kind = "text"; it.l = c.l; it.a = c.a * (0.3 + Math.min(900, parseFloat(cs.fontWeight) || 400) / 2200); }
          else if (sw > 0) { const k = colorOf(cs.webkitTextStrokeColor); it.kind = "text"; it.l = k.l; it.a = k.a * 0.08; }
        }
      }
      if (!it.kind) continue;
      for (let p = el; p && p !== document.body; p = p.parentElement) { const op = parseFloat(getComputedStyle(p).opacity); if (op < 1) it.a *= op; }
      if (it.a > 0.02) under.push(it);
    }
  }
  const overlap = (r, b) => Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left)) * Math.max(0, Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top));
  function inkPass() {
    const now = performance.now();
    if (document.hidden) return;
    const list = []; surfaces.forEach((st) => { if (st.o.adapt && st.node.isConnected) list.push(st); });
    if (!list.length) return;
    if (now - scanAt > 1500) { scanAt = now; scanUnder(); }
    const rng = document.createRange();
    // measure everything once per pass
    under.forEach((it) => {
      it.r = it.el.getBoundingClientRect(); it.rects = null; it.px = null;
      if (!it.r.width || it.r.right < 0 || it.r.bottom < 0 || it.r.left > innerWidth || it.r.top > innerHeight) { it.r = null; return; }
      if (it.kind === "text") {
        it.rects = [];
        it.el.childNodes.forEach((n) => {
          if (n.nodeType !== 3) return;
          const len = Math.min(n.nodeValue.length, 80);
          for (let i = 0; i < len; i++) {
            if (n.nodeValue[i] === " ") continue;
            rng.setStart(n, i); rng.setEnd(n, i + 1);
            const q = rng.getBoundingClientRect();
            if (q.width && q.right > 0 && q.left < innerWidth) it.rects.push({ left: q.left, right: q.right, top: q.top + q.height * 0.14, bottom: q.bottom - q.height * 0.14 });
          }
        });
      } else if (it.kind === "px") {
        try {
          if (!pctx) { const c = document.createElement("canvas"); c.width = PW; c.height = PH; pctx = c.getContext("2d", { willReadFrequently: true }); }
          pctx.clearRect(0, 0, PW, PH); pctx.drawImage(it.el, 0, 0, PW, PH);
          it.px = pctx.getImageData(0, 0, PW, PH).data;
        } catch (e) { it.r = null; } // cross-origin image: unknown, leave it out
      }
    });
    list.forEach((st) => {
      const b = st.node.getBoundingClientRect(), A = b.width * b.height;
      if (!A) return;
      let L = pageLum;
      for (let i = 0; i < under.length; i++) {
        const it = under[i];
        if (!it.r || !(it.el.compareDocumentPosition(st.node) & 4)) continue; // only what comes before the glass in the page
        let cov = 0, l = it.l, a = it.a;
        if (it.kind === "text") { for (let k = 0; k < it.rects.length; k++) cov += overlap(it.rects[k], b); }
        else cov = overlap(it.r, b);
        if (!cov) continue;
        if (it.kind === "px") {
          const x0 = clamp(Math.floor(((b.left - it.r.left) / it.r.width) * PW), 0, PW - 1), x1 = clamp(Math.ceil(((b.right - it.r.left) / it.r.width) * PW), x0 + 1, PW);
          const y0 = clamp(Math.floor(((b.top - it.r.top) / it.r.height) * PH), 0, PH - 1), y1 = clamp(Math.ceil(((b.bottom - it.r.top) / it.r.height) * PH), y0 + 1, PH);
          let sl = 0, sa = 0;
          for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const j = (y * PW + x) * 4, al = it.px[j + 3] / 255; sl += lumOf(it.px[j], it.px[j + 1], it.px[j + 2]) * al; sa += al; }
          const n = (x1 - x0) * (y1 - y0);
          if (sa < 0.01 * n) continue;
          l = sl / sa; a *= sa / n;
        }
        const c = clamp((cov / A) * a, 0, 1);
        L = L * (1 - c) + l * c;
      }
      st.lum = st.lum == null ? L : st.lum + (L - st.lum) * 0.6;
      const want = st.onLight ? st.lum > 0.38 : st.lum > 0.52; // hysteresis: no flicker near the border
      if (want !== st.onLight) {
        st.onLight = want;
        st.node.classList.toggle("lg-on-light", want);
        if (st.inkNode !== st.node) st.inkNode.classList.toggle("lg-on-light", want);
        const T = new Spring(st.tone, 160, 26); T.t = want ? 1 : 0;
        st.toneJob = T;
        run((dt) => { if (st.toneJob !== T) return false; T.step(dt); st.setTone(clamp(T.x, 0, 1)); if (T.done(0.004)) { st.setTone(T.t); return false; } });
      }
    });
  }
  function startInk() { if (!inkTimer) { inkTimer = setInterval(inkPass, 180); setTimeout(inkPass, 60); } }

  /* ------------------------------------------------------------ press */
  // Jelly press: squashes fast under the finger, springs back with a wobble.
  function press(node, opts) {
    boot();
    if (node.__lgPress) return;
    node.__lgPress = true;
    node.classList.add("lg-press");
    const o = Object.assign({ down: 0.9, hover: 1.035 }, opts || {});
    const s = new Spring(1, 520, 15), j = new Spring(0, 300, 12);
    let hover = false, down = false, live = false;
    const job = (dt) => {
      s.step(dt); j.step(dt);
      const sx = s.x + j.x, sy = s.x - j.x;
      node.style.scale = sx.toFixed(4) + " " + sy.toFixed(4);
      if (s.done() && j.done()) { live = false; if (s.t === 1) node.style.scale = ""; return false; }
    };
    const go = () => { s.t = down ? o.down : hover ? o.hover : 1; if (!live) { live = true; run(job); } };
    node.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; go(); } });
    node.addEventListener("pointerleave", () => { hover = false; down = false; if (node.__lg) node.__lg.pressed = false; go(); });
    node.addEventListener("pointerdown", () => { down = true; s.k = 900; s.c = 40; j.t = 0.035; if (node.__lg) node.__lg.pressed = true; go(); wakeLight(); });
    const up = () => { if (!down) return; down = false; s.k = 520; s.c = 15; j.t = 0; j.v -= 0.9; if (node.__lg) node.__lg.pressed = false; go(); wakeLight(); };
    node.addEventListener("pointerup", up); node.addEventListener("pointercancel", up);
  }

  /* ------------------------------------------------------------- drag */
  // Spring drag: the element lags a little behind the pointer, stretches along its velocity, wobbles when released.
  function draggable(node, opts) {
    boot();
    if (typeof node === "string") node = document.querySelector(node);
    if (!node || node.__lgDrag) return;
    node.__lgDrag = true;
    node.classList.add("lg-drag");
    const o = Object.assign({ bounds: true, lift: 1.07 }, opts || {});
    const X = new Spring(0, 380, 24), Y = new Spring(0, 380, 24), S = new Spring(1, 420, 16);
    let grab = null, live = false, base = null;
    const job = (dt) => {
      X.step(dt); Y.step(dt); S.step(dt);
      const sp = Math.hypot(X.v, Y.v), k = clamp(sp / 9000, 0, 0.11), a = Math.atan2(Y.v, X.v);
      node.style.translate = X.x.toFixed(2) + "px " + Y.x.toFixed(2) + "px";
      node.style.transform = k > 0.004 ? "rotate(" + a.toFixed(3) + "rad) scale(" + (S.x * (1 + k)).toFixed(4) + "," + (S.x * (1 - k * 0.8)).toFixed(4) + ") rotate(" + (-a).toFixed(3) + "rad)"
        : Math.abs(S.x - 1) > 0.002 ? "scale(" + S.x.toFixed(4) + ")" : "";
      if (!grab && X.done(0.05) && Y.done(0.05) && S.done()) { live = false; node.style.transform = ""; return false; }
    };
    const wake = () => { if (!live) { live = true; run(job); } };
    node.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      const b = node.getBoundingClientRect();
      base = { l: b.left - X.x, t: b.top - Y.x, w: b.width, h: b.height };
      grab = { dx: e.clientX - X.x, dy: e.clientY - Y.x };
      try { node.setPointerCapture(e.pointerId); } catch (err) {}
      node.classList.add("is-dragging"); S.t = o.lift; if (node.__lg) node.__lg.pressed = true; wake(); e.preventDefault();
    });
    node.addEventListener("pointermove", (e) => {
      if (!grab) return;
      let tx = e.clientX - grab.dx, ty = e.clientY - grab.dy;
      if (o.bounds && base) {
        const m = 8;
        tx = clamp(tx, m - base.l, innerWidth - m - base.w - base.l);
        ty = clamp(ty, m - base.t, innerHeight - m - base.h - base.t);
      }
      X.t = tx; Y.t = ty; wake();
    });
    const up = () => { if (!grab) return; grab = null; node.classList.remove("is-dragging"); S.t = 1; S.v -= 1.2; if (node.__lg) node.__lg.pressed = false; wake(); };
    node.addEventListener("pointerup", up); node.addEventListener("pointercancel", up);
    return { moveTo(x, y) { X.t = x; Y.t = y; wake(); } };
  }

  /* -------------------------------------------- thumb (toggle + slider) */
  function makeThumb(host, w, h) {
    const t = document.createElement("span");
    t.className = "lg-thumb";
    t.style.width = w + "px"; t.style.height = h + "px"; t.style.marginTop = -h / 2 + "px";
    const fill = document.createElement("span"); fill.className = "lg-thumb-fill";
    t.appendChild(fill); host.appendChild(t);
    const st = apply(t, { preset: "lens", zoom: 1.12, refraction: 1.5, bezel: h * 0.48, aberration: 0.06, saturation: 1, brightness: 1, press: false });
    st.setAmount(0);
    t.style.setProperty("--lg-rim", 0);
    return { el: t, fill, st };
  }
  // shared render: x in px, g = 0 (white pill) .. 1 (grown clear glass), v = velocity px/s
  function drawThumb(th, x, g, v, grow) {
    const k = clamp(Math.abs(v) / 2600, 0, 0.28), s = 1 + g * grow;
    th.el.style.transform = "translateX(" + x.toFixed(2) + "px) scale(" + (s * (1 + k)).toFixed(4) + "," + (s * (1 - k * 0.6)).toFixed(4) + ")";
    th.fill.style.opacity = clamp(1 - g * 1.25, 0, 1).toFixed(3);
    th.el.style.setProperty("--lg-rim", clamp(g * 0.7, 0, 0.7).toFixed(3));
    th.st.setAmount(g);
  }

  function emit(node, name, detail) { node.dispatchEvent(new CustomEvent(name, { bubbles: true, detail })); }

  function toggle(node, opts) {
    boot();
    if (typeof node === "string") node = document.querySelector(node);
    if (!node) return null;
    if (node.__lgToggle) return node.__lgToggle;
    const o = Object.assign({ on: /^(on|true|1)$/.test(node.dataset.glassToggle || "") }, opts || {});
    node.classList.add("lg-toggle");
    node.setAttribute("role", "switch"); if (!node.hasAttribute("tabindex")) node.tabIndex = 0;
    const track = document.createElement("span"); track.className = "lg-toggle-track"; node.appendChild(track);
    let W = node.offsetWidth || 64, H = node.offsetHeight || 30;
    const pad = 2, th = H - pad * 2, tw = Math.round(th * 1.5), travel = W - tw - pad * 2;
    const thumb = makeThumb(node, tw, th);
    let on = !!o.on, down = null, moved = false, live = false;
    const P = new Spring(on ? 1 : 0, 420, 26), G = new Spring(0, 380, 24);
    const render = () => {
      track.style.setProperty("--on", clamp(P.x, 0, 1).toFixed(3));
      drawThumb(thumb, pad + P.x * travel, G.x, P.v * travel, 0.42);
    };
    const job = (dt) => { P.step(dt); G.step(dt); render(); if (!down && P.done() && G.done()) { live = false; return false; } };
    const wake = () => { if (!live) { live = true; run(job); } };
    const set = (v, silent) => {
      v = !!v; const ch = v !== on; on = v; P.t = on ? 1 : 0;
      node.setAttribute("aria-checked", on); node.classList.toggle("is-on", on); wake();
      if (ch && !silent) emit(node, "change", { on });
    };
    node.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      down = { x: e.clientX, p: P.t }; moved = false; G.t = 1;
      try { node.setPointerCapture(e.pointerId); } catch (err) {}
      wake(); e.preventDefault();
    });
    node.addEventListener("pointermove", (e) => {
      if (!down) return;
      const dx = e.clientX - down.x;
      if (Math.abs(dx) > 3) moved = true;
      if (moved) P.t = clamp(down.p + dx / travel, -0.06, 1.06);
    });
    const up = () => { if (!down) return; const was = down; down = null; G.t = 0; set(moved ? P.t > 0.5 : !(was.p > 0.5)); };
    node.addEventListener("pointerup", up); node.addEventListener("pointercancel", up);
    node.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); set(!on); } });
    node.setAttribute("aria-checked", on); node.classList.toggle("is-on", on); render();
    return (node.__lgToggle = { get on() { return on; }, set });
  }

  function slider(node, opts) {
    boot();
    if (typeof node === "string") node = document.querySelector(node);
    if (!node) return null;
    if (node.__lgSlider) return node.__lgSlider;
    const o = Object.assign({ value: parseFloat(node.dataset.glassSlider) || 0 }, opts || {});
    node.classList.add("lg-slider");
    node.setAttribute("role", "slider"); node.setAttribute("aria-valuemin", 0); node.setAttribute("aria-valuemax", 1);
    if (!node.hasAttribute("tabindex")) node.tabIndex = 0;
    const track = document.createElement("span"); track.className = "lg-slider-track";
    const fill = document.createElement("span"); fill.className = "lg-slider-fill"; track.appendChild(fill); node.appendChild(track);
    const big = node.dataset.size === "l", tw = big ? 44 : 30, th = big ? 30 : 20;
    const thumb = makeThumb(node, tw, th);
    let value = clamp(+o.value || 0, 0, 1), down = false, live = false;
    const P = new Spring(value, 600, 40), G = new Spring(0, 380, 24);
    const render = () => {
      const W = node.offsetWidth, x = clamp(P.x, 0, 1);
      track.style.setProperty("--v", x.toFixed(4));
      drawThumb(thumb, x * (W - tw), G.x, P.v * W, 0.5);
    };
    const job = (dt) => { P.step(dt); G.step(dt); render(); if (!down && P.done(0.0004) && G.done()) { live = false; return false; } };
    const wake = () => { if (!live) { live = true; run(job); } };
    const set = (v, silent) => { v = clamp(+v || 0, 0, 1); value = v; P.t = v; node.setAttribute("aria-valuenow", v.toFixed(3)); wake(); if (!silent) emit(node, "input", { value }); };
    const fromEvent = (e) => { const b = node.getBoundingClientRect(); return (e.clientX - b.left - tw / 2) / (b.width - tw); };
    node.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      down = true; G.t = 1; try { node.setPointerCapture(e.pointerId); } catch (err) {}
      set(fromEvent(e)); e.preventDefault();
    });
    node.addEventListener("pointermove", (e) => { if (down) set(fromEvent(e)); });
    const up = () => { if (!down) return; down = false; G.t = 0; wake(); emit(node, "change", { value }); };
    node.addEventListener("pointerup", up); node.addEventListener("pointercancel", up);
    node.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") set(value + 0.05); else if (e.key === "ArrowLeft") set(value - 0.05); });
    if (window.ResizeObserver) new ResizeObserver(render).observe(node);
    node.setAttribute("aria-valuenow", value.toFixed(3)); render();
    // set(v, true) moves the thumb without firing "input": use it for playback progress
    return (node.__lgSlider = { get value() { return value; }, get dragging() { return down; }, set });
  }

  /* ------------------------------------------------------------- tabs */
  // Tab bar: a pill marks the active tab; while you press or drag, a glass droplet lifts off,
  // magnifies the labels under it, stretches as it moves and settles on the nearest tab.
  function tabs(node, opts) {
    boot();
    if (typeof node === "string") node = document.querySelector(node);
    if (!node) return null;
    if (node.__lgTabs) return node.__lgTabs;
    const o = Object.assign({ index: -1, glass: true, inset: 4 }, opts || {});
    const items = Array.from(node.children);
    if (!items.length) return null;
    node.classList.add("lg-tabs"); node.setAttribute("role", "tablist");
    if (getComputedStyle(node).position === "static") node.style.position = "relative";
    // The bar's glass is a separate layer behind the tabs, not the container itself: this way the droplet
    // (a sibling above) sees the bar and the labels as its backdrop and can magnify them.
    if (o.glass) {
      const bar = document.createElement("span"); bar.className = "lg-bar"; node.prepend(bar);
      apply(bar, Object.assign({ preset: "regular", press: false, inkNode: node }, typeof o.glass === "object" ? o.glass : {}));
    }
    items.forEach((it) => it.setAttribute("role", "tab"));
    let index = o.index >= 0 ? o.index : Math.max(0, items.findIndex((it) => it.classList.contains("is-active") || it.getAttribute("aria-selected") === "true"));
    const pill = document.createElement("span"); pill.className = "lg-pill"; node.insertBefore(pill, items[0]);
    const drop = document.createElement("span"); drop.className = "lg-drop"; node.appendChild(drop);
    let dst = null, geo = [], live = false, down = null;
    const X = new Spring(0, 300, 25), Wd = new Spring(0, 300, 28), G = new Spring(0, 340, 24);
    const measure = () => {
      const nb = node.getBoundingClientRect(), bl = node.clientLeft, bt = node.clientTop;
      geo = items.map((it) => { const b = it.getBoundingClientRect(); return { x: b.left - nb.left - bl, w: b.width }; });
      const h = node.clientHeight - o.inset * 2;
      pill.style.height = drop.style.height = h + "px";
      pill.style.top = drop.style.top = o.inset + "px";
      const w = Math.round(geo[index].w);
      drop.style.width = w + "px";
      if (!dst) { dst = apply(drop, { preset: "lens", zoom: 1.14, refraction: 1.4, aberration: 0.05, press: false }); dst.setAmount(0); }
      else dst.rebuild();
      void bt;
    };
    const render = () => {
      const g = clamp(G.x, 0, 1.2), k = clamp(Math.abs(X.v) / 3000, 0, 0.3);
      pill.style.width = Wd.x.toFixed(1) + "px";
      pill.style.transform = "translateX(" + X.x.toFixed(2) + "px)";
      pill.style.opacity = clamp(1 - g * 1.4, 0, 1).toFixed(3);
      const dw = drop.offsetWidth || 1, s = 1 + g * 0.2;
      drop.style.transform = "translateX(" + (X.x + (Wd.x - dw) / 2).toFixed(2) + "px) scale(" + ((Wd.x / dw) * s * (1 + k)).toFixed(4) + "," + (s * (1 - k * 0.5)).toFixed(4) + ")";
      drop.style.opacity = clamp(g * 3, 0, 1).toFixed(3);
      drop.style.setProperty("--lg-rim", clamp(g, 0, 1).toFixed(3));
      dst.setAmount(g);
    };
    const job = (dt) => { X.step(dt); Wd.step(dt); G.step(dt); render(); if (!down && X.done(0.05) && Wd.done(0.05) && G.done()) { live = false; return false; } };
    const wake = () => { if (!live) { live = true; run(job); } };
    const mark = () => items.forEach((it, i) => { it.classList.toggle("is-active", i === index); it.setAttribute("aria-selected", i === index); });
    const select = (i, silent) => {
      i = clamp(i, 0, items.length - 1); const ch = i !== index; index = i; mark();
      X.t = geo[i].x; Wd.t = geo[i].w; wake();
      if (ch && !silent) emit(node, "change", { index, tab: items[index] });
    };
    const nearest = (cx) => { let best = 0, bd = 1e9; geo.forEach((g, i) => { const d = Math.abs(g.x + g.w / 2 - cx); if (d < bd) { bd = d; best = i; } }); return best; };
    node.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      const nb = node.getBoundingClientRect(), cx = e.clientX - nb.left - node.clientLeft;
      down = { moved: false, x: e.clientX }; G.t = 1;
      try { node.setPointerCapture(e.pointerId); } catch (err) {}
      const i = nearest(cx); X.t = geo[i].x; Wd.t = geo[i].w; down.i = i; wake(); e.preventDefault();
    });
    node.addEventListener("pointermove", (e) => {
      if (!down) return;
      if (Math.abs(e.clientX - down.x) > 4) down.moved = true;
      if (!down.moved) return;
      const nb = node.getBoundingClientRect(), cx = e.clientX - nb.left - node.clientLeft, w = Wd.t;
      X.t = clamp(cx - w / 2, geo[0].x, geo[geo.length - 1].x + geo[geo.length - 1].w - w);
      const i = nearest(X.t + w / 2);
      if (i !== down.i) { down.i = i; items.forEach((it, n) => it.classList.toggle("is-active", n === i)); }
    });
    const up = () => { if (!down) return; const i = down.i; down = null; G.t = 0; select(i); };
    node.addEventListener("pointerup", up); node.addEventListener("pointercancel", up);
    measure(); X.snap(geo[index].x); Wd.snap(geo[index].w); mark(); render();
    if (window.ResizeObserver) new ResizeObserver(() => { measure(); if (!down) { X.snap(geo[index].x); Wd.snap(geo[index].w); render(); } }).observe(node);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); X.snap(geo[index].x); Wd.snap(geo[index].w); render(); });
    return (node.__lgTabs = { get index() { return index; }, select });
  }

  /* ------------------------------------------------------------- auto */
  /* --------------------------------------------------- plain refraction ----
   * LiquidGlass.raw(el, opts): only the optics. A lens of any shape that bends what is behind it, with an optional
   * rim light, highlight and dispersion. No tint, no shadow, no adaptive ink, no press behaviour, no iOS look:
   * the element stays yours to style, and its children are ordinary page content drawn on top.
   *   shape: omitted (the element's own border-radius) | { circles: [[x, y, r], ...] } blobs that merge
   *          | { path: "M...", viewBox: [w, h] } | { text: "04", family, weight } | function (ctx, w, h) { fill something }
   */
  const RAW = { shape: null, profile: "rim", bezel: "auto", refraction: null, zoom: 1, frost: null, dispersion: 0.06,
    rim: 0.8, highlight: 0.5, depth: 0.35, saturation: 1.05, light: [-0.6, -0.8], clip: true, thin: 8, reach: null };
  // Maps are made at the screen's own pixel density and never stretched (only a very large lens, over ~6 megapixels, is capped).
  function mapScale(w, h) { return Math.min(Math.max(1, window.devicePixelRatio || 1), Math.sqrt(6e6 / Math.max(1, w * h))); }
  // exact Euclidean distance transform (Felzenszwalb & Huttenlocher): for every inside pixel, distance to the nearest outside pixel
  function edt(inside, W, H) {
    const INF = 1e20, n = Math.max(W, H) + 2, f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), G = new Float64Array(W * H);
    function pass(len) { // f[0..len-1] in, d out; index -1 and len are outside (0)
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) { let s; for (;;) { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; } k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
    }
    for (let x = 0; x < W; x++) { f[0] = 0; for (let y = 0; y < H; y++) f[y + 1] = inside[y * W + x] ? INF : 0; f[H + 1] = 0; pass(H + 2); for (let y = 0; y < H; y++) G[y * W + x] = d[y + 1]; }
    const D = new Float32Array(W * H);
    for (let y = 0; y < H; y++) { f[0] = 0; for (let x = 0; x < W; x++) f[x + 1] = G[y * W + x]; f[W + 1] = 0; pass(W + 2); for (let x = 0; x < W; x++) D[y * W + x] = Math.sqrt(d[x + 1]); }
    return D;
  }
  function boxBlur(D, W, H, r, passes) { // separable box blur; a few passes are close to a Gaussian
    if (r < 1) return D; const T = new Float32Array(W * H), win = 2 * r + 1;
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < H; y++) { let s = 0; const o = y * W; for (let x = -r; x <= r; x++) s += D[o + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { T[o + x] = s / win; s += D[o + Math.min(W - 1, x + r + 1)] - D[o + Math.max(0, x - r)]; } }
      for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += T[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { D[y * W + x] = s / win; s += T[Math.min(H - 1, y + r + 1) * W + x] - T[Math.max(0, y - r) * W + x]; } }
    }
    return D;
  }
  // local half-width of the shape around each pixel: the largest distance value within `rad` pixels (computed on a coarse grid, read back smoothly)
  function thickness(D, W, H, rad) {
    const q = Math.max(1, Math.round(rad / 8)), w = Math.ceil(W / q), h = Math.ceil(H / q), A = new Float32Array(w * h), B = new Float32Array(w * h), r = Math.max(1, Math.ceil(rad / q));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = ((y / q) | 0) * w + ((x / q) | 0), v = D[y * W + x]; if (v > A[k]) A[k] = v; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) { const v = A[y * w + i]; if (v > m) m = v; } B[y * w + x] = m; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++) { const v = B[j * w + x]; if (v > m) m = v; } A[y * w + x] = m; }
    boxBlur(A, w, h, 1, 2);
    return (x, y) => { const fx = Math.min(w - 1.001, Math.max(0, x / q - .5)), fy = Math.min(h - 1.001, Math.max(0, y / q - .5)), i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, k = j * w + i, i1 = i + 1 < w ? 1 : 0, j1 = j + 1 < h ? w : 0;
      return (A[k] * (1 - a) + A[k + i1] * a) * (1 - b) + (A[k + j1] * (1 - a) + A[k + j1 + i1] * a) * b; };
  }
  function rawField(w, h, shape, node) {
    const s = mapScale(w, h), W = Math.max(8, Math.round(w * s)), H = Math.max(8, Math.round(h * s));
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff";
    if (typeof shape === "function") { x.scale(W / w, H / h); shape(x, w, h); }
    else if (shape && shape.circles) {
      const img = x.createImageData(W, H), d = img.data, m = Math.min(w, h); let rmin = 1e9; for (const q of shape.circles) rmin = Math.min(rmin, q[2] * m * s);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const px = (i + .5) / s, py = (j + .5) / s; let f = 0;
        for (const q of shape.circles) { const dx = px - q[0] * w, dy = py - q[1] * h, r = q[2] * m; f += r * r / (dx * dx + dy * dy + 1e-6); }
        const k = (j * W + i) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = clamp((f - 1) * rmin * 0.5 + 0.5, 0, 1) * 255;   // about one pixel of edge softening
      }
      x.putImageData(img, 0, 0);
    }
    else if (shape && shape.path) { const vb = shape.viewBox || [100, 100]; x.scale(W / vb[0], H / vb[1]); x.fill(new Path2D(shape.path)); }
    else if (shape && shape.text != null) {
      const fam = shape.family || getComputedStyle(node).fontFamily, wt = shape.weight || 800;
      x.font = wt + " 100px " + fam; const m = x.measureText(shape.text), asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
      const k = Math.min(W / m.width, H / (asc + desc)) * 0.97;
      x.font = wt + " " + (100 * k) + "px " + fam; x.textAlign = "center";
      x.fillText(shape.text, W / 2, (H + (asc - desc) * k) / 2);
    }
    else { const r = Math.min(parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0, w / 2, h / 2); x.scale(W / w, H / h); x.beginPath(); x.roundRect(0, 0, w, h, r); x.fill(); }
    const a = x.getImageData(0, 0, W, H).data, inside = new Uint8Array(W * H), A = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { A[i] = a[i * 4 + 3] / 255; inside[i] = A[i] >= 0.5 ? 1 : 0; }
    const D = edt(inside, W, H);
    // the edge lies where coverage is one half: move the field by the coverage of the edge pixels, then smooth it, so the normals do not stair-step
    for (let i = 0; i < W * H; i++) if (inside[i] && D[i] < 1.5) D[i] = Math.max(0.05, D[i] - 1 + A[i]);
    boxBlur(D, W, H, Math.max(1, Math.round(1.25 * s)), 3);
    for (let i = 0; i < W * H; i++) if (!inside[i]) D[i] = 0;
    return { c, W, H, s, D, A };
  }
  /* The optics of one lens: displacement map, rim-light image and antialiased mask for a shape, at screen density.
     LiquidGlass.raw uses it, and so does every type in styles/glass/glass.js. */
  function optics(node, w, h, opts) {
    const o = Object.assign({}, RAW, opts);
    const isText = !!(o.shape && o.shape.text != null);
    // letters are thin: they bend less, reach less far and keep a little more pre-blur, or background seams cut them in two
    const refraction = o.refraction != null ? o.refraction : isText ? 0.7 : 1.2, reach = o.reach != null ? o.reach : isText ? 0.5 : 0.85, frost = Math.max(o.frost != null ? o.frost : isText ? 0.8 : 0.6, 0.5);
    const F = rawField(w, h, o.shape, node), W = F.W, H = F.H, D = F.D, A = F.A, s = F.s;
    let maxD = 0, cx = 0, cy = 0, cn = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = D[j * W + i]; if (v > 0) { if (v > maxD) maxD = v; cx += i; cy += j; cn++; } }
    maxD /= s; cx = cn ? cx / cn / s : w / 2; cy = cn ? cy / cn / s : h / 2;
    const dome = o.profile === "dome";
    const bezel = dome ? Math.max(2, maxD) : o.bezel === "auto" ? clamp(maxD * 0.55, 5, 34) : +o.bezel;
    const shift = bezel * refraction * (dome ? 0.6 : 1), mag = o.zoom > 1 ? 1 - 1 / o.zoom : 0;
    const half = thickness(D, W, H, Math.max(4, bezel * 1.5 * s));           // local half-width, in map pixels
    const fx = new Float32Array(W * H), fy = new Float32Array(W * H); let maxShift = 1;
    const sc = document.createElement("canvas"); sc.width = W; sc.height = H; const sx = sc.getContext("2d"), si = sx.createImageData(W, H), sd = si.data;
    const ll = Math.hypot(o.light[0], o.light[1]) || 1, Lx = o.light[0] / ll, Ly = o.light[1] / ll, rimW = Math.max(1.2, bezel * 0.14), t0 = o.thin * 0.5, t1 = o.thin * 1.5;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, k4 = k * 4, v = D[k]; if (!(v > 0)) continue;
      const dist = v / s, hw = Math.max(dist, half(i, j) / s);                        // css px
      // gradient of the smoothed field: unit length on a straight edge, falling to zero on ridges and at tips, so nothing spikes there
      let gx = ((i < W - 1 ? D[k + 1] : 0) - (i > 0 ? D[k - 1] : 0)) * 0.5, gy = ((j < H - 1 ? D[k + W] : 0) - (j > 0 ? D[k - W] : 0)) * 0.5;
      const gl = Math.hypot(gx, gy), gk = gl > 1 ? 1 / gl : 1; gx *= gk; gy *= gk; const gm = Math.min(1, gl);
      let thin = clamp((2 * hw - t0) / Math.max(0.001, t1 - t0), 0, 1); thin = thin * thin * (3 - 2 * thin);   // features narrower than `thin` px do not bend at all
      const bz = Math.min(bezel, hw * 0.96), m = bend(Math.min(dist / bz, 1)) * Math.min(shift, hw * reach) * thin;
      let dx = gx * m, dy = gy * m;                                                   // the rim shows a squeezed copy of the inside
      if (mag) { const q = 1 - Math.min(1, dist / maxD), kk = mag * (1 - q * q * q * q); dx -= ((i + .5) / s - cx) * kk; dy -= ((j + .5) / s - cy) * kk; }
      fx[k] = dx; fy[k] = dy; const am = Math.max(Math.abs(dx), Math.abs(dy)); if (am > maxShift) maxShift = am;
      const un = gl > 1e-4 ? 1 / gl : 0, nx = gx * un * gm, ny = gy * un * gm, lit = Math.max(0, -(nx * Lx + ny * Ly)), back = Math.max(0, nx * Lx + ny * Ly);   // outward normal = -g
      const wh = o.rim * Math.exp(-dist / rimW) * (0.22 + 0.78 * Math.pow(lit, 1.4)) + o.rim * 0.4 * Math.exp(-dist / (rimW * 1.3)) * back * back
               + o.highlight * 0.38 * Math.exp(-dist / (bezel * 0.9)) * lit * lit;
      const bk = o.depth * 0.4 * Math.exp(-dist / (bezel * 0.8)) * back, n = wh - bk;
      sd[k4] = sd[k4 + 1] = sd[k4 + 2] = n >= 0 ? 255 : 0; sd[k4 + 3] = clamp(Math.abs(n), 0, 1) * A[k] * 255;
    }
    const mc = document.createElement("canvas"); mc.width = W; mc.height = H; const mx = mc.getContext("2d"), mi = mx.createImageData(W, H), md = mi.data;
    for (let k = 0; k < W * H; k++) { const k4 = k * 4; md[k4] = Math.round(128 + clamp(fx[k] / maxShift, -1, 1) * 127); md[k4 + 1] = Math.round(128 + clamp(fy[k] / maxShift, -1, 1) * 127); md[k4 + 2] = 128; md[k4 + 3] = 255; }
    mx.putImageData(mi, 0, 0); sx.putImageData(si, 0, 0);
    return { url: mc.toDataURL(), max: maxShift, shade: sc.toDataURL(), mask: F.c.toDataURL(), frost, bezel };
  }
  function raw(node, opts) {
    boot();
    if (typeof node === "string") node = document.querySelector(node);
    if (!node) return null;
    if (node.__lgRaw) { if (opts) node.__lgRaw.set(opts); return node.__lgRaw; }
    const o = Object.assign({}, RAW, opts), id = "lg-r" + (++uid);
    if (getComputedStyle(node).position === "static") node.style.position = "relative";
    node.classList.add("lg-raw");
    const shade = document.createElement("i"); shade.className = "lg-raw-s"; shade.setAttribute("aria-hidden", "true"); node.prepend(shade);
    let filter = null, amount = 1, lw = 0, lh = 0, ls = 0;
    const setBf = () => { const on = amount > 0.01 && filter, v = on ? "url(#" + id + ")" : (REFRACT ? "none" : "blur(" + Math.max(1.5, (o.frost || 0.7) * 3) + "px)"); node.style.backdropFilter = v; node.style.webkitBackdropFilter = v;
      if (on) filter.__disp.forEach((dm) => dm.setAttribute("scale", (filter.__scale * dm.__k * amount).toFixed(2))); };
    function rebuild(force) {
      const w = node.offsetWidth, h = node.offsetHeight; if (!w || !h) return; const ms = mapScale(w, h); if (!force && w === lw && h === lh && ms === ls) return; lw = w; lh = h; ls = ms;
      const K = optics(node, w, h, o);
      shade.style.backgroundImage = "url(" + K.shade + ")";
      const mask = o.clip ? "url(" + K.mask + ")" : "none"; node.style.webkitMaskImage = mask; node.style.maskImage = mask;   // drawn at screen density: the edge is antialiased
      if (REFRACT) {
        const f = buildFilter(id, w, h, { frost: K.frost, aberration: o.dispersion, saturation: o.saturation, brightness: 1, dim: 0, lift: 0, zoom: o.zoom }, { url: K.url, max: K.max });
        if (filter) filter.replaceWith(f); else svg().appendChild(f); filter = f;
      }
      setBf();
    }
    rebuild(true);
    const ro = window.ResizeObserver ? new ResizeObserver(() => rebuild()) : null; if (ro) ro.observe(node);
    if (document.fonts && o.shape && o.shape.text != null) document.fonts.ready.then(() => rebuild(true));
    const mqFn = () => rebuild(); addEventListener("resize", mqFn);                     // also catches a move to a screen with another pixel density
    const api = { node,
      // amount is cheap (every frame is fine). Anything else rebuilds the lens: fine for a transition step, too heavy for many lenses every frame.
      set(n) { const keys = Object.keys(n || {}); if ("amount" in n) { amount = clamp(n.amount, 0, 1.6); } Object.assign(o, n); if (keys.some((k) => k !== "amount")) rebuild(true); else setBf(); return api; },
      rebuild() { rebuild(true); return api; },
      destroy() { removeEventListener("resize", mqFn); if (ro) ro.disconnect(); if (filter) filter.remove(); shade.remove(); node.classList.remove("lg-raw"); node.style.backdropFilter = node.style.webkitBackdropFilter = ""; node.style.maskImage = node.style.webkitMaskImage = ""; delete node.__lgRaw; } };
    node.__lgRaw = api; return api;
  }

  function auto(scope) {
    boot();
    const root = scope || document;
    root.querySelectorAll("[data-glass-raw]").forEach((n) => { if (!n.__lgRaw) raw(n, parseOpts(n.dataset.glassRaw)); });
    root.querySelectorAll("[data-glass-tabs]").forEach((n) => { if (!n.__lgTabs) tabs(n, parseOpts(n.dataset.glassTabs)); });
    root.querySelectorAll("[data-glass]").forEach((n) => { if (!n.__lg && !n.__lgTabs) apply(n, parseOpts(n.dataset.glass)); });
    root.querySelectorAll("[data-glass-toggle]").forEach((n) => { if (!n.__lgToggle) toggle(n); });
    root.querySelectorAll("[data-glass-slider]").forEach((n) => { if (!n.__lgSlider) slider(n); });
    root.querySelectorAll("[data-glass-drag]").forEach((n) => draggable(n));
    root.querySelectorAll("[data-glass-press]").forEach((n) => press(n));
    wakeLight(); startInk();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => auto());
  else setTimeout(() => auto(), 0);

  window.LiquidGlass = {
    auto, apply, raw, optics, rawDefaults: RAW, press, draggable, toggle, slider, tabs, presets: PRESETS,
    get refraction() { return REFRACT; },
    // LiquidGlass.setRefraction(false) before auto() forces the frosted fallback (for testing)
    setRefraction(v) { REFRACT = !!v; },
  };
})();
