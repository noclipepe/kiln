/*!
 * Fluted Glass (reeded / ribbed glass). One file, no dependencies.
 *
 * Real fluted glass is a row of vertical cylindrical lenses. Each flute shows its own
 * squeezed slice of what is behind it, so shapes break into repeated, shifted bands with
 * saw-tooth edges. Stripes drawn over a blur do not do this. This engine does, two ways:
 *
 *   FlutedGlass.background(target, opts)   a full scene (soft color shapes, or your image)
 *                                          seen through fluted glass. WebGL, every browser.
 *   <div data-fluted>  /  FlutedGlass.apply(el, opts)
 *                                          a pane of fluted glass over the live page: whatever
 *                                          is behind the element is refracted flute by flute.
 *                                          Chromium; other browsers get blur plus ribs.
 */
(function () {
  "use strict";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const UA = navigator.userAgent;
  let REFRACT = /Chrome\/\d+/.test(UA) && !/Firefox|FxiOS|CriOS|EdgiOS/.test(UA);
  const hex = (h) => { h = h.replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&"); const n = parseInt(h, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  /* ------------------------------------------------------------------ background (WebGL) */
  const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uEnergy, uClear; uniform float uT, uFlutes, uZoom, uCurve, uShade, uHi, uSoft, uGrain, uAngle, uHasTex, uTexAspect, uDrift, uSeed;
uniform vec2 uPtr; uniform vec3 uCol[6]; uniform float uN; uniform sampler2D uTex;
float h1(float n){return fract(sin(n*127.1+uSeed*17.3)*43758.5453);}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 toLin(vec3 c){return pow(c,vec3(2.2));} vec3 toSrgb(vec3 c){return pow(max(c,0.),vec3(1./2.2));}
// the scene behind the glass, in "aspect" space: x 0..asp, y 0..1
vec3 scene(vec2 q, float asp){
  if(uHasTex>.5){
    vec2 uv=vec2(q.x/asp,q.y); float s=asp/uTexAspect;            // cover fit
    if(s>1.) uv.y=(uv.y-.5)/s+.5; else uv.x=(uv.x-.5)*s+.5;
    uv+= (uPtr-.5)*.02;
    return toLin(texture2D(uTex,clamp(uv,0.,1.)).rgb);
  }
  vec3 c=toLin(uCol[0]);
  for(int i=1;i<6;i++){
    if(float(i)>=uN) break;
    float fi=float(i), ph=uT*uDrift*(.05+.03*h1(fi+3.));
    vec2 ctr=vec2((.15+.7*h1(fi))*asp+.22*asp*sin(ph+fi*2.1), .12+.76*h1(fi+7.)+.2*cos(ph*.8+fi*1.3));
    ctr+=(uPtr-.5)*vec2(.06,.04)*fi*.4;
    vec2 d=(q-ctr)/vec2(1.+.6*h1(fi+11.),1.);
    float r=.3+.34*h1(fi+5.);
    float m=smoothstep(r, r*(1.-uSoft), length(d));               // soft disc with a defined edge
    c=mix(c,toLin(uCol[i]),m);
  }
  return c;
}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; uv.y=1.-uv.y;
  float asp=uRes.x/uRes.y;
  float ca=cos(uAngle), sa=sin(uAngle);
  vec2 c0=vec2((uv.x-.5)*asp, uv.y-.5); vec2 r=vec2(c0.x*ca+c0.y*sa, -c0.x*sa+c0.y*ca);   // rotate into flute space
  float f=(r.x/asp+.5)*uFlutes, id=floor(f), t=fract(f), s=t-.5;
  float en=uEnergy*(.6+.4*sin(id*2.399+uT*2.1));                   // each flute answers a little differently
  float fl=1.-clamp(uClear*uFlutes-id,0.,1.);                      // 1 = fluted, 0 = this flute has gone flat (plain glass)
  en*=fl;
  float bend=mix(s, s*uZoom*(1.+.35*en) + s*abs(s)*uCurve*4., fl);                         // lens: each flute squeezes a wide slice
  float xs=((id+.5+bend)/uFlutes-.5)*asp;
  vec3 col=vec3(0.); float wsum=0.;
  for(int k=-2;k<=2;k++){                                          // the glass smears along the flute
    float fk=float(k); float w=1.-abs(fk)*.3;
    vec2 rr=vec2(xs + fk*.0015*uZoom, r.y + fk*.006 - en*.045);
    vec2 q=vec2(rr.x*ca-rr.y*sa, rr.x*sa+rr.y*ca)+vec2(.5*asp,.5);
    col+=scene(q,asp)*w; wsum+=w;
  }
  col/=wsum;
  float seam=pow(abs(s)*2.,7.)*(.12+.88*fl);                                    // dark groove between flutes
  float hi=smoothstep(.34,.47,-s)*(1.-smoothstep(.47,.5,-s))*fl;      // bright edge on the side facing the light
  float body=1.-.10*uShade*fl*cos(t*6.2831853);                       // soft roundness
  col*=body*(1.-uShade*.55*seam);
  col+=uHi*hi*(.025+.9*col)*(1.+.8*en);
  col=toSrgb(col);
  col+=(hash(gl_FragCoord.xy)-.5)*uGrain;
  gl_FragColor=vec4(col,1.);
}`;

  const BG_DEFAULTS = {
    colors: ["#12060a", "#e8452c", "#1f6fe0", "#f2a23a", "#2a0d2e"],  // first = base; the rest are the shapes
    image: null,        // url, <img>, <canvas> or <video>: use this instead of color shapes (an album cover, a photo)
    flutes: 26,         // flutes across the width
    zoom: 5,            // how wide a slice each flute shows, in flute widths. 1 = flat glass, 3 gentle, 5-8 strong
    curve: 0.6,         // extra bend toward the flute edges
    shade: 0.8,         // grooves and roundness
    highlight: 0.5,     // bright edge of each flute
    softness: 0.42,     // edge softness of the color shapes, 0 hard .. 1 very soft
    angle: 0,           // degrees; 0 = vertical flutes
    drift: 1,           // motion of the shapes; 0 = still
    grain: 0.03,
    fade: 1.2,          // seconds a colors cross-fade takes. Match it to your transition: bg.set({ colors, fade: .6 })
    clear: 0,           // 0..1: this share of the flutes, from the left, lies flat and shows the scene unsliced. Animate it (progress, reveal)
    energy: 0,          // 0..1, set it live from the content (audio level, wind, scroll speed): slices shift and brighten
    interactive: true,
    seed: 1,
  };

  function background(target, opts) {
    const o = Object.assign({}, BG_DEFAULTS, opts || {});
    let canvas = typeof target === "string" ? document.querySelector(target) : target;
    if (!canvas) throw new Error("FlutedGlass.background: target not found");
    if (canvas.tagName !== "CANVAS") { const c = document.createElement("canvas"); c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block"; canvas.appendChild(c); canvas = c; }
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) { canvas.style.background = `linear-gradient(90deg, ${o.colors.slice(0, 3).join(",")})`; return { canvas, set() {}, pause() {}, resume() {}, destroy() {} }; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(pr, n);
    const tex = gl.createTexture(); let hasTex = 0, texAspect = 1, texEl = null, live = false;
    function upload() {
      if (!texEl) return;
      const w = texEl.videoWidth || texEl.naturalWidth || texEl.width, h = texEl.videoHeight || texEl.naturalHeight || texEl.height;
      if (!w || !h) return;
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, texEl); } catch (e) { hasTex = 0; return; }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      hasTex = 1; texAspect = w / h;
    }
    function setImage(src) {
      hasTex = 0; texEl = null; live = false;
      if (!src) return;
      if (typeof src === "string") { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => { texEl = im; upload(); }; im.src = src; }
      else { texEl = src; live = src.tagName === "VIDEO" || src.tagName === "CANVAS"; if (src.tagName === "IMG" && !src.complete) src.addEventListener("load", upload, { once: true }); else upload(); }
    }
    setImage(o.image);
    let cols = [], tgt = null, mixT = 1;
    const pack = (list) => { const a = list.slice(0, 6).map(hex); while (a.length < 6) a.push(a[a.length - 1]); return a; };
    cols = pack(o.colors);
    const ptr = [0.5, 0.5], ptrT = [0.5, 0.5];
    const onMove = (e) => { ptrT[0] = e.clientX / innerWidth; ptrT[1] = e.clientY / innerHeight; };
    if (o.interactive) addEventListener("pointermove", onMove, { passive: true });
    function size() { const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d); if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); } }
    const ro = new ResizeObserver(size); ro.observe(canvas); size();
    let raf = 0, t = 0, last = performance.now(), running = true, eng = 0, tph = 0, shown = null;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function frame(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05); last = now; t += dt * (reduce ? 0 : 1); tph += dt * (reduce ? 0 : o.drift);
      ptr[0] += (ptrT[0] - ptr[0]) * 0.05; ptr[1] += (ptrT[1] - ptr[1]) * 0.05;
      let c = cols;
      if (tgt) { mixT = Math.min(1, mixT + dt / Math.max(.05, o.fade)); const k = mixT * mixT * (3 - 2 * mixT); c = cols.map((a, i) => a.map((v, j) => v + (tgt[i][j] - v) * k)); if (mixT >= 1) { cols = tgt; tgt = null; } }
      shown = c;
      if (live) upload();
      gl.uniform2f(U("uRes"), canvas.width, canvas.height); gl.uniform1f(U("uT"), t); gl.uniform2f(U("uPtr"), ptr[0], ptr[1]);
      gl.uniform3fv(U("uCol"), new Float32Array(c.flat())); gl.uniform1f(U("uN"), Math.min(6, o.colors.length));
      eng += (clamp(o.energy, 0, 1.5) - eng) * Math.min(1, dt * 14);
      gl.uniform1f(U("uEnergy"), reduce ? 0 : eng); gl.uniform1f(U("uFlutes"), o.flutes); gl.uniform1f(U("uZoom"), o.zoom); gl.uniform1f(U("uCurve"), o.curve); gl.uniform1f(U("uShade"), o.shade);
      gl.uniform1f(U("uHi"), o.highlight); gl.uniform1f(U("uSoft"), clamp(o.softness, 0.02, 1)); gl.uniform1f(U("uGrain"), o.grain); gl.uniform1f(U("uAngle"), o.angle * Math.PI / 180);
      gl.uniform1f(U("uHasTex"), hasTex); gl.uniform1f(U("uTexAspect"), texAspect); gl.uniform1f(U("uDrift"), t > 0 ? tph / t : 0); gl.uniform1f(U("uSeed"), o.seed); gl.uniform1f(U("uClear"), clamp(o.clear, 0, 1));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (running) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return {
      canvas,
      set(n) { if (n.colors) { if (shown) cols = shown; tgt = pack(n.colors); mixT = 0; o.colors = n.colors; } if ("image" in n) setImage(n.image); for (const k in n) if (k !== "colors" && k !== "image") o[k] = n[k]; },
      pause() { running = false; cancelAnimationFrame(raf); },
      resume() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } },
      destroy() { running = false; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointermove", onMove); },
    };
  }

  /* ------------------------------------------------------------------ pane over the live page */
  const NS = "http://www.w3.org/2000/svg";
  const CSS = `
.fg{position:relative;isolation:isolate;--fg-pitch:22px;
  box-shadow:0 0 0 .5px rgba(255,255,255,.16),0 1px 2px rgba(0,0,0,.14),0 18px 40px -16px rgba(0,0,0,.4)}
.fg::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:0;
  background:repeating-linear-gradient(90deg,
    rgba(255,255,255,calc(.22*var(--fg-hi,1))) 0, rgba(255,255,255,0) calc(var(--fg-pitch)*.14),
    rgba(0,0,0,0) calc(var(--fg-pitch)*.55), rgba(0,0,0,calc(.20*var(--fg-shade,1))) calc(var(--fg-pitch)*.96), rgba(0,0,0,calc(.34*var(--fg-shade,1))) var(--fg-pitch));
  box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 0 0 1px rgba(255,255,255,.10)}
.fg>*{position:relative;z-index:1}
.fg.fg-fallback{backdrop-filter:blur(16px) saturate(1.3);-webkit-backdrop-filter:blur(16px) saturate(1.3)}`;
  let cssDone = false, svgRoot = null, uid = 0;
  function boot() {
    if (cssDone) return; cssDone = true;
    const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s);
    svgRoot = document.createElementNS(NS, "svg"); svgRoot.setAttribute("aria-hidden", "true");
    svgRoot.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none"; document.body.appendChild(svgRoot);
  }
  const sv = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent && parent.appendChild(n); return n; };
  const PANE_DEFAULTS = { pitch: 22, zoom: 3.2, curve: 0.5, blur: 3, shade: 1, highlight: 1, saturation: 1.15 };
  const panes = new WeakMap();

  function apply(el, opts) {
    if (typeof el === "string") el = document.querySelector(el);
    if (!el) return null;
    if (panes.has(el)) return panes.get(el);
    boot();
    let attr = {}; const raw = el.getAttribute("data-fluted");
    if (raw && raw.trim().startsWith("{")) { try { attr = JSON.parse(raw); } catch (e) {} }
    const o = Object.assign({}, PANE_DEFAULTS, attr, opts || {});
    el.classList.add("fg");
    const id = "fg-f" + (++uid); let filter = null, lw = 0, lh = 0;
    function build() {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
      el.style.setProperty("--fg-pitch", o.pitch + "px"); el.style.setProperty("--fg-shade", o.shade); el.style.setProperty("--fg-hi", o.highlight);
      if (!w || !h || (w === lw && h === lh && filter)) return;
      lw = w; lh = h;
      if (!REFRACT) { el.classList.add("fg-fallback"); el.style.backdropFilter = el.style.webkitBackdropFilter = ""; return; }
      el.classList.remove("fg-fallback");
      // displacement map: one row, stretched down. Red = horizontal shift inside each flute.
      const c = document.createElement("canvas"); c.width = w; c.height = 2;
      const g = c.getContext("2d"), im = g.createImageData(w, 2);
      let maxB = 0; for (let i = 0; i <= 50; i++) { const s = i / 100; maxB = Math.max(maxB, Math.abs(s * (o.zoom - 1) + s * Math.abs(s) * o.curve * 4)); }
      for (let x = 0; x < w; x++) {
        const t = ((x + 0.5) / o.pitch) % 1, s = t - 0.5, b = (s * (o.zoom - 1) + s * Math.abs(s) * o.curve * 4) / maxB;   // -1..1
        const v = Math.round(128 + b * 127);
        for (let y = 0; y < 2; y++) { const k = (y * w + x) * 4; im.data[k] = v; im.data[k + 1] = 128; im.data[k + 2] = 128; im.data[k + 3] = 255; }
      }
      g.putImageData(im, 0, 0);
      if (filter) filter.remove();
      filter = sv("filter", { id, x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" }, svgRoot);
      sv("feImage", { href: c.toDataURL(), x: 0, y: 0, width: w, height: h, preserveAspectRatio: "none", result: "map" }, filter);
      sv("feGaussianBlur", { in: "SourceGraphic", stdDeviation: `${Math.max(0.5, o.blur * 0.35)} ${Math.max(0.5, o.blur * 2)}`, result: "src" }, filter);
      sv("feDisplacementMap", { in: "src", in2: "map", scale: (maxB * o.pitch * 2).toFixed(2), xChannelSelector: "R", yChannelSelector: "G", result: "d" }, filter);
      sv("feColorMatrix", { in: "d", type: "saturate", values: o.saturation }, filter);
      const v = `url(#${id})`; el.style.backdropFilter = v; el.style.webkitBackdropFilter = v;
    }
    const ro = new ResizeObserver(build); ro.observe(el); build();
    const handle = { el, options: o, set(n) { Object.assign(o, n); lw = 0; build(); }, destroy() { ro.disconnect(); filter && filter.remove(); el.classList.remove("fg", "fg-fallback"); el.style.backdropFilter = ""; panes.delete(el); } };
    panes.set(el, handle); return handle;
  }
  /* ---------------------------------------------------------- small pieces ----
   * FlutedGlass.small(el, opts): the same flutes at component size (a slider track, a button body, a row marker,
   * a thumbnail). 2D canvas, cheap, as many as you like. It is a decorative layer placed inside el, behind its content;
   * el stays the real control. Same vocabulary as the background: colors, clear, energy, plus `value`. */
  const SMALL = { colors: null, pitch: 9, zoom: 3.2, clear: 0, value: 1, energy: 0, drift: 0.4, shade: 0.8, highlight: 0.6, dim: 0.28, radius: null, seed: 1 };
  const smalls = new Set(); let smallRaf = 0, smallLast = 0;
  function smallTick(now) {
    const dt = Math.min(0.05, (now - smallLast) / 1000 || 0); smallLast = now; let live = false;
    smalls.forEach((m) => { if (!m.el.isConnected) { smalls.delete(m); return; } if (m.step(dt)) live = true; });
    smallRaf = live ? requestAnimationFrame(smallTick) : 0;
  }
  const wake = () => { if (!smallRaf) { smallLast = performance.now(); smallRaf = requestAnimationFrame(smallTick); } };
  function small(el, opts) {
    el = typeof el === "string" ? document.querySelector(el) : el;
    const o = Object.assign({}, SMALL, opts), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!o.colors) o.colors = DEFAULTS.colors;
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    const cv = document.createElement("canvas"); cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;border-radius:" + (o.radius == null ? "inherit" : o.radius + "px") + ";z-index:0";
    el.prepend(cv); const c = cv.getContext("2d");
    let w = 0, h = 0, t = o.seed * 7.3, eng = 0, clr = o.clear, val = o.value, dirty = true, hov = -1;
    const size = () => { const r = el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height; cv.width = Math.max(1, Math.round(w * d)); cv.height = Math.max(1, Math.round(h * d)); c.setTransform(d, 0, 0, d, 0, 0); dirty = true; wake(); };
    new ResizeObserver(size).observe(el);
    const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const at = (x) => { // the scene: the colors laid along x, wrapping, slowly drifting
      const cs = o.colors, n = cs.length, u = ((x % 1) + 1) % 1 * n, i = Math.floor(u), f = u - i, a = rgb(cs[i % n]), b = rgb(cs[(i + 1) % n]), k = f * f * (3 - 2 * f);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
    const css = (v, m) => "rgb(" + (v[0] * m | 0) + "," + (v[1] * m | 0) + "," + (v[2] * m | 0) + ")";
    el.addEventListener("pointermove", (e) => { hov = e.clientX - el.getBoundingClientRect().left; dirty = true; wake(); });
    el.addEventListener("pointerleave", () => { hov = -1; dirty = true; wake(); });
    const m = { el, step(dt) {
      const moving = !reduce && (o.drift !== 0 || o.energy > 0.002 || eng > 0.002);
      if (!reduce) t += dt * o.drift * 0.05;
      eng += ((reduce ? 0 : o.energy) - eng) * Math.min(1, dt * 14);
      const dc = o.clear - clr, dv = o.value - val; clr += dc * Math.min(1, dt * 10); val += dv * Math.min(1, dt * 14);
      const settling = Math.abs(dc) > 0.002 || Math.abs(dv) > 0.002;
      if (!(moving || settling || dirty) || !w) return false; dirty = false;
      c.clearRect(0, 0, w, h);
      const n = Math.max(1, Math.round(w / o.pitch)), fw = w / n;
      for (let i = 0; i < n; i++) {
        const flat = Math.min(1, Math.max(0, clr * n - i)), lit = Math.min(1, Math.max(0, val * n - i));          // ironed share, filled share
        const near = hov < 0 ? 0 : Math.exp(-Math.pow(((i + .5) * fw - hov) / (fw * 1.6), 2));
        const e = eng * (.6 + .4 * Math.sin(i * 2.399 + t * 40)) + near * .5;
        const zoom = 1 + (o.zoom - 1) * (1 - flat) * (1 + .35 * e), mid = (i + .5) / n * .9 + t + e * .03, half = zoom / n * .45;
        const g = c.createLinearGradient(i * fw, 0, (i + 1) * fw, 0), mul = o.dim + (1 - o.dim) * lit;
        for (let k = 0; k <= 4; k++) { const s = k / 4 - .5, sh = 1 - o.shade * (1 - flat) * .55 * Math.pow(Math.abs(s) * 2, 5);
          g.addColorStop(k / 4, css(at(mid + s * 2 * half), mul * sh * (1 + .25 * e))); }
        c.fillStyle = g; c.fillRect(i * fw, 0, fw + .5, h);
        if (o.highlight && flat < 1) { c.fillStyle = "rgba(255,255,255," + (.22 * o.highlight * (1 - flat) * (.5 + .5 * lit)) + ")"; c.fillRect(i * fw + fw * .08, 0, Math.max(1, fw * .1), h); }
      }
      return moving || settling;
    } };
    smalls.add(m); size();
    return { canvas: cv, set(n) { Object.assign(o, n); dirty = true; wake(); }, destroy() { smalls.delete(m); cv.remove(); } };
  }

  function auto(root) { (root || document).querySelectorAll("[data-fluted]").forEach((el) => apply(el)); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => auto()); else auto();

  window.FlutedGlass = { background, apply, small, auto, defaults: { background: BG_DEFAULTS, pane: PANE_DEFAULTS, small: SMALL }, get refraction() { return REFRACT; }, setRefraction(v) { REFRACT = !!v; } };
})();
