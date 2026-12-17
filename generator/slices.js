/*!
 * Slices: a sliced-gradient animation generator. One WebGL shader, three independent layers:
 *   source   : blobs | mesh | waves | noise          (an animated colour field)
 *   slicing  : vertical | horizontal | grid | brick | radial | rings | strips
 *   behaviors: lens, delay, iron, mirror, hue        (what each cell does with its slice; any combination)
 * The same seed always gives the same film; layers can also be picked by name. Loops seamlessly with a set period.
 *
 *   const s = Slices.create("#hero", { seed: 7 });                       // everything from the seed
 *   const s = Slices.create("#hero", { source: "waves", slicing: "rings", behaviors: ["lens", "delay"], colors: [...] });
 *   s.set({ ... })   s.frame(i, n)   s.record({ seconds })   s.pause()   s.resume()   s.destroy()   s.options
 *   Slices.fromSeed(7)            -> the options a seed stands for
 *   Slices.match(imgOrVideo)      -> options closest to a reference picture (palette, direction, count)
 * Part of Kiln. MIT.
 */
(function () {
  "use strict";
  if (window.Slices) return;
  const SOURCES = ["blobs", "mesh", "waves", "noise"], SLICINGS = ["vertical", "horizontal", "grid", "brick", "radial", "rings", "strips"], BEHAVIORS = ["lens", "delay", "iron", "mirror", "hue"];
  const PALETTES = {
    ember: ["#12060a", "#e8452c", "#1f6fe0", "#f2a23a", "#2a0d2e"],
    lagoon: ["#03143a", "#0fb5ae", "#2f6bff", "#bff3e4", "#081c4f"],
    citrus: ["#10241d", "#f2e24b", "#3ecf8e", "#e7eadf", "#0b3d2e"],
    orchid: ["#1a0b2e", "#ff5fa2", "#7a5cff", "#ffd1a6", "#2b1055"],
    dune: ["#1d0f0a", "#f4b46a", "#c9421f", "#ffe9c4", "#3f6f73"],
    polar: ["#0a1020", "#9ad7ff", "#e9f4ff", "#4f7dff", "#16233f"],
    signal: ["#0d0d0f", "#ff3b30", "#f5f5f0", "#ffcc00", "#1c1c1e"],
    moss: ["#0c1a12", "#7bd389", "#1f8a70", "#f0f7da", "#14342b"],
    grape: ["#150a1f", "#b56bff", "#ff8a5b", "#ffe9c7", "#3a1466"],
    steel: ["#0e1418", "#8fb8c9", "#f2f6f7", "#3d6b82", "#1c2a33"],
    coral: ["#2a0e12", "#ff7a6b", "#ffd9a8", "#2ec4b6", "#5a1f2a"],
    ink: ["#121316", "#e9e2d2", "#d2401f", "#2f4a8a", "#f0b429"],
  };
  const PNAMES = Object.keys(PALETTES);
  function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // A seed stands for one combination. Neighbouring seeds differ in slicing first, then source, then behaviour,
  // so a row of seeds never looks like one film recoloured.
  function fromSeed(seed) {
    seed = Math.max(0, Math.floor(seed)); const R = rng(seed + 11);
    const slicing = SLICINGS[seed % 7], source = SOURCES[(seed * 3) % 4];
    const sets = [["lens"], ["lens", "delay"], ["iron", "delay"], ["mirror", "lens"], ["hue", "lens"], ["delay", "mirror"], ["iron", "delay", "lens"], ["lens", "delay", "hue"], ["mirror", "iron", "delay"]];
    const behaviors = sets[(seed * 5 + Math.floor(seed / 3)) % sets.length];
    let source2 = source; if (source === "noise" && (slicing === "grid" || slicing === "brick")) source2 = "blobs";   // noise in small square cells reads as blotches
    const cnt = { vertical: [9, 20], horizontal: [7, 22], grid: [4, 11], brick: [5, 12], radial: [10, 36], rings: [5, 16], strips: [8, 22] }[slicing];
    return { seed, source: source2, slicing, behaviors, palette: PNAMES[(seed * 7 + 3) % PNAMES.length], count: Math.round(cnt[0] + R() * (cnt[1] - cnt[0])),
      zoom: +((source2 === "mesh" ? 4 : 2.2) + R() * (source2 === "mesh" ? 2.2 : 3.6)).toFixed(2), angle: slicing === "vertical" || slicing === "strips" ? [0, 0, 12, -18, 0][Math.floor(R() * 5)] : 0,
      delay: [1, 1, 2, -1][Math.floor(R() * 4)], shade: +(0.5 + R() * 0.5).toFixed(2), scale: +(0.8 + R() * 0.8).toFixed(2) };
  }

  const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const FRAG = `precision highp float;
uniform vec2 uRes; uniform float uPh,uN,uSource,uSlice,uCount,uZoom,uSeed,uAngle,uLens,uDelay,uIron,uMirror,uHue,uShade,uGrain,uScale,uWave;
uniform vec3 uCol[6];
const float TAU=6.2831853;
float h1(float n){return fract(sin(n*127.1+uSeed*17.37)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+uSeed*7.13)*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 colAt(float i){vec3 c=uCol[0];for(int k=0;k<6;k++){if(float(k)==i)c=uCol[k];}return c;}
vec3 pal(float t){t=clamp(t,0.,.9999)*(uN-1.);float i=floor(t);float f=t-i;f=f*f*(3.-2.*f);return mix(colAt(i),colAt(i+1.),f);}
// the colour field. p: centred, aspect-corrected. th: loop angle. Everything moves on circles, so it loops.
vec3 source(vec2 p,float th){
  p*=uScale;
  if(uSource<.5){ // blobs: soft lights travelling on closed paths over the darkest colour
    vec3 acc=vec3(0.);float ws=0.;
    for(int k=1;k<6;k++){float fk=float(k);if(fk>=uN)break;
      float a=h1(fk)*TAU,b=h1(fk+9.)*TAU;float n1=floor(h1(fk+3.)*2.)+1.,n2=floor(h1(fk+5.)*2.)+1.;
      vec2 c=vec2(.62*sin(th*n1+a),.42*cos(th*n2+b));float r=.34+.3*h1(fk+7.);
      float w=exp(-dot(p-c,p-c)/(r*r));acc+=uCol[k]*w;ws+=w;}
    return mix(uCol[0],acc/max(ws,1e-4),smoothstep(.02,.75,ws));
  }
  if(uSource<1.5){ // mesh: four colours pulled around by slow folds
    vec2 q=p+.3*vec2(sin(p.y*2.4+th),cos(p.x*2.-th));q+=.16*vec2(sin(q.y*3.7-th*2.),cos(q.x*3.1+th));
    float u=smoothstep(-.32,.32,q.x+.3*sin(th+q.y*1.6)),v=smoothstep(-.24,.24,q.y+.25*cos(th-q.x*1.3));
    vec3 m=mix(mix(colAt(1.),colAt(2.),u),mix(colAt(min(4.,uN-1.)),colAt(0.),u),v);
    float w=smoothstep(.3,.7,.5+.5*sin(q.x*2.6-q.y*2.1+th));
    return mix(m,colAt(min(3.,uN-1.)),w*.5);
  }
  if(uSource<2.5){ // waves: bands of the palette that bend and travel
    float t=.5+.5*sin(p.y*2.6+1.3*sin(p.x*1.6+th)+.6*cos(p.x*3.1-th*2.)+th);
    return pal(t);
  }
  // noise: a cloud walked around a circle
  vec2 o=.55*vec2(cos(th),sin(th));float n=vn(p*1.15+o)*.66+vn(p*2.4-o+7.)*.34;
  return pal(smoothstep(.2,.8,n));
}
vec3 hueRot(vec3 c,float a){float co=cos(a),si=sin(a);vec3 k=vec3(.57735);return c*co+cross(k,c)*si+k*dot(k,c)*(1.-co);}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;float asp=uRes.x/uRes.y;
  vec2 p=vec2((uv.x-.5)*asp,uv.y-.5);float ca=cos(uAngle),sa=sin(uAngle);p=vec2(p.x*ca+p.y*sa,-p.x*sa+p.y*ca);
  float N=uCount,M=max(1.,floor(N/asp+.5));
  // cell space q: cells are unit steps along the sliced axes (a = 1) and free along the others (a = 0)
  vec2 q,a;float polar=0.,brick=0.;
  if(uSlice<.5){q=vec2((p.x/asp+.5)*N,p.y);a=vec2(1.,0.);}
  else if(uSlice<1.5){q=vec2(p.x,(p.y+.5)*M);a=vec2(0.,1.);N=M;}
  else if(uSlice<2.5){q=vec2((p.x/asp+.5)*N,(p.y+.5)*M);a=vec2(1.);}
  else if(uSlice<3.5){q=vec2((p.x/asp+.5)*N,(p.y+.5)*M);brick=.5*mod(floor(q.y),2.);q.x+=brick;a=vec2(1.);}
  else if(uSlice<4.5){polar=1.;q=vec2((atan(p.y,p.x)/TAU+.5)*N,length(p));a=vec2(1.,0.);}
  else if(uSlice<5.5){polar=1.;q=vec2(atan(p.y,p.x),length(p)*N*1.25);a=vec2(0.,1.);}
  else{float x=p.x/asp+.5;x+=uWave*(.5/TAU/3.)*sin(x*TAU*3.+uSeed)+uWave*(.5/TAU/7.)*sin(x*TAU*7.+uSeed*2.);q=vec2(x*N,p.y);a=vec2(1.,0.);}
  vec2 id=floor(q)*a,s=(fract(q)-.5)*a;
  float cell=id.x+id.y*57.+1.;
  float ord=(uSlice>1.5&&uSlice<3.5)?(id.x/N+id.y/M)*.5:(id.x+id.y)/N;
  float th=uPh*TAU, thc=th-uDelay*TAU*ord;                                    // delay: a wave of time across the cells
  float par=mod(id.x+id.y,2.);
  if(uMirror>.5&&par>.5)s=-s;                                                // mirror: every other cell is flipped
  float rel=uIron*smoothstep(.15,.85,.5+.5*sin(thc+h1(cell)*1.2));          // iron: cells relax rel in turn
  float z=mix(uZoom,1.,rel);
  vec2 sq=s*z+s*abs(s)*2.*(z-1.)*.35;                                         // lens: each cell squeezes a wide slice
  sq+=a*uLens*(h1(cell+2.)-.5)*.9*(1.-rel);                                  // and looks a little to the side of its neighbour
  vec2 qs=(id+.5*a)+q*(1.-a)+sq;
  vec2 ps;
  if(polar>.5){ if(uSlice<4.5){float an=(qs.x/N-.5)*TAU;ps=qs.y*vec2(cos(an),sin(an));} else {float rr=qs.y/(N*1.25);ps=rr*vec2(cos(qs.x),sin(qs.x));} }
  else if(uSlice<.5||uSlice>5.5){float x=qs.x/N; ps=vec2((x-.5)*asp,qs.y);}
  else if(uSlice<1.5)ps=vec2(qs.x,qs.y/M-.5);
  else ps=vec2(((qs.x-brick)/N-.5)*asp,qs.y/M-.5);
  vec3 col=source(ps,thc);
  if(uHue>0.)col=hueRot(col,uHue*(h1(cell+5.)-.5)*1.1);                       // hue: each cell tints its slice
  float e=max(abs(s.x),abs(s.y))*2.,body=(z-1.)/max(uZoom-1.,.001);
  float seam=pow(e,9.),lit=smoothstep(.62,.9,-(s.x+s.y)*2.)*(1.-smoothstep(.9,1.,e));
  col*=1.-uShade*body*(.5*seam+.07*cos((s.x+s.y)*TAU));
  col+=uShade*body*lit*(.03+.55*col);
  col=pow(clamp(col,0.,1.),vec3(1./2.2));
  col+=(h2(gl_FragCoord.xy+uPh)-.5)*uGrain;
  gl_FragColor=vec4(col,1.);
}`;

  const DEFAULTS = { seed: 1, source: null, slicing: null, behaviors: null, palette: null, colors: null, count: null, zoom: null, angle: null, delay: 1, shade: 0.7, scale: 1, wave: 0.85,
    period: 8, grain: 0.025, pixelRatio: 1.5, paused: false };
  const lin = (hex) => { const n = parseInt(hex.replace("#", ""), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => Math.pow(v / 255, 2.2)); };

  function resolve(opts) {
    const s = fromSeed(opts.seed != null ? opts.seed : 1), o = Object.assign({}, DEFAULTS, s);
    for (const k in opts) if (opts[k] != null) o[k] = opts[k];
    o.colors = (opts.colors || PALETTES[o.palette] || PALETTES.ember).slice(0, 6);
    return o;
  }
  /* One WebGL context draws every film on the page; each film is an ordinary 2D canvas that receives its picture.
     A page can hold any number of films (browsers allow only about 16 WebGL contexts and drop the oldest to black),
     a film keeps its last picture if the GPU is busy, and the work per frame is budgeted. */
  let SH = null;
  function shared() {
    if (SH) return SH.gl && !SH.gl.isContextLost() ? SH : null;
    const c = document.createElement("canvas"); c.width = 16; c.height = 16;
    const gl = c.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
    SH = { c, gl, U: {}, pr: null }; if (!gl) return null;
    const init = () => { const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("Slices shader: " + gl.getShaderInfoLog(s)); return s; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); SH.pr = pr; SH.U = {}; };
    c.addEventListener("webglcontextlost", (e) => e.preventDefault()); c.addEventListener("webglcontextrestored", init);
    init(); return SH;
  }
  const FILMS = new Set(); let RAF = 0, FRAME = 0;
  function pump(now) { RAF = 0; FRAME++;
    const live = []; FILMS.forEach((f) => { if (f.wants()) live.push(f); });
    // budget: up to three films run at full rate; with more on screen they take turns (each still gets 30 pictures a second or more)
    const turns = live.length <= 3 ? 1 : live.length <= 8 ? 2 : 3;
    live.forEach((f, i) => { if ((i + FRAME) % turns === 0) f.step(now); });
    if (live.length) RAF = requestAnimationFrame(pump); }
  const wake = () => { if (!RAF) RAF = requestAnimationFrame(pump); };

  function create(target, opts) {
    const host = typeof target === "string" ? document.querySelector(target) : target;
    let o = resolve(opts || {});
    const canvas = host.tagName === "CANVAS" ? host : document.createElement("canvas");
    if (canvas !== host) { canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block"; if (getComputedStyle(host).position === "static") host.style.position = "relative"; host.prepend(canvas); }
    const ctx = canvas.getContext("2d");
    canvas.style.background = "linear-gradient(120deg," + o.colors.join(",") + ")";                 // what shows before the first picture, or with no WebGL at all
    if (!shared() || !ctx) return { canvas, get options() { return o; }, set() {}, frame() {}, pause() {}, resume() {}, destroy() {}, record() { return Promise.reject(new Error("no WebGL")); } };
    let t0 = performance.now(), manual = null, running = !o.paused, fixed = null, visible = true, dirty = true;
    function size() { const cw = canvas.clientWidth, ch = canvas.clientHeight, d = Math.min(o.pixelRatio, devicePixelRatio || 1, Math.sqrt((o.maxPixels || 1.6e6) / Math.max(1, cw * ch))),
        w = fixed ? fixed[0] : Math.max(2, Math.round(cw * d)), h = fixed ? fixed[1] : Math.max(2, Math.round(ch * d));
      if (canvas.width !== w || canvas.height !== h) { const keep = canvas.width > 2 && !fixed ? canvas : null, tmp = keep ? document.createElement("canvas") : null;
        if (tmp) { tmp.width = keep.width; tmp.height = keep.height; tmp.getContext("2d").drawImage(keep, 0, 0); }
        canvas.width = w; canvas.height = h; if (tmp) ctx.drawImage(tmp, 0, 0, w, h); } }                // a resize never shows an empty canvas
    function draw(ph) {
      const S = shared(); if (!S) return; size(); const gl = S.gl, w = canvas.width, h = canvas.height, u = (n) => S.U[n] || (S.U[n] = gl.getUniformLocation(S.pr, n));
      if (S.c.width < w || S.c.height < h) { S.c.width = Math.max(S.c.width, w); S.c.height = Math.max(S.c.height, h); }
      gl.viewport(0, 0, w, h);
      const has = (b) => o.behaviors.indexOf(b) >= 0 ? 1 : 0, cols = o.colors.map(lin); while (cols.length < 6) cols.push(cols[cols.length - 1]);
      gl.uniform2f(u("uRes"), w, h); gl.uniform1f(u("uPh"), ph); gl.uniform3fv(u("uCol"), new Float32Array(cols.flat())); gl.uniform1f(u("uN"), Math.min(6, o.colors.length));
      gl.uniform1f(u("uSource"), Math.max(0, SOURCES.indexOf(o.source))); gl.uniform1f(u("uSlice"), Math.max(0, SLICINGS.indexOf(o.slicing))); gl.uniform1f(u("uCount"), o.count); gl.uniform1f(u("uZoom"), o.zoom);
      gl.uniform1f(u("uSeed"), o.seed % 97 + 1); gl.uniform1f(u("uAngle"), (o.angle || 0) * Math.PI / 180); gl.uniform1f(u("uLens"), has("lens")); gl.uniform1f(u("uDelay"), has("delay") * o.delay);
      gl.uniform1f(u("uIron"), has("iron")); gl.uniform1f(u("uMirror"), has("mirror")); gl.uniform1f(u("uHue"), has("hue")); gl.uniform1f(u("uShade"), o.shade); gl.uniform1f(u("uGrain"), o.grain); gl.uniform1f(u("uScale"), o.scale); gl.uniform1f(u("uWave"), o.wave);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.drawImage(S.c, 0, S.c.height - h, w, h, 0, 0, w, h); dirty = false;
    }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, still = () => manual != null ? manual : 0.2;
    const film = { wants: () => visible && (dirty || (running && manual == null && !reduce)) && document.visibilityState !== "hidden",
      step(now) { draw(manual != null || reduce ? still() : ((now - t0) / 1000 / o.period) % 1); } };
    FILMS.add(film);
    const touch = () => { dirty = true; wake(); };
    // films that are off screen do not run
    const io = window.IntersectionObserver ? new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) wake(); }, { rootMargin: "80px" }) : null; if (io) io.observe(canvas);
    const ro = window.ResizeObserver ? new ResizeObserver(touch) : null; if (ro) ro.observe(canvas);
    document.addEventListener("visibilitychange", wake);
    wake();
    const api = { canvas, get options() { return o; },
      set(n) { o = resolve(Object.assign({}, o, n, n.palette && !n.colors ? { colors: null } : {})); touch(); return api; },
      // frame i of n: the exact picture at that point of the loop. Frame n equals frame 0, so n frames play as a seamless loop.
      frame(i, n, w, h) { manual = (i / n) % 1; if (w && h) fixed = [w, h]; draw(manual); return api; },
      pause() { running = false; }, resume() { manual = null; fixed = null; running = true; touch(); },
      // records one or more whole loops in the browser (webm). For mp4 use generator/render.mjs.
      record(r) { r = r || {}; const loops = r.loops || 1, fps = r.fps || 30, mime = r.mimeType || (MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm");
        return new Promise((res, rej) => { try { const rec = new MediaRecorder(canvas.captureStream(fps), { mimeType: mime, videoBitsPerSecond: r.bitrate || 12e6 }), parts = [];
          rec.ondataavailable = (e) => e.data.size && parts.push(e.data); rec.onstop = () => res(new Blob(parts, { type: mime })); t0 = performance.now(); manual = null; api.resume(); rec.start(); setTimeout(() => rec.stop(), o.period * loops * 1000); } catch (e) { rej(e); } }); },
      destroy() { FILMS.delete(film); if (ro) ro.disconnect(); if (io) io.disconnect(); document.removeEventListener("visibilitychange", wake); if (canvas !== host) canvas.remove(); } };
    return api;
  }

  /* Read a reference picture (img, canvas or a video's current frame) and choose the closest combination. */
  function match(src) {
    const S = 72, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, S, S);
    const d = x.getImageData(0, 0, S, S).data, L = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) L[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255;
    let gx = 0, gy = 0; const col = new Float32Array(S), row = new Float32Array(S);
    for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) { const a = Math.abs(L[j * S + i + 1] - L[j * S + i - 1]), b = Math.abs(L[(j + 1) * S + i] - L[(j - 1) * S + i]); gx += a; gy += b; col[i] += a; row[j] += b; }
    // direction: edges that cross x mean vertical cells, and the other way round; both strong = a grid; neither along axes = round
    let ring = 0, sect = 0; for (let j = 2; j < S - 2; j++) for (let i = 2; i < S - 2; i++) { const px = i - S / 2, py = j - S / 2, r = Math.hypot(px, py) || 1, ax = (L[j * S + i + 1] - L[j * S + i - 1]), ay = (L[(j + 1) * S + i] - L[(j - 1) * S + i]); ring += Math.abs(ax * px / r + ay * py / r); sect += Math.abs(-ax * py / r + ay * px / r); }
    const ratio = gx / (gy + 1e-6), round = Math.max(ring, sect) / (Math.min(ring, sect) + 1e-6);
    let slicing = ratio > 1.7 ? "vertical" : ratio < 0.6 ? "horizontal" : round > 1.5 ? (ring > sect ? "rings" : "radial") : "grid";
    // count: how many strong edge columns/rows
    const peaks = (v) => { let m = 0; for (let i = 0; i < S; i++) m = Math.max(m, v[i]); let n = 0; for (let i = 2; i < S - 2; i++) if (v[i] > m * 0.45 && v[i] >= v[i - 1] && v[i] > v[i + 1]) n++; return n; };
    const count = clamp2(slicing === "horizontal" ? peaks(row) : slicing === "vertical" ? peaks(col) : Math.round((peaks(col) + peaks(row)) / 2), 4, 34);
    // palette: 5 colours by a few rounds of k-means, darkest first
    let cs = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => { const i = Math.floor(f * S * S) * 4; return [d[i], d[i + 1], d[i + 2]]; });
    for (let it = 0; it < 6; it++) { const sum = cs.map(() => [0, 0, 0, 0]); for (let i = 0; i < S * S; i += 2) { let b = 0, bd = 1e9; for (let k = 0; k < 5; k++) { const e = (d[i * 4] - cs[k][0]) ** 2 + (d[i * 4 + 1] - cs[k][1]) ** 2 + (d[i * 4 + 2] - cs[k][2]) ** 2; if (e < bd) { bd = e; b = k; } } sum[b][0] += d[i * 4]; sum[b][1] += d[i * 4 + 1]; sum[b][2] += d[i * 4 + 2]; sum[b][3]++; } cs = cs.map((c0, k) => sum[k][3] ? [sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]] : c0); }
    cs.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
    const colors = cs.map((c0) => "#" + c0.map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""));
    // source: smooth pictures -> blobs; banded -> waves; busy -> noise
    const busy = (gx + gy) / (S * S), source = busy > 0.16 ? "noise" : Math.abs(Math.log(ratio)) > 0.9 ? "blobs" : busy > 0.09 ? "waves" : "blobs";
    return { source, slicing, count, colors, behaviors: ["lens", "delay"], zoom: 4, measured: { edgeRatio: +ratio.toFixed(2), roundness: +round.toFixed(2), busyness: +busy.toFixed(3) } };
  }
  function clamp2(v, a, b) { return Math.min(b, Math.max(a, v)); }

  window.Slices = { create, fromSeed, match, defaults: DEFAULTS, sources: SOURCES, slicings: SLICINGS, behaviors: BEHAVIORS, palettes: PALETTES };
})();
