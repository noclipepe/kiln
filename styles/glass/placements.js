/*!
 * Glass placements: where glass goes. Each works with any glass type (see glass.js). Needs glass.js; uses motion.js
 * when it is on the page. Reads the shared tokens (tokens/tokens.css). Part of Kiln. MIT.
 *
 *   GlassUI.dock(el, {type})          floating dock / tab bar; a glass pill slides to the active item
 *   GlassUI.header(el, {type})        header that turns to glass once the page scrolls under it
 *   GlassUI.lens({type, size, within}) a lens or magnifier that follows the pointer (only inside `within`, if given)
 *   GlassUI.card(el, {type})          a card over a photo or video
 *   GlassUI.modal(el) .sheet(el) .toast(text)     overlays; each returns { open(from), close() }
 *   GlassUI.button(el) .toggle(el) .segmented(el) .slider(el)    controls
 *   GlassUI.type(el, {type})          letters made of glass (the element's text becomes the shape)
 *   GlassUI.edge(el)                  edge and highlight only, no refraction
 *   GlassUI.morph(button, menu)       a drop flows from a button into a menu and back
 * or in markup: data-glass-ui="dock" data-glass-type="fluted"
 */
(function () {
  "use strict";
  if (window.GlassUI) return;
  const G = () => window.Glass, M = () => window.Motion;
  const q = (x) => (typeof x === "string" ? document.querySelector(x) : x);
  /* All of this sits in the cascade layer "kit": any style the page writes (outside a layer) wins over it, whatever the
     order or selector, so Kiln never wipes page styles. Colours come from tokens/tokens.css. */
  const CSS = `@layer kit{
.gu-dock,.gu-seg{display:inline-flex;gap:4px;padding:6px;border-radius:var(--kit-r-pill,999px);position:relative}
.gu-seg{padding:4px;gap:0}
.gu-dock>button,.gu-seg>button,.gu-btn,.gu-menu>button{appearance:none;border:0;margin:0;background:none;font:inherit;font-weight:600;color:var(--kit-ink,#f3f1ec);cursor:pointer;-webkit-tap-highlight-color:transparent;box-sizing:border-box;text-decoration:none}
.gu-dock>button,.gu-seg>button{position:relative;z-index:2;min-width:44px;min-height:44px;padding:0 16px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:var(--kit-r-pill,999px);opacity:.72;transition:opacity var(--kit-t-fast,140ms)}
.gu-dock>button[aria-current=true],.gu-seg>button[aria-pressed=true],.gu-dock>button:hover,.gu-seg>button:hover{opacity:1}
.gu-dock>button:focus-visible,.gu-seg>button:focus-visible,.gu-btn:focus-visible,.gu-toggle:focus-visible,.gu-slider:focus-visible,.gu-menu>button:focus-visible{outline:2px solid var(--kit-accent,#ff6a3d);outline-offset:2px}
.gu-pill{position:absolute;z-index:1;left:0;top:6px;height:calc(100% - 12px);border-radius:var(--kit-r-pill,999px);background:color-mix(in srgb,var(--kit-ink,#f3f1ec) 16%,transparent);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--kit-ink,#f3f1ec) 45%,transparent),0 4px 14px rgb(0 0 0/.18);pointer-events:none}
.gu-seg .gu-pill{top:4px;height:calc(100% - 8px)}
.gu-header{position:sticky;top:0;z-index:20;transition:box-shadow var(--kit-t,320ms)}.gu-header.gu-on{box-shadow:0 10px 30px rgb(0 0 0/.18)}
.gu-lens{position:fixed;left:0;top:0;z-index:50;border-radius:50%;pointer-events:none;box-shadow:0 12px 34px rgb(0 0 0/.28)}
.gu-card{border-radius:var(--kit-r-l,28px);padding:20px;color:var(--kit-ink,#f3f1ec)}
.gu-btn{min-height:44px;padding:0 20px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:var(--kit-r-pill,999px)}
.gu-toggle{appearance:none;border:0;margin:0;padding:0;background:none;box-sizing:border-box;width:64px;height:36px;border-radius:999px;position:relative;cursor:pointer;display:inline-block;vertical-align:middle}
.gu-toggle::before{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--gu-on,var(--kit-accent,#ff6a3d));opacity:0;transition:opacity var(--kit-t,320ms);z-index:0}
.gu-toggle[aria-checked=true]::before{opacity:.85}
.gu-knob{position:absolute;z-index:2;left:3px;top:3px;width:30px;height:30px;border-radius:50%;background:var(--gu-thumb,var(--kit-ink,#f3f1ec));box-shadow:0 2px 8px rgb(0 0 0/.3)}
.gu-slider{position:relative;height:44px;border-radius:var(--kit-r-pill,999px);touch-action:none;cursor:ew-resize;display:block}
.gu-fill{position:absolute;z-index:1;left:0;top:0;bottom:0;border-radius:inherit;background:var(--gu-fill,color-mix(in srgb,var(--kit-accent,#ff6a3d) 55%,transparent));pointer-events:none}
.gu-thumb{position:absolute;z-index:2;top:5px;width:34px;height:34px;margin-left:-17px;border-radius:50%;background:var(--gu-thumb,var(--kit-ink,#f3f1ec));box-shadow:0 2px 10px rgb(0 0 0/.35);pointer-events:none;transition:scale var(--kit-t-fast,140ms)}
.gu-scrim{position:fixed;inset:0;z-index:60;background:rgb(0 0 0/.32);opacity:0;transition:opacity var(--kit-t,320ms);pointer-events:none}.gu-scrim.gu-on{opacity:1;pointer-events:auto}
.gu-modal{position:fixed;z-index:61;left:50%;top:50%;translate:-50% -50%;width:min(440px,calc(100vw - 32px));border-radius:var(--kit-r-l,28px);padding:24px;color:var(--kit-ink,#f3f1ec)}
.gu-sheet{position:fixed;z-index:61;left:50%;bottom:0;translate:-50% 0;width:min(560px,100vw);border-radius:var(--kit-r-l,28px) var(--kit-r-l,28px) 0 0;padding:24px;color:var(--kit-ink,#f3f1ec)}
.gu-toasts{position:fixed;z-index:70;left:50%;bottom:24px;translate:-50% 0;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none}
.gu-toast{padding:12px 18px;border-radius:var(--kit-r-pill,999px);color:var(--kit-ink,#f3f1ec);font-weight:600}
.gu-type{display:inline-block;color:transparent;-webkit-user-select:none;user-select:none}
.gu-menu{position:absolute;z-index:40;border-radius:var(--kit-r-m,18px);padding:8px;min-width:200px;color:var(--kit-ink,#f3f1ec)}
.gu-menu>button{display:flex;align-items:center;width:100%;min-height:44px;padding:0 14px;border-radius:calc(var(--kit-r-m,18px) - 6px);font-weight:500;text-align:left}.gu-menu>button:hover{background:color-mix(in srgb,var(--kit-ink,#f3f1ec) 12%,transparent)}
}`;
  let booted = false; function boot() { if (booted) return; booted = true; const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); }
  const glass = (el, o, d) => G().apply(el, Object.assign({ type: "liquid" }, d, o));
  // thumb / fill / on: any CSS colour. Defaults come from the tokens: thumb = --kit-ink, fill and on = --kit-accent.
  const colours = (el, o) => { if (o.thumb) el.style.setProperty("--gu-thumb", o.thumb); if (o.fill) el.style.setProperty("--gu-fill", o.fill); if (o.on) el.style.setProperty("--gu-on", o.on); };
  const spring = (from, to, fn, key) => (M() ? M().spring(from, to, fn, { key }) : (fn(to), Promise.resolve()));

  /* a pill that slides between items; shared by dock and segmented */
  function picker(el, o, cls, attr) { boot(); el = q(el); o = o || {}; el.classList.add(cls); const g = glass(el, o);
    const pill = document.createElement("i"); pill.className = "gu-pill"; pill.style.position = "absolute"; pill.style.zIndex = "1"; pill.setAttribute("aria-hidden", "true"); el.appendChild(pill);
    const items = () => Array.from(el.querySelectorAll(":scope>button")); let cur = Math.max(0, items().findIndex((b) => b.getAttribute(attr) === "true")), x = 0, w = 0; const key = {};
    function place(i, anim) { const b = items()[i]; if (!b) return; const tx = b.offsetLeft, tw = b.offsetWidth, x0 = x, w0 = w;
      const set = (t) => { x = x0 + (tx - x0) * t; w = w0 + (tw - w0) * t; pill.style.transform = "translateX(" + x.toFixed(2) + "px)"; pill.style.width = Math.max(8, w).toFixed(2) + "px"; };
      if (anim) spring(0, 1, set, key); else set(1);
      items().forEach((n, k) => n.setAttribute(attr, k === i ? "true" : "false")); }
    function select(i, silent) { if (i === cur && w) return; cur = i; place(i, true); g.play(M() ? M().current.t / 1000 * 1.6 : 0.6); if (!silent && o.onChange) o.onChange(i, items()[i]); el.dispatchEvent(new CustomEvent("change", { detail: { index: i } })); }
    el.addEventListener("click", (e) => { const b = e.target.closest("button"); const i = items().indexOf(b); if (i >= 0) select(i); });
    el.addEventListener("keydown", (e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return; const n = items(), i = (cur + d + n.length) % n.length; select(i); n[i].focus(); e.preventDefault(); });
    requestAnimationFrame(() => place(cur, false)); if (document.fonts) document.fonts.ready.then(() => place(cur, false)); addEventListener("resize", () => place(cur, false));
    return { node: el, glass: g, select, get index() { return cur; } }; }
  const dock = (el, o) => picker(el, o, "gu-dock", "aria-current");
  const segmented = (el, o) => picker(el, o, "gu-seg", "aria-pressed");

  function header(el, o) { boot(); el = q(el); o = o || {}; el.classList.add("gu-header"); const g = glass(el, Object.assign({ rim: false, frosted: true }, o)); let on = null; const key = {};
    const scroller = o.scroller ? q(o.scroller) : window, pos = () => (scroller === window ? scrollY : scroller.scrollTop);
    const bf = el.style.backdropFilter, ov = el.querySelector(".gl-o"); if (ov) ov.style.transition = "opacity var(--kit-t,320ms)";
    function upd() { const v = pos() > (o.after || 8); if (v === on) return; on = v; el.classList.toggle("gu-on", v); el.classList.toggle("gl-fb", v && !bf); if (ov) ov.style.opacity = v ? "1" : "0";
      el.style.backdropFilter = el.style.webkitBackdropFilter = v ? bf : "none"; if (v) spring(0, o.frosted === false ? 1 : 0.4, (t) => g.set({ amount: Math.max(0, t) }), key); } scroller.addEventListener("scroll", upd, { passive: true }); upd(); return { node: el, glass: g }; }

  function lens(o) { boot(); o = o || {}; const el = document.createElement("div"), s = o.size || 150; el.className = "gu-lens"; el.setAttribute("aria-hidden", "true"); el.style.width = el.style.height = s + "px"; (q(o.parent) || document.body).appendChild(el);
    const g = glass(el, Object.assign({ follow: false }, o), o.type ? null : { refraction: 2.2, bezel: s * 0.42, frost: 0, dispersion: 0.12 }); let x = innerWidth / 2, y = innerHeight / 2, tx = x, ty = y, raf = 0, shown = o.always !== false;
    function tick() { x += (tx - x) * 0.2; y += (ty - y) * 0.2; el.style.transform = "translate(" + (x - s / 2).toFixed(1) + "px," + (y - s / 2).toFixed(1) + "px)"; raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(tick) : 0; }
    const within = q(o.within); el.style.transition = "opacity var(--kit-t,320ms)";
    const inside = () => { if (!within) return; const r = within.getBoundingClientRect(); el.style.opacity = tx >= r.left && tx <= r.right && ty >= r.top && ty <= r.bottom ? "1" : "0"; }; addEventListener("scroll", inside, { passive: true });
    const mv = (e) => { tx = e.clientX; ty = e.clientY; inside(); if (!raf) raf = requestAnimationFrame(tick); }; addEventListener("pointermove", mv, { passive: true }); tick();
    return { node: el, glass: g, moveTo(px, py) { tx = px; ty = py; if (!raf) raf = requestAnimationFrame(tick); }, destroy() { removeEventListener("pointermove", mv); g.destroy(); el.remove(); } }; }

  function card(el, o) { boot(); el = q(el); el.classList.add("gu-card"); return { node: el, glass: glass(el, o) }; }
  function button(el, o) { boot(); el = q(el); el.classList.add("gu-btn"); const g = glass(el, Object.assign({ press: true }, o)); if (M()) M().press(el); return { node: el, glass: g }; }
  function edge(el, o) { boot(); el = q(el); return { node: el, glass: glass(el, Object.assign({ edge: true }, o)) }; }
  function type(el, o) { boot(); el = q(el); o = o || {}; el.classList.add("gu-type"); el.style.color = "transparent"; const cs = getComputedStyle(el);
    // liquid glass letters have a true bevel that follows the letter shapes: the Liquid Glass engine's plain lens does that
    if (window.LiquidGlass && LiquidGlass.raw && (!o.type || o.type === "liquid")) { const t = el.textContent.trim(); el.setAttribute("aria-label", t); el.textContent = "";
      return { node: el, glass: LiquidGlass.raw(el, Object.assign({ shape: { text: t, family: cs.fontFamily, weight: cs.fontWeight }, rim: 1, highlight: 0.8 }, o, { type: undefined })) }; }
    return { node: el, glass: glass(el, Object.assign({ text: el.textContent.trim(), weight: cs.fontWeight, rim: false, follow: true }, o), o.type ? null : { refraction: 1.6, frost: 1.2, bezel: 14 }) }; }

  function toggle(el, o) { boot(); el = q(el); o = o || {}; el.classList.add("gu-toggle"); el.setAttribute("role", "switch"); if (!el.hasAttribute("tabindex")) el.tabIndex = 0; const g = glass(el, Object.assign({ press: true }, o));
    const knob = document.createElement("i"); knob.className = "gu-knob"; knob.style.position = "absolute"; knob.style.zIndex = "2"; el.appendChild(knob); colours(el, o); let on = el.getAttribute("aria-checked") === "true", pos = on ? 1 : 0; const key = {};
    const draw = (t) => { pos = t; const sq = 1 + Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * 0.28; knob.style.transform = "translateX(" + (t * 28).toFixed(2) + "px) scaleX(" + sq.toFixed(3) + ")"; };
    function set(v, silent) { on = !!v; el.setAttribute("aria-checked", on); spring(pos, on ? 1 : 0, draw, key); g.play(0.5); if (!silent) { if (o.onChange) o.onChange(on); el.dispatchEvent(new CustomEvent("change", { bubbles: true, detail: { value: on } })); } }
    draw(pos); el.setAttribute("aria-checked", on); el.addEventListener("click", () => set(!on)); el.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); set(!on); } });
    return { node: el, glass: g, set, get value() { return on; } }; }

  function slider(el, o) { boot(); el = q(el); o = o || {}; el.classList.add("gu-slider"); el.setAttribute("role", "slider"); el.tabIndex = 0; const g = glass(el, o);
    const fill = document.createElement("i"), th = document.createElement("i"); fill.className = "gu-fill"; th.className = "gu-thumb"; [fill, th].forEach((n, i) => { n.style.position = "absolute"; n.style.zIndex = String(i + 1); }); el.append(fill, th); colours(el, o);
    let v = o.value != null ? o.value : 0.5, shown = v, drag = false; const key = {}, pad = 22;
    const draw = (t) => { shown = t; const w = el.offsetWidth, x = pad + (w - pad * 2) * t; th.style.left = x + "px"; fill.style.width = (x + 17) + "px"; el.setAttribute("aria-valuenow", Math.round(t * 100)); };
    // like a native range input: "input" fires while the value moves, "change" when the user lets go (or on a key step). Both carry detail.value (0..1); el.value reads it too.
    const emit = (name) => el.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: { value: v } }));
    function set(n, silent, snap) { const was = v; v = Math.min(1, Math.max(0, n)); if (snap) draw(v); else spring(shown, v, draw, key); if (!silent && v !== was) { if (o.onInput) o.onInput(v); if (o.onChange) o.onChange(v); emit("input"); } }
    Object.defineProperty(el, "value", { get: () => v, set: (n) => set(+n, true), configurable: true });
    const at = (e) => { const r = el.getBoundingClientRect(); return (e.clientX - r.left - pad) / (r.width - pad * 2); };
    el.addEventListener("pointerdown", (e) => { drag = true; el.setPointerCapture(e.pointerId); set(at(e)); th.style.scale = "1.18"; g.set({ amount: 1.5 }); });
    el.addEventListener("pointermove", (e) => { if (drag) set(at(e), false, true); });
    const end = () => { if (!drag) return; drag = false; th.style.scale = ""; g.set({ amount: 1 }); g.play(0.5); emit("change"); }; el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    el.addEventListener("keydown", (e) => { const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 0.05 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -0.05 : 0; if (d) { set(v + d); emit("change"); e.preventDefault(); } });
    el.setAttribute("aria-valuemin", 0); el.setAttribute("aria-valuemax", 100); requestAnimationFrame(() => draw(v)); addEventListener("resize", () => draw(v));
    return { node: el, glass: g, set, get value() { return v; } }; }

  /* overlays */
  let scrim = null; function getScrim() { if (!scrim) { scrim = document.createElement("div"); scrim.className = "gu-scrim"; document.body.appendChild(scrim); } return scrim; }
  function overlay(el, o, cls) { boot(); el = q(el); o = o || {}; el.classList.add(cls); el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.hidden = true; let g = null, from = null, back = null; const key = {};
    function close() { if (el.hidden) return; getScrim().classList.remove("gu-on"); const done = () => { el.hidden = true; el.style.transform = ""; if (back && back.focus) back.focus(); };
      if (from && M()) M().morph.back(from, el).then(() => { from = null; }); else if (M()) M().exit(el, { stagger: 0 }).then(() => { done(); el.style.opacity = ""; }); else done(); }
    function open(fromEl) { back = document.activeElement; el.hidden = false; if (!g) g = glass(el, o); getScrim().classList.add("gu-on"); getScrim().onclick = close; from = fromEl ? q(fromEl) : null;
      if (from && M()) M().morph(from, el); else if (cls === "gu-sheet") spring(1, 0, (t) => { el.style.transform = t ? "translateY(" + (t * 100).toFixed(2) + "%)" : ""; }, key); else if (M()) M().enter(el, { stagger: 0 });
      g.play(0.8); const f = el.querySelector("button,[href],input,[tabindex]"); if (f) f.focus({ preventScroll: true }); }
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    return { node: el, open, close, get glass() { return g; } }; }
  const modal = (el, o) => overlay(el, o, "gu-modal"), sheet = (el, o) => overlay(el, o, "gu-sheet");
  let toasts = null;
  function toast(text, o) { boot(); o = o || {}; if (!toasts) { toasts = document.createElement("div"); toasts.className = "gu-toasts"; toasts.setAttribute("role", "status"); document.body.appendChild(toasts); if (M()) M().list(toasts); }
    const t = document.createElement("div"); t.className = "gu-toast"; t.textContent = text; toasts.appendChild(t); const g = glass(t, o); g.play(0.7); if (!M()) t.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], 300);
    const kill = () => { g.destroy(); t.remove(); }; setTimeout(() => { if (M()) M().exit(t, { stagger: 0 }).then(kill); else kill(); }, o.duration || 2600); return t; }

  /* morphing glass: the button's own body flows out into the menu, and flows back */
  function morph(btn, menu, o) { boot(); btn = q(btn); menu = q(menu); o = o || {}; menu.classList.add("gu-menu"); menu.hidden = true; menu.setAttribute("role", "menu"); let g = null, open = false;
    function place() { const p = menu.offsetParent || document.body, pr = p.getBoundingClientRect(), r = btn.getBoundingClientRect(); menu.style.left = (r.left - pr.left) + "px"; menu.style[o.up ? "bottom" : "top"] = (o.up ? pr.bottom - r.bottom : r.top - pr.top) + "px"; }
    function show() { if (open) return; open = true; btn.setAttribute("aria-expanded", "true"); menu.hidden = false; place(); if (!g) g = glass(menu, o); if (M()) M().morph(btn, menu); else btn.style.visibility = "hidden"; g.play(0.9); const f = menu.querySelector("button"); if (f) f.focus({ preventScroll: true }); }
    function hide() { if (!open) return; open = false; btn.setAttribute("aria-expanded", "false"); if (M()) M().morph.back(btn, menu).then(() => btn.focus({ preventScroll: true })); else { menu.hidden = true; btn.style.visibility = ""; } }
    btn.setAttribute("aria-haspopup", "menu"); btn.setAttribute("aria-expanded", "false"); btn.addEventListener("click", show);
    menu.addEventListener("click", (e) => { if (e.target.closest("button")) hide(); }); menu.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
    document.addEventListener("pointerdown", (e) => { if (open && !menu.contains(e.target) && e.target !== btn) hide(); });
    return { show, hide, get open() { return open; } }; }

  const api = { dock, header, lens, card, modal, sheet, toast, button, toggle, segmented, slider, type, edge, morph };
  function auto(scope) { if (!G()) return; (scope || document).querySelectorAll("[data-glass-ui]").forEach((n) => { if (n.__gu) return; const k = n.dataset.glassUi; if (!api[k] || k === "lens" || k === "toast" || k === "morph") return; let extra = {}; if (n.dataset.glassOpts) { try { extra = JSON.parse(n.dataset.glassOpts); } catch (e) {} }
      n.__gu = api[k](n, Object.assign(n.dataset.glassType ? { type: n.dataset.glassType } : {}, extra)); }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => auto()); else setTimeout(() => auto(), 0);
  api.auto = auto; window.GlassUI = api;
})();
