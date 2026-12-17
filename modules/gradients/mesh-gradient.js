/*
 * MeshGradient — living mesh gradients (WebGL, no dependencies).
 *
 * Why it looks better than CSS blobs:
 *  - colors are mixed in OKLab and the chroma is restored after mixing,
 *    so two saturated colors never meet in a grey, muddy middle;
 *  - the field is bent by two layers of smooth flow noise, so shapes look
 *    like ink or silk, not like round blurred circles;
 *  - optional "folds" add soft light and shade along the flow (silk look);
 *  - film grain (static by default: video-compression friendly) removes banding.
 *
 * Usage:
 *   <canvas id="bg"></canvas>            (or any element: a canvas is created inside)
 *   const g = MeshGradient.mount("#bg", { palette: "lagoon" });
 *   g.set({ palette: "ember" })   (colors cross-fade)   g.pause()  g.resume()  g.destroy()
 *
 * Options (all optional). The defaults are calm on purpose: large, smooth, slow.
 *   palette      name from MeshGradient.palettes            default "lagoon"
 *   colors       3-6 hex colors: base, family..., accent    overrides palette
 *   accent       0 (default): the mesh shows the hue family only, the accent stays for the UI.
 *                0.3 lets a little of the accent color into the mesh, 1 = as much as any other color
 *   speed        0 = still, 1 default (slow), 2 lively
 *   scale        zoom of the pattern: 0.6 huge shapes, 1 default, 1.6 busy
 *   warp         0 round soft fields ... 1 default (gentle flow) ... 2 ink swirls
 *   folds        0 flat ... 0.25 default ... 1 strong silk light/shade
 *   grain        0 ... 0.02 default ... 0.06 heavy
 *   grainSpeed   0 static (default), 1 = animated film grain
 *   interactive  true: colors lean softly toward the pointer
 *   seed         any number: a different composition
 */
