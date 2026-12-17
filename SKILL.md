---
name: kiln
description: Builds or restyles an interface to studio level with tested engines instead of imitations. Use for any front-end you build or are given (landing pages, app screens, players, dashboards), and always when the request names glass (liquid, fluted, frosted, blocks, rain, dichroic, cathedral, bubble, lenticular), glassmorphism, gradient or sliced-gradient backgrounds, premium UI, or gives reference images to take a style from.
---

# Kiln

Read `API.md` as needed. Never read, retype or edit engine source.

## 1. Pick the workflow

**A. New build from a brief** ("a landing page for X", "a player screen"). Decide the content and layout from the product first, on paper: sections, controls, real copy. Then choose one palette, one glass type (the one named, or `liquid`), one type pairing and one background, and build it with Kiln from the start. Build only what the brief asks for.

**B. Restyle a page you are given.** That page is the interface. Keep every control, every piece of information, component types (a dial stays a dial), sizes, behaviour, existing motion and standard data colours (battery, air quality, red/green). Change material, colour, type, depth and motion. Afterwards compare with the original: nothing missing, nothing smaller, nothing broken.

**C. Reference images given.** Read `style-from-image/README.md` and follow it; then sections 2-5 here still apply.

Landing page or app screen:

| | landing page | app screen |
|---|---|---|
| background | a film (`Slices`) in the hero; calmer or plain below | quiet: `MeshGradient`, or a film turned down |
| glass | sticky `GlassUI.header` (Kiln sets position), buttons and cards over media or film | bars, docks, controls, overlays above the content |
| motion | sections enter as they scroll into view (`inView`); hover and press | one signature transition for the main state change |
| density | one idea per section, generous space | everything needed for the task on one screen |

## 2. Parts

| need | use |
|---|---|
| glass in nine types | `Glass.apply(el, { type })` |
| glass components: header, dock, card, button, toggle, segmented, slider, modal, sheet, toast, lens, glass lettering, edge-only, morph | `GlassUI.*` |
| Apple-style liquid glass with adaptive text colour | `LiquidGlass` |
| hero background, cover art, loop video | `Slices.create(el, { seed })` |
| quiet background for dense screens | `MeshGradient.mount(el, { palette })` |
| large fluted-glass picture background | `FlutedGlass.background(el, opts)` |
| enter, exit, press, list, morph, page transition | `Motion.*`; call `Motion.style(name)` first |
| colour, radius and timing shared by all of it | `tokens/tokens.css` (`--kit-*`) |

Script order, every option and a worked example are in `API.md`.

## 3. Glass rules

1. **Glass goes only where something real already passes behind it:** scrolling content, cover art, a photo, video, a chart, or the hero background. Never add shapes, lines, orbs or any object just to give glass something to bend.
2. **Nothing real behind an element? Do not make it refracting glass.** Use a plain surface or `GlassUI.edge` (`edge: true`). Supply your own background.
3. **Over text or fine detail, use the type's frosted mode** (`frosted: true`): text behind clear glass smears. `GlassUI.header` is frosted by default, so a glass header over a scrolling page is fine. Clear glass sits over large, calm shapes only.
4. **Never nest glass in glass.** A pane with controls on it: the pane is an empty glass layer and the content is its sibling on top (worked example in `API.md`).
5. **At most 12 refracting elements on screen at once**; edge-only does not count.
6. **One glass type per page.** One textured layer per area: no second pattern over a film, a waveform or another glass.
7. **Text on glass:** `Glass` does not recolour text. Set it from `--kit-ink` and check ≥4.5:1 at every size against sampled lightest and darkest rendered backdrops (see API.md). `LiquidGlass` adapts text by itself: do not hard-code a colour on it.
8. Animate glass or siblings only, never its wrapper. Do not put `filter`, `opacity` below 1, `mask`, `clip-path` or `overflow: hidden` with a radius on an ancestor of a glass element: the glass would stop seeing the page. Remove any old `backdrop-filter`, border and glow from surfaces you turn into glass.
9. Real refraction needs Chromium. Other browsers get the frosted fallback automatically; do not write your own.

## 4. Background, colour, type

- **Hero and showcase screens: a sliced film** (`Slices`). Try four seeds (reset slicing too, see `API.md`) and pass your own `colors` so it fits the palette. **Mesh is the quiet fallback** for dense screens or when a film would compete with the content. One background engine per page.
- **Behind glass the background is mid-tone with a few large, clear shapes.** Near-black, near-white or flat fields give glass nothing to show: there, follow glass rule 2. Do not brighten or decorate a background for the sake of the glass.
- **Colour:** one hue family plus one accent, taken from the subject. The accent marks the primary action and active state, on 5-10% of the screen. No purple or pink unless asked. Neutrals and shadows are tinted toward the family. Set `--kit-bg`, `--kit-surface`, `--kit-ink`, `--kit-accent` once; components read them.
- **Type:** one pairing from `API.md`. Display face on the headline or main number; UI face elsewhere.
- No decorative objects (orbs, rings, floating discs, ghost words). Icons are inline SVG in one style, never emoji.
- **One file means no network:** `tools/bundle.mjs` inlines scripts, CSS and fonts.

## 5. Craft

- **Share tokens and interaction styles.** On plain sections keep buttons and other controls plain or edge-only. Refract only over real content.
- **Every control answers:** hover, press, drag, focus ring. `GlassUI` and `Motion.press` provide it. Touch targets are 44 px or more.
- For a main state change use `handle.play()`, `Motion.morph` or `Motion.page`. Swap content at the turning point. Never invent a feature for a transition.
- Values change visibly: numbers count, fills glide. Nothing new moves on its own except the background. Reduced motion is respected by the engines; do the same in your own code.
- Depth: one light direction, two or three levels, soft tinted shadows; no coloured glows.

## 6. Finish and check

From the project, replace KILN with the path to this file's directory. Write the main shot first. Run a separate command per shot, repeating for each section ID.

```sh
node "KILN/tools/bundle.mjs" page.html index.html
node "KILN/tools/shot.mjs" index.html top.png wait=1500
node "KILN/tools/shot.mjs" index.html section.png scroll=#id wait=1000
node "KILN/tools/shot.mjs" index.html mobile.png --size=390x844 wait=1500
```

Inspect each image and check for page errors. For transitions capture the middle with `--slow=8`.

Fix before you report:

- [ ] Glass with nothing real behind it, or a shape added only for glass to bend
- [ ] Glass inside glass; more than 12 refracting elements; two glass types; two patterns stacked
- [ ] Clear glass over text or fine detail; text on glass under 4.5:1
- [ ] `backdrop-filter: blur()` with a border standing in for glass
- [ ] A control without hover and press; a default-looking control beside styled ones; a target under 44 px
- [ ] A feature that exists only to show a transition
- [ ] More than one hue family plus accent; purple or pink unasked; decorative objects; emoji icons
- [ ] Overlap or overflow at 390 px; page errors; the bundle still loads something from the network
- [ ] Restyle only: a control, value or behaviour of the original is missing, smaller or changed

Report what you built, what you checked and how, and what you did not check.
