/*!
 * Motion: Kiln's motion layer for components. Plain JS, no dependencies, no build step. MIT.
 *
 *   Motion.style("liquid")                      tune every motion to a style (rewrites the --kit-* timing tokens)
 *   Motion.enter(el | list, { stagger })        Motion.exit(el).then(remove)
 *   Motion.press(el)   Motion.hover(el)         spring press and hover that can be interrupted
 *   Motion.list(parent)                         children animate when added, removed or reordered (FLIP)
 *   Motion.morph(from, to)                      shared-element morph: `to` grows out of `from`
 *   Motion.page(fn)                             page / view transition around a DOM change
 *   Motion.spring(from, to, fn, opts)           the spring everything above uses
 *
 * Ideas credited in CREDITS.md: FLIP list animation as in formkit/auto-animate; spring and shared-layout
 * behaviour modelled on motiondivision/motion. No code from either is included.
 */
(function () {
  "use strict";
  if (window.Motion) return;
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const tok = (n, d) => { const v = parseFloat(getComputedStyle(root).getPropertyValue(n)); return isNaN(v) ? d : v; };
  const ease = () => getComputedStyle(root).getPropertyValue("--kit-ease").trim() || "cubic-bezier(.2,.8,.2,1)";

  /* Each style moves like its material. stiffness/damping: the spring. distance: how far things travel in.
     blur: whether things come into focus. origin: where things grow from. */
  const STYLES = {
    liquid:     { fast: 150, t: 380, slow: 700, stagger: 30, stiffness: 240, damping: 17, distance: 16, blur: 6, scale: 0.94, ease: "cubic-bezier(.2,.9,.25,1.1)" },   // soft, overshoots, settles
    fluted:     { fast: 130, t: 420, slow: 760, stagger: 22, stiffness: 300, damping: 30, distance: 0, blur: 0, scale: 1, clip: "x", ease: "cubic-bezier(.3,.7,.1,1)" },  // opens rib by rib, no bounce
    frosted:    { fast: 160, t: 460, slow: 800, stagger: 36, stiffness: 200, damping: 28, distance: 6, blur: 14, scale: 1, ease: "cubic-bezier(.3,.6,.2,1)" },           // clears like breath on glass
    blocks:     { fast: 110, t: 260, slow: 520, stagger: 40, stiffness: 420, damping: 34, distance: 0, blur: 0, scale: 0.9, steps: true, ease: "cubic-bezier(.2,1,.3,1)" }, // snaps cell by cell
    rain:       { fast: 150, t: 520, slow: 900, stagger: 45, stiffness: 150, damping: 20, distance: -22, blur: 3, scale: 1, ease: "cubic-bezier(.4,0,.2,1)" },           // falls in from above
    dichroic:   { fast: 140, t: 400, slow: 720, stagger: 26, stiffness: 260, damping: 22, distance: 12, blur: 0, scale: 0.97, hue: 60, ease: "cubic-bezier(.2,.8,.2,1)" }, // turns through colour
    cathedral:  { fast: 180, t: 560, slow: 950, stagger: 40, stiffness: 140, damping: 22, distance: 8, blur: 4, scale: 1.02, ease: "cubic-bezier(.35,.5,.2,1)" },        // slow, heavy
    bubble:     { fast: 140, t: 360, slow: 680, stagger: 34, stiffness: 300, damping: 14, distance: 20, blur: 0, scale: 0.8, ease: "cubic-bezier(.2,1.2,.3,1)" },         // pops up
    lenticular: { fast: 100, t: 240, slow: 480, stagger: 18, stiffness: 480, damping: 38, distance: 10, axis: "x", blur: 0, scale: 1, ease: "cubic-bezier(.6,0,.2,1)" },   // flips sideways, quick
    plain:      { fast: 140, t: 320, slow: 620, stagger: 28, stiffness: 260, damping: 24, distance: 14, blur: 0, scale: 0.98, ease: "cubic-bezier(.2,.8,.2,1)" },
  };
  let S = STYLES.plain;
  function style(name, scope) {
    S = typeof name === "object" ? Object.assign({}, STYLES.plain, name) : STYLES[name] || STYLES.plain; const st = (scope || root).style;
    st.setProperty("--kit-t-fast", S.fast + "ms"); st.setProperty("--kit-t", S.t + "ms"); st.setProperty("--kit-t-slow", S.slow + "ms"); st.setProperty("--kit-stagger", S.stagger + "ms");
    st.setProperty("--kit-ease", S.ease); st.setProperty("--kit-stiffness", S.stiffness); st.setProperty("--kit-damping", S.damping); st.setProperty("--kit-distance", Math.abs(S.distance) + "px");
    return S;
  }

  /* a real spring (semi-implicit Euler), interruptible: calling again on the same key continues from the current value and speed */
  const live = new Map(); let raf = 0, last = 0;
  function step(now) { const dt = Math.min(0.032, (now - last) / 1000); last = now;
    live.forEach((s, k) => { const sub = 2; for (let i = 0; i < sub; i++) { s.v += (-(s.x - s.to) * s.k - s.v * s.c) * dt / sub; s.x += s.v * dt / sub; }
      const done = Math.abs(s.x - s.to) < s.eps && Math.abs(s.v) < s.eps * 10; if (done) { s.x = s.to; live.delete(k); } s.fn(s.x); if (done && s.res) s.res(); });
    raf = live.size ? requestAnimationFrame(step) : 0; }
  function spring(from, to, fn, o) { o = o || {}; const key = o.key || {}, prev = live.get(key);
    return new Promise((res) => { if (reduce()) { fn(to); return res(); }
      live.set(key, { x: prev ? prev.x : from, v: prev ? prev.v : (o.velocity || 0), to, fn, res, k: o.stiffness || S.stiffness, c: o.damping || S.damping, eps: o.eps || Math.max(0.001, Math.abs(to - from) / 1000) });
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }); }

  const arr = (x) => !x ? [] : x instanceof Element ? [x] : Array.from(typeof x === "string" ? document.querySelectorAll(x) : x);
  function frames(dirIn) { const d = S.distance, ax = S.axis === "x" ? "X" : "Y", f0 = { opacity: 0, transform: "translate" + ax + "(" + d + "px) scale(" + S.scale + ")" }, f1 = { opacity: 1, transform: "none" };
    if (S.blur) { f0.filter = "blur(" + S.blur + "px)"; f1.filter = "blur(0px)"; } if (S.hue) { f0.filter = (f0.filter || "") + " hue-rotate(" + S.hue + "deg)"; f1.filter = (f1.filter || "") + " hue-rotate(0deg)"; }
    if (S.clip) { f0.clipPath = "inset(0 100% 0 0)"; f1.clipPath = "inset(0 0 0 0)"; f0.transform = "none"; }
    return dirIn ? [f0, f1] : [f1, f0]; }
  function play(el, kf, dur, delay, easing) { if (reduce()) return Promise.resolve(); el.getAnimations().forEach((a) => a.id === "kit" && a.cancel());
    const a = el.animate(kf, { duration: dur, delay: delay || 0, easing: S.steps ? "steps(4,end)" : easing || ease(), fill: "backwards" }); a.id = "kit"; return a.finished.catch(() => {}); }

  function enter(target, o) { o = o || {}; const els = arr(target), st = o.stagger != null ? o.stagger : S.stagger;
    // inView: each element waits, hidden, until it scrolls into view, then arrives (elements that appear together are staggered)
    if (o.inView && !reduce() && "IntersectionObserver" in window) { return new Promise((done) => { let left = els.length; if (!left) return done(); els.forEach((el) => { el.style.opacity = "0"; });
      const io = new IntersectionObserver((es) => { const now = es.filter((e) => e.isIntersecting).map((e) => e.target); now.forEach((el, i) => { io.unobserve(el); el.style.opacity = ""; play(el, frames(true), o.duration || S.t, i * st); if (!--left) done(); }); }, { threshold: o.threshold == null ? 0.15 : o.threshold }); els.forEach((el) => io.observe(el)); }); }
    return Promise.all(els.map((el, i) => play(el, frames(true), o.duration || S.t, (o.delay || 0) + i * st))); }
  function exit(target, o) { o = o || {}; const els = arr(target), st = o.stagger != null ? o.stagger : S.stagger / 2;
    return Promise.all(els.map((el, i) => { const p = play(el, frames(false), o.duration || S.t * 0.7, i * st, "cubic-bezier(.5,0,.9,.4)"); return p.then(() => { if (!reduce()) el.style.opacity = "0"; if (o.remove) el.remove(); }); })); }

  /* press and hover: the element gives under the finger and springs back; hover lifts a little */
  function press(target, o) { o = o || {}; arr(target).forEach((el) => { if (el.__mp) return; el.__mp = 1; const key = {}; let hov = 0, dn = 0;
    const go = () => spring(0, dn ? -(o.depth || 0.05) : hov ? (o.lift == null ? 0.025 : o.lift) : 0, (x) => { el.style.scale = (1 + x).toFixed(4); }, { key, stiffness: dn ? 520 : S.stiffness, damping: dn ? 34 : S.damping, eps: 0.0003 });
    el.addEventListener("pointerenter", () => { hov = 1; go(); }); el.addEventListener("pointerleave", () => { hov = 0; dn = 0; go(); });
    el.addEventListener("pointerdown", () => { dn = 1; go(); }); el.addEventListener("pointerup", () => { dn = 0; go(); }); el.addEventListener("pointercancel", () => { dn = 0; go(); }); }); }
  function hover(target, o) { press(target, Object.assign({ depth: 0 }, o)); }

  /* list: watch a parent; children that move slide to their new place, new ones enter, removed ones leave in place */
  function list(parent, o) { parent = arr(parent)[0]; if (!parent || parent.__ml) return parent && parent.__ml; o = o || {};
    let rects = new Map(); const snap = () => { rects = new Map(); for (const c of parent.children) rects.set(c, c.getBoundingClientRect()); };
    snap();
    const mo = new MutationObserver((muts) => { if (reduce()) return snap();
      const added = new Set(), removed = [];
      muts.forEach((m) => { m.addedNodes.forEach((n) => n.nodeType === 1 && added.add(n)); m.removedNodes.forEach((n) => { if (n.nodeType === 1 && !n.__ghost) removed.push([n, m.nextSibling]); }); });
      removed.forEach(([n]) => { if (n.parentNode === parent) return; const r = rects.get(n); if (!r) return; const pr = parent.getBoundingClientRect();   // leave from where it was
        const g = n; g.__ghost = 1; if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
        g.style.cssText += ";position:absolute;left:" + (r.left - pr.left + parent.scrollLeft) + "px;top:" + (r.top - pr.top + parent.scrollTop) + "px;width:" + r.width + "px;height:" + r.height + "px;margin:0;pointer-events:none";
        mo.disconnect(); parent.appendChild(g); mo.observe(parent, { childList: true }); exit(g, { remove: true, stagger: 0 }); });
      for (const c of parent.children) { if (c.__ghost) continue; const a = rects.get(c), b = c.getBoundingClientRect();
        if (!a || (added.has(c) && !a)) { enter(c, { stagger: 0 }); continue; }
        const dx = a.left - b.left, dy = a.top - b.top; if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
        const key = c.__mk || (c.__mk = {}); spring(1, 0, (t) => { c.style.translate = (dx * t).toFixed(2) + "px " + (dy * t).toFixed(2) + "px"; if (t === 0) c.style.translate = ""; }, { key, eps: 0.002 }); }
      snap(); });
    mo.observe(parent, { childList: true }); addEventListener("resize", snap);
    return (parent.__ml = { refresh: snap, destroy() { mo.disconnect(); delete parent.__ml; } }); }

  /* shared-element morph: `to` starts exactly over `from` (place, size, corner radius) and springs to its own place.
     Contents cross-fade. Use for a button that becomes a menu, a row that becomes a detail card, a thumb that becomes a player. */
  function morph(from, to, o) { o = o || {}; from = arr(from)[0]; to = arr(to)[0]; if (!from || !to) return Promise.resolve();
    const a = from.getBoundingClientRect(); to.style.visibility = ""; to.hidden = false; const b = to.getBoundingClientRect();
    if (reduce() || !b.width || !a.width) { if (o.hide !== false) from.style.visibility = "hidden"; return Promise.resolve(); }
    const ra = parseFloat(getComputedStyle(from).borderTopLeftRadius) || 0, rb = parseFloat(getComputedStyle(to).borderTopLeftRadius) || 0, kids = Array.from(to.children).filter((c) => !c.classList.contains("gl-o") && !c.classList.contains("lg-raw-s"));
    if (o.hide !== false) from.style.visibility = "hidden"; to.style.transformOrigin = "0 0"; to.style.willChange = "transform";
    kids.forEach((c, i) => play(c, [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], S.t, S.t * 0.25 + i * S.stagger * 0.6));
    return spring(1, 0, (t) => { const sx = 1 + (a.width / b.width - 1) * t, sy = 1 + (a.height / b.height - 1) * t;
      to.style.transform = t === 0 ? "" : "translate(" + ((a.left - b.left) * t).toFixed(2) + "px," + ((a.top - b.top) * t).toFixed(2) + "px) scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
      to.style.borderRadius = t === 0 ? "" : (rb + (ra / Math.min(sx, sy) - rb) * Math.max(0, t)).toFixed(1) + "px"; if (t === 0) to.style.willChange = ""; }, { key: to.__mm || (to.__mm = {}), stiffness: o.stiffness, damping: o.damping, eps: 0.002 }); }
  morph.back = function (from, to, o) { // the reverse: `to` shrinks back into `from`, then hides
    from = arr(from)[0]; to = arr(to)[0]; if (!from || !to) return Promise.resolve(); const done = () => { to.hidden = true; to.style.transform = ""; to.style.borderRadius = ""; from.style.visibility = ""; };
    if (reduce()) { done(); return Promise.resolve(); } from.style.visibility = "hidden"; const a = from.getBoundingClientRect(); to.style.transform = ""; const b = to.getBoundingClientRect(); from.style.visibility = "hidden";
    const rb = parseFloat(getComputedStyle(to).borderTopLeftRadius) || 0, ra = parseFloat(getComputedStyle(from).borderTopLeftRadius) || 0; to.style.transformOrigin = "0 0";
    Array.from(to.children).forEach((c) => { if (!c.classList.contains("gl-o")) play(c, [{ opacity: 1 }, { opacity: 0 }], S.fast, 0).then(() => {}); });
    return spring(0, 1, (t) => { const sx = 1 + (a.width / b.width - 1) * t, sy = 1 + (a.height / b.height - 1) * t; to.style.transform = "translate(" + ((a.left - b.left) * t).toFixed(2) + "px," + ((a.top - b.top) * t).toFixed(2) + "px) scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
      to.style.borderRadius = (rb + (ra / Math.max(0.05, Math.min(sx, sy)) - rb) * t).toFixed(1) + "px"; }, { key: to.__mm || (to.__mm = {}), stiffness: 380, damping: 36, eps: 0.004 }).then(done); };

  /* page transition: run `change` (which swaps the DOM); old and new views cross in the style's way */
  function page(change, o) { o = o || {}; const scope = arr(o.scope)[0] || document.body;
    if (reduce()) { change(); return Promise.resolve(); }
    if (document.startViewTransition && !o.scope) { root.style.setProperty("--kit-vt", S.t + "ms"); if (!document.getElementById("kit-vt")) { const st = document.createElement("style"); st.id = "kit-vt";
        st.textContent = "::view-transition-old(root){animation:kit-vo var(--kit-vt) var(--kit-ease-in,ease-in) both}::view-transition-new(root){animation:kit-vn var(--kit-vt) var(--kit-ease,ease-out) both}@keyframes kit-vo{to{opacity:0;transform:translateY(calc(var(--kit-distance,14px)*-1)) scale(.985)}}@keyframes kit-vn{from{opacity:0;transform:translateY(var(--kit-distance,14px)) scale(.985)}}"; document.head.appendChild(st); }
      return document.startViewTransition(change).finished.catch(() => {}); }
    return exit(scope.children, { stagger: 8, duration: S.t * 0.5 }).then(() => { change(); for (const c of scope.children) c.style.opacity = ""; return enter(scope.children); }); }

  function auto(scope) { scope = scope || document; press(scope.querySelectorAll("[data-motion-press]")); scope.querySelectorAll("[data-motion-list]").forEach((n) => list(n)); const en = scope.querySelectorAll("[data-motion-enter]:not([data-motion-enter=view])"); if (en.length) enter(en); const ev = scope.querySelectorAll("[data-motion-enter=view]"); if (ev.length) enter(ev, { inView: true }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => auto()); else setTimeout(() => auto(), 0);
  window.Motion = { style, styles: STYLES, spring, enter, exit, press, hover, list, morph, page, auto, get current() { return S; } };
})();