(function () {
  "use strict";

  // Every palette is ONE hue family (base + three or four neighbours from dark to light) plus ONE accent.
  // Order: base (most area), family..., accent last (it gets the least area).
  const PALETTES = {
    // dark, for light text
    lagoon:   ["#03143a", "#0a3fd9", "#0b7cf2", "#19b8e6", "#7fe3f5", "#ff7a59"],
    ember:    ["#1a0406", "#8f0f1c", "#d92a1c", "#ff5a1f", "#ff9a3d", "#4a1f9e"],
    orchid:   ["#14062e", "#4a1bb8", "#8a2be2", "#c42bd6", "#ff4fa3", "#ffb347"],
    aurora:   ["#02141c", "#045e52", "#00a37a", "#2fe0a0", "#a8f5c8", "#5a6bff"],
    midnight: ["#050814", "#0b1433", "#101c4d", "#1b3aa8", "#4f74d9", "#4fd1c5"],
    forest:   ["#06150d", "#0b3d2e", "#0f6b3c", "#1fa56b", "#b9ef5a", "#ffd45a"],
    // light, for dark text
    peach:    ["#fff1e8", "#ffd9c7", "#ffbfa6", "#ff9f7e", "#ffe6cf", "#f76d8e"],
    sorbet:   ["#fff0f4", "#ffd0df", "#ffa6c6", "#ff7fae", "#ffe1d6", "#7fc8ff"],
    glacier:  ["#eef7ff", "#cfe6ff", "#9fd0ff", "#6fb1ff", "#e6fbf6", "#4f6bff"],
    // loud
    citrus:   ["#ff7a00", "#ff9a1f", "#ffb800", "#ffd84a", "#ff5a1f", "#d6105a"],
    arcade:   ["#1400a8", "#ff2bd1", "#00e5ff", "#ffe600", "#5b00ff", "#ff5c00"], // the one multi-hue palette: only for loud Y2K / arcade briefs
    chrome:   ["#0c0d10", "#8d96a8", "#e9edf5", "#2a2f3a", "#5c6474", "#ffffff"],
  };

  function toOklab(hex) {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h.replace(/./g, "$&$&");
    const n = parseInt(h, 16);
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const r = lin(((n >> 16) & 255) / 255), g = lin(((n >> 8) & 255) / 255), b = lin((n & 255) / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363313197 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ];
  }

  const MAX = 6;
  const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const FRAG = `
precision highp float;
uniform vec2 res;uniform float time,grain,grainT,warp,scale,folds,mouseAmt,accent;uniform vec2 mouse;
uniform int count;uniform vec3 cols[${MAX}];uniform vec4 pts[${MAX}];

vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec2 mod289(vec2 x){return x-floor(x*(1./289.))*289.;}
vec3 permute(vec3 x){return mod289(((x*34.)+1.)*x);}
float snoise(vec2 v){
  const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
  vec2 i=floor(v+dot(v,C.yy));vec2 x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
  vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod289(i);
  vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
  vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);m=m*m;m=m*m;
  vec3 x=2.*fract(p*C.www)-1.;vec3 h=abs(x)-.5;vec3 ox=floor(x+.5);vec3 a0=x-ox;
  m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
  vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.*dot(m,g);}
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
vec3 oklab2srgb(vec3 c){
  float l_=c.x+.3963377774*c.y+.2158037573*c.z,m_=c.x-.1055613458*c.y-.0638541728*c.z,s_=c.x-.0894841775*c.y-1.2914855480*c.z;
  float l=l_*l_*l_,m=m_*m_*m_,s=s_*s_*s_;
  vec3 lin=vec3(4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.7076147010*s);
  lin=clamp(lin,0.,1.);
  return mix(lin*12.92,1.055*pow(lin,vec3(1./2.4))-.055,step(vec3(.0031308),lin));}

void main(){
  vec2 uv=(gl_FragCoord.xy-.5*res)/min(res.x,res.y);
  vec2 q=uv*scale;float t=time;
  // two layers of flow: large slow bend + smaller curl
  vec2 w1=vec2(snoise(q*.55+vec2(0.,t*.045)),snoise(q*.55+vec2(5.2,-t*.04)));
  q+=warp*.6*w1;
  vec2 w2=vec2(snoise(q*1.05+vec2(-t*.06,1.7)),snoise(q*1.05+vec2(8.3,t*.055)));
  q+=warp*.16*w2;

  vec3 acc=vec3(0.);float ws=0.,cs=0.;
  vec2 hf=.5*res/min(res.x,res.y)*scale;
  for(int i=0;i<${MAX};i++){ if(i>=count)break;
    vec4 P=pts[i];float fi=float(i);
    vec2 c=(P.xy+.22*vec2(sin(t*P.z+fi*1.7),cos(t*P.w+fi*2.3)))*hf*1.15;
    c=mix(c,mouse*hf,mouseAmt*.18*step(.5,fi));
    float d=length(q-c);
    float wt=1./pow(d*d+.06,1.3);
    if(i==0)wt*=.32;
    if(i==count-1&&count>3)wt*=accent;
    acc+=cols[i]*wt;ws+=wt;cs+=length(cols[i].yz)*wt;}
  vec3 lab=acc/ws;
  // restore chroma lost by averaging different hues (this is what kills the grey middle)
  float ch=length(lab.yz);
  lab.yz*=mix(1.,(cs/ws)/max(ch,1e-4),.75*step(1e-4,ch));

  // silk: soft light and shade along the flow
  float f=snoise(q*1.25+w1*.9+vec2(t*.03,0.));
  float f2=snoise(q*2.3-w2*.7+vec2(0.,t*.04));
  float sh=f*.65+f2*.35;
  lab.x+=folds*.15*sh*(.35+lab.x);
  lab.yz*=1.+folds*.2*sh;

  vec3 col=oklab2srgb(lab);
  float g=hash(gl_FragCoord.xy+grainT)+hash(gl_FragCoord.xy*1.37+grainT+11.)-1.;
  col+=g*grain*(.55+.9*(1.-abs(2.*lab.x-1.)));
  gl_FragColor=vec4(col,1.);}`;

  function resolve(target) {
    const n = typeof target === "string" ? document.querySelector(target) : target;
    if (!n) throw new Error("MeshGradient: target not found");
    if (n.tagName === "CANVAS") return n;
    const c = document.createElement("canvas");
    c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none";
    if (getComputedStyle(n).position === "static") n.style.position = "relative";
    n.prepend(c);
    return c;
  }

  // CSS-only version of a palette: layered radial gradients. Also the no-WebGL fallback.
  function css(paletteOrColors) {
    const c = Array.isArray(paletteOrColors) ? paletteOrColors : (PALETTES[paletteOrColors] || PALETTES.lagoon);
    const spots = [[12, 18, 70], [88, 12, 60], [78, 88, 75], [10, 85, 60], [50, 50, 45]];
    return c.slice(1, MAX).map((col, i) => {
      const s = spots[i % spots.length];
      return `radial-gradient(${s[2]}% ${s[2]}% at ${s[0]}% ${s[1]}% in oklab, ${col}, transparent 72%)`;
    }).join(",") + "," + c[0];
  }

  function mount(target, opts) {
    const o = Object.assign({ palette: "lagoon", colors: null, speed: 1, scale: 1, warp: 1, folds: 0.25, accent: 0,
      grain: 0.02, grainSpeed: 0, interactive: true, seed: 1 }, opts || {});
    const canvas = resolve(target);
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    const colorsOf = () => (o.colors || PALETTES[o.palette] || PALETTES.lagoon).slice(0, MAX);
    if (!gl) { canvas.style.background = css(colorsOf()); return { canvas, set() {}, pause() {}, resume() {}, destroy() {} }; }

    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {}; ["res", "time", "grain", "grainT", "warp", "scale", "folds", "accent", "mouse", "mouseAmt", "count", "cols", "pts"]
      .forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));

    function upload() {
      const colors = colorsOf();
      let sd = (o.seed * 7919 + 104729) % 233280;
      const rnd = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
      const pts = new Float32Array(MAX * 4), cols = new Float32Array(MAX * 3);
      colors.forEach((c, i) => {
        // spread the points around the frame (golden angle), base color in the middle
        const a = i * 2.39996 + rnd() * 0.8 + o.seed, r = i === 0 ? 0.15 : 0.55 + rnd() * 0.4;
        pts.set([Math.cos(a) * r, Math.sin(a) * r, 0.25 + rnd() * 0.35, 0.25 + rnd() * 0.35], i * 4);
        cols.set(toOklab(c), i * 3);
      });
      gl.uniform1i(U.count, colors.length);
      tgt = cols; if (!cur) cur = new Float32Array(cols);
      gl.uniform3fv(U.cols, cur); gl.uniform4fv(U.pts, pts);
      gl.uniform1f(U.grain, o.grain); gl.uniform1f(U.warp, o.warp);
      gl.uniform1f(U.scale, o.scale * 0.8); gl.uniform1f(U.folds, o.folds); gl.uniform1f(U.accent, o.accent);
    }
    let cur = null, tgt = null; // colors cross-fade in OKLab when the palette changes
    upload();

    let mx = 0, my = 0, tmx = 0, tmy = 0, amt = 0;
    const onMove = (e) => {
      const b = canvas.getBoundingClientRect();
      tmx = ((e.clientX - b.left) / b.width) * 2 - 1; tmy = 1 - ((e.clientY - b.top) / b.height) * 2; amt = 1;
    };
    if (o.interactive) window.addEventListener("pointermove", onMove, { passive: true });

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform2f(U.res, w, h);
    }
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, clock = o.seed * 37.7, last = performance.now(), running = true;
    function frame(now) {
      const dt = Math.max(0, Math.min((now - last) / 1000, 0.1)); last = now;
      clock += dt * o.speed * 0.7 * (reduce ? 0 : 1);
      resize();
      mx += (tmx - mx) * 0.03; my += (tmy - my) * 0.03;
      let diff = 0; const e = 1 - Math.exp(-dt * 2.2);
      for (let i = 0; i < cur.length; i++) { const d = tgt[i] - cur[i]; diff += Math.abs(d); cur[i] += d * e; }
      if (diff > 1e-4) gl.uniform3fv(U.cols, cur);
      gl.uniform2f(U.mouse, mx, my);
      gl.uniform1f(U.mouseAmt, o.interactive ? amt : 0);
      gl.uniform1f(U.time, clock);
      gl.uniform1f(U.grainT, o.grainSpeed ? Math.floor(now / 42) * 17.13 * o.grainSpeed : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (running) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return {
      canvas,
      set(next) { Object.assign(o, next || {}); if (next && next.palette && !next.colors) o.colors = null; upload(); },
      pause() { running = false; cancelAnimationFrame(raf); },
      resume() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } },
      destroy() { running = false; cancelAnimationFrame(raf); window.removeEventListener("pointermove", onMove); },
    };
  }

  // Grain for any CSS surface: returns a background-image value (SVG noise).
  function grainCSS(opacity, freq) {
    const a = (opacity == null ? 0.08 : opacity) * 4, f = freq || 0.9;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${f}' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 ${a} 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  window.MeshGradient = { mount, css, grainCSS, palettes: PALETTES, toOklab };
})();
