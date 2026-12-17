# Kiln API

Every function, option and default. Look things up here; you never need to read the source. Rules for when to use what are in `SKILL.md`.

## Setup

KILN means the directory containing SKILL.md. Replace KILN in shell commands with its absolute path or a path relative to your working directory. In HTML use the path from the source HTML file to KILN, with forward slashes. For example, two directories below Kiln, use `../../tokens/tokens.css`.

```html
<link rel="stylesheet" href="KILN/tokens/tokens.css">
<script src="KILN/styles/liquid-glass/liquid-glass.js"></script>   <!-- required by glass.js: the lens every type is built on -->
<script src="KILN/styles/glass/glass.js"></script>                 <!-- Glass: the nine types -->
<script src="KILN/motion/motion.js"></script>                      <!-- Motion -->
<script src="KILN/styles/glass/placements.js"></script>            <!-- GlassUI: dock, header, controls... (after glass.js and motion.js) -->
<script src="KILN/generator/slices.js"></script>                   <!-- Slices: background films -->
```

Include only what the page uses, in this order. Optional: `styles/fluted-glass/fluted-glass.js` (FlutedGlass), `modules/gradients/mesh-gradient.js` (MeshGradient). Put the scripts at the end of `<body>` and your own script after them. Finish with `node "KILN/tools/bundle.mjs" page.html index.html`: one file, fonts included, no network needed.

All Kiln CSS sits in the cascade layer `kit`, so any style you write outside a layer wins over it, whatever the order or selector.

## Tokens (`tokens/tokens.css`)

Set these once on `:root` (or on a section). Every component reads them.

| token | default | used for |
|---|---|---|
| `--kit-bg` `--kit-surface` | `#0d1016` `#161a22` | page and plain surfaces |
| `--kit-ink` `--kit-ink-2` | `#f3f1ec` and 62% of it | text; slider thumb, toggle knob |
| `--kit-line` | 14% ink | hairlines |
| `--kit-accent` | `#ff6a3d` | the one accent: slider fill, toggle on, focus ring |
| `--kit-r-s` `-m` `-l` `-pill` | 10 / 18 / 28 / 999 px | radius scale |
| `--kit-t-fast` `--kit-t` `--kit-t-slow` `--kit-stagger` `--kit-ease` | 140 / 320 / 620 / 28 ms | timing; `Motion.style()` rewrites these |

## Glass: `Glass.apply(el, opts)` → handle

`el` is an element or selector. In markup: `<div data-glass-type="fluted" data-glass-opts='{"pitch":14}'>`. The element keeps its own size, radius and content; Kiln adds the glass behind the content.

Handle: `set(opts)` (changes options; `amount`, `hue`, `shift`, `speed` are cheap enough for every frame), `play(seconds = 0.7, at = 0.42, fn)` (plays the type's transition and calls `fn` at its turning point: change the content there), `destroy()`.

Options for every type:

{{GLASS_COMMON}}
Outside Chromium every type becomes frosted glass; ribs, block joints, ridges and dichroic colour still show.

{{GLASS_TYPES}}
## Placements: `GlassUI.*`

Every function takes an element or selector plus options, accepts every Glass option above (most usefully `type`), and returns an object with `node` and `glass` (the Glass handle). In markup: `data-glass-ui="dock" data-glass-type="fluted"`.

| call | markup you write | options | returns / events |
|---|---|---|---|
| `GlassUI.dock(nav, o)` | `<nav><button aria-current="true">Home</button><button>…</button></nav>` | `onChange(index, button)` | `select(i, silent)`, `index`. Event `change`, `detail.index`. Arrow keys work. |
| `GlassUI.segmented(el, o)` | `<div><button aria-pressed="true">Day</button><button>…</button></div>` | `onChange(index, button)` | same as dock |
| `GlassUI.header(el, o)` | `<header>…</header>` first in the page. Kiln makes it sticky. Leave `position` unset. | `after` (px scrolled before it turns to glass, 8), `scroller` (element, default window), `frosted` (true) | turns to frosted glass of the chosen `type` when content scrolls under it |
| `GlassUI.lens(o)` | none: it creates the lens | `size` (150), `within` (element: the lens only shows while the pointer is inside it), `parent` | `moveTo(x, y)`, `destroy()` |
| `GlassUI.card(el, o)` | `<div>…</div>` placed over a photo, video or film | – | – |
| `GlassUI.button(el, o)` | `<button>` or `<a>` | – | springy press |
| `GlassUI.toggle(el, o)` | `<button aria-checked="true" aria-label="…">` | `onChange(on)`, `on` (colour when on), `thumb` (knob colour) | `set(bool, silent)`, `value`. Event `change`, `detail.value` (boolean). Space and Enter work. |
| `GlassUI.slider(el, o)` | `<div aria-label="…">` with a width | `value` (0..1, default 0.5), `onInput(v)`, `onChange(v)`, `fill` (fill colour), `thumb` (thumb colour) | `set(v, silent, snap)`, `value`; also `el.value`. Events `input` (while moving) and `change` (on release), `detail.value` 0..1. Arrow keys work. 44 px tall. |
| `GlassUI.modal(el, o)` / `GlassUI.sheet(el, o)` | `<div>…</div>` anywhere in `<body>` | – | `open(fromElement?)` (grows out of that element), `close()`. Escape and a click outside close it. |
| `GlassUI.toast(text, o)` | none | `duration` ms (2600) | – |
| `GlassUI.type(el, o)` | a heading with a set width and height, e.g. `<div style="height:240px;font-weight:900">HUSH</div>` | Glass options, or `LiquidGlass.raw` options for the default liquid letters | the text becomes glass letters fitted to the box; the element gets an `aria-label` |
| `GlassUI.edge(el, o)` | any element | – | rim and highlight only. Supply the background yourself. |
| `GlassUI.morph(button, menu, o)` | `<button>More</button><div><button>…</button>…</div>` inside one positioned parent | `up` (open upward) | `show()`, `hide()`, `open`. The button's body flows into the menu and back. |

Colours come from the tokens: thumb and knob use `--kit-ink`, slider fill and toggle-on use `--kit-accent`. Override per control with the `thumb` / `fill` / `on` options.

On a plain section, style buttons with shared tokens and `Motion.press`. Use a plain fill or add `GlassUI.edge`. Reserve refracting buttons for real content behind them.

### Text on glass

Keep **at least 4.5:1 at every size**. Scroll across light and dark content and capture several film frames. Temporarily hide just the lettering without changing the glass or layout. Sample the rendered background under the label with an eyedropper, including bright ribs and shadows. Use a WCAG contrast checker with the actual text colour and each sampled colour. Check the lowest ratio, including any intermediate tones close to the ink. If it fails, adjust ink or backing and retest. For adaptive LiquidGlass check each ink state.

### Worked example: controls on a glass pane, without nesting glass

A glass element inside another glass element sees only its parent and has nothing to bend. So the pane is an empty glass layer, and the content is its **sibling**, stacked on top of it. Controls in that content layer are glass in their own right.

```html
<div class="player">                         <!-- position:relative; no glass, no overflow:hidden -->
  <div class="pane"></div>                   <!-- the glass: position:absolute; inset:0; border-radius:28px -->
  <div class="content">                      <!-- position:relative; padding:24px -->
    <h3>Episode 41</h3>
    <div id="scrub" aria-label="Position"></div>
    <button id="play" aria-label="Play" style="min-width:44px;min-height:44px">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
        <path d="M6 3v18l15-9z"/>
      </svg>
    </button>
  </div>
</div>
<script>
  const pane = Glass.apply(".pane", { type: "cathedral" });
  GlassUI.slider("#scrub", { type: "cathedral", value: 0.3 }).node.addEventListener("input", (e) => seek(e.detail.value));
  GlassUI.button("#play", { type: "cathedral" });
</script>
```

If the page has nothing real behind the player (no cover art, photo, video or hero film), make the pane `GlassUI.edge(".pane")` or a plain surface and keep glass for the controls that do have something behind them.

## Liquid Glass: `LiquidGlass`

Apple-style liquid glass with adaptive ink (text on it turns light or dark by itself). Use it instead of `Glass` when the brief asks for the Apple / iOS look. Markup is picked up on load; call `LiquidGlass.auto()` after adding elements.

| markup | JS | what you get |
|---|---|---|
| `<div data-glass>` | `LiquidGlass.apply(el, opts)` | regular glass, for panels and anything with text |
| `<button data-glass="clear">` | `apply(el, { preset: "clear" })` | clear glass, for round buttons and chips |
| `<div data-glass="lens">` | `apply(el, { preset: "lens" })` | round magnifying lens |
| `<span data-glass-toggle="on">` | `LiquidGlass.toggle(el, { on })` | switch. Event `change`, `detail.on`. Handle: `on`, `set(bool, silent)` |
| `<div data-glass-slider="0.4">` | `LiquidGlass.slider(el, { value })` | slider. Events `input`, `change`, `detail.value`. Handle: `value`, `dragging`, `set(v, silent)` |
| `<nav data-glass-tabs><button>…</button></nav>` | `LiquidGlass.tabs(el, { index })` | tab bar with a droplet. Event `change`, `detail.index`. Handle: `index`, `select(i, silent)` |
| `data-glass-drag` | `LiquidGlass.draggable(el)` | spring drag inside the window |
| `data-glass-press` | `LiquidGlass.press(el)` | jelly press on a non-button |

Options (as JSON in the attribute, or as `opts`), with the default of each preset; also `tint` (any CSS colour for the glass body) and `press`:

{{PRESETS}}
CSS variables: `--lg-ink` (light ink, default `#fff`), `--lg-ink-dark`, `--lg-accent` (slider fill, active tab), `--lg-toggle-on`, `--lg-tint`, `--lg-shadow`, `--lg-rim` (0..1). These built-in toggle, slider and tabs may sit inside a Liquid Glass panel.

### Plain lens: `LiquidGlass.raw(el, opts)` → `{ node, set(opts), rebuild(), destroy() }`

Only the optics, in any shape, with no styling. `set({ amount })` (0..1.6) is cheap; other options rebuild the lens. Children stay ordinary page content. Example: `LiquidGlass.raw("#drop", { shape: { circles: [[.4,.5,.3],[.65,.5,.22]] } })`.

{{RAW}}
## Fluted background: `FlutedGlass`

`FlutedGlass.background(el, opts)` → `{ set(opts), pause(), resume(), destroy() }`. A WebGL fluted-glass picture of soft colour shapes (or an image) that fills `el`; works in every browser. Every option can be set live. Example: `FlutedGlass.background("#hero", { colors: ["#12060a", "#e8452c", "#1f6fe0"], flutes: 22 })`.

{{FLUTED_BG}}
`FlutedGlass.small(el, opts)` → `{ canvas, set(opts), destroy() }`. The same flutes at component size (a slider track, a row marker), drawn on a light 2D canvas behind the element's content. Example: `FlutedGlass.small("#track", { colors, value: 0.4 })`.

{{FLUTED_SMALL}}
`FlutedGlass.apply(el, opts)` or `<div data-fluted>` → `{ set(opts), destroy() }`. An older fluted pane over the live page; prefer `Glass.apply(el, { type: "fluted" })`.

{{FLUTED_PANE}}
## Background films: `Slices`

`Slices.create(el, opts)` → `{ canvas, options, set(opts), frame(i, n), pause(), resume(), record({ loops }), destroy() }`. An animated, seamlessly looping sliced gradient that fills `el` (put content in siblings above it). Any number of films can run on a page. Examples: `Slices.create("#hero", { seed: 12 })`, `Slices.create("#hero", { seed: 12, colors: ["#1d0f0a", "#f4b46a", "#c9421f"] })` (a seed's structure in your colours).

{{SLICES}}
- `Slices.fromSeed(n)` → the options a seed stands for. `Slices.match(imgOrVideo)` → options closest to a reference picture.
### Try 4 seeds

On a live film pass the new preset, including its `slicing`, then reapply any custom colours. To change only the seed and slicing use `film.set({ seed, slicing: Slices.fromSeed(seed).slicing })`.

```js
// Run once in place of the usual film setup. Call tryNext() to advance.
const colors = ["#1d0f0a", "#f4b46a", "#c9421f"];
const seeds = [3, 7, 12, 19];
const film = Slices.create("#hero", { seed: seeds[0], colors });
let index = 0;
function tryNext() {
  index = (index + 1) % seeds.length;
  const seed = seeds[index];
  film.set({ ...Slices.fromSeed(seed), seed, colors });
}
```

- Palettes: {{SLICE_PALETTES}}.
- A quiet film: low `zoom` (2-2.5), low `shade` (0.3), long `period` (14+), two or three close colours.
- Standalone player: `KILN/generator/slices.html?seed=7`. Loop video: `node "KILN/generator/render.mjs" out.mp4 seed=7 seconds=8 fps=30 size=1920x1080` (needs ffmpeg).

## Quiet background: `MeshGradient`

`MeshGradient.mount(el, opts)` → `{ set(opts), pause(), resume(), destroy(), canvas }`. A soft, slow mesh gradient for dense screens (dashboards, settings) where a film would compete with the content. Example: `MeshGradient.mount("#bg", { palette: "midnight" })`.

| option | default | meaning |
|---|---|---|
| `palette` | `"lagoon"` | one of: {{MESH_PALETTES}} |
| `colors` | – | your own 3-6 hex colours: base, family from dark to light, accent last |
| `accent` | `0` | how much of the accent colour enters the mesh |
| `speed` | `1` | 0 still, 2 lively |
| `scale` | `1` | 0.6 huge shapes, 1.6 busy |
| `warp` | `1` | 0 round fields, 2 ink swirls |
| `folds` | `0.25` | silk light and shade |
| `grain` | `0.02` | film grain |
| `interactive` | `true` | colours lean toward the pointer |
| `seed` | `1` | another composition |

## Motion: `Motion`

| call | what it does |
|---|---|
| `Motion.style(name)` | tunes everything below to a material and rewrites the timing tokens. Call it once, first. |
| `Motion.enter(els, { stagger, delay, duration, inView })` → Promise | elements arrive one after another. `inView: true`: each waits, hidden, until it scrolls into view (landing-page sections) |
| `Motion.exit(els, { remove })` → Promise | elements leave; `remove: true` deletes them after |
| `Motion.press(els, { depth, lift })` / `Motion.hover(els)` | springy press and hover lift; can be interrupted |
| `Motion.list(parent)` | from then on, children animate when added, removed or reordered |
| `Motion.morph(from, to)` / `Motion.morph.back(from, to)` → Promise | `to` grows out of `from` (a row becomes a card) and shrinks back |
| `Motion.page(changeFn, { scope })` → Promise | runs `changeFn` (which swaps the DOM) as a page transition |
| `Motion.spring(from, to, fn, { key, stiffness, damping })` → Promise | the spring itself; the same `key` continues from the current value and speed |

Markup: `data-motion-enter` (on load), `data-motion-enter="view"` (when scrolled into view), `data-motion-press`, `data-motion-list`. Never animate a wrapper around glass. A fading ancestor blocks the backdrop. Animate the glass itself or its siblings. Reduced motion is respected everywhere.

{{MOTION}}
## Type

Pick one pairing by the mood of the product; put its `<link>` in `<head>` and use the two families (display on the headline or main number, UI face everywhere else). **`bundle.mjs` downloads the fonts and inlines them into the single file**, so the result needs no network. If you cannot run the bundler, or it prints "STILL LOADED FROM THE NETWORK", use a system stack instead.

Google: `<link href="https://fonts.googleapis.com/css2?family=FAMILIES&display=swap" rel="stylesheet">`. Fontshare: one `<link href="https://api.fontshare.com/v2/css?f[]=FAMILY&display=swap" rel="stylesheet">` per family.

| # | display + UI | mood | source and FAMILIES |
|---|---|---|---|
| 1 | Instrument Serif + Geist | calm, editorial, expensive | Google `Instrument+Serif:ital@0;1&family=Geist:wght@400;500;600;700` |
| 2 | Fraunces + Inter Tight | warm, soft, human | Google `Fraunces:opsz,wght@9..144,400..700&family=Inter+Tight:wght@400;500;600;700` |
| 3 | Clash Display + Satoshi | confident, modern product | Fontshare `clash-display@500,600,700` and `satoshi@400,500,700` |
| 4 | Bricolage Grotesque + Instrument Sans | lively, friendly | Google `Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Instrument+Sans:wght@400;500;600;700` |
| 5 | Syne + DM Sans | artistic, wide, bold | Google `Syne:wght@500;600;700;800&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700` |
| 6 | Unbounded + Manrope | futuristic, rounded, loud | Google `Unbounded:wght@400;500;700&family=Manrope:wght@400;500;600;700` |
| 7 | General Sans (two weights) | neutral, precise, quiet luxury | Fontshare `general-sans@400,500,600,700` |
| 8 | Cabinet Grotesk + Switzer | sharp, Swiss, graphic | Fontshare `cabinet-grotesk@500,700,800` and `switzer@400,500,600` |
| 9 | Space Grotesk + JetBrains Mono | technical, instrument-like | Google `Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500` |
| 10 | Outfit + Figtree | clean, geometric, light | Google `Outfit:wght@300;400;500;600;700&family=Figtree:wght@400;500;600;700` |

System stacks (nothing to load): sans `"Segoe UI Variable Display", "SF Pro Display", system-ui, sans-serif`; serif `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`; mono `ui-monospace, "Cascadia Mono", "SF Mono", Consolas, monospace`; rounded `ui-rounded, "SF Pro Rounded", system-ui, sans-serif`.

Settings: display type has tight tracking (-0.02 to -0.04em), line-height 1.0-1.1; text is 15-17 px at line-height 1.45-1.6. Ink is a tinted off-white or off-black (`--kit-ink`), never pure `#fff`. At most two families and two expressive touches (an accent word, a gradient number); every text 4.5:1 (3:1 from 28 px only off glass).

## Tools (Node 22+, Chrome or Edge installed)

- `node "KILN/tools/shot.mjs" page.html out.png [steps…] [--size=1440x900] [--slow=N]`: screenshot after running steps in order. Prints page errors. Steps: `wait=ms` `scroll=#section|pixels|bottom` `click=sel` `hover=sel` `down=sel` `up` `drag=sel:0.2:0.7` `eval=js` `shot=file.png` `frames=name:count:everyMs`. `--slow=8` slows the page's clock eight times so the middle of a transition can be caught.
- `drag=sel:0.2:0.7` moves horizontally from 20% to 70% of the selected element's bounding box width, measured from its left edge at mid-height.
- The positional PNG captures the final state. An inline `shot=` writes immediately, before the final output. For checks, save the main view first and run each additional screenshot separately.

```sh
node "KILN/tools/shot.mjs" index.html top.png wait=1500
node "KILN/tools/shot.mjs" index.html detail.png scroll=#detail wait=1000
node "KILN/tools/shot.mjs" index.html mobile.png --size=390x844 wait=1500
node "KILN/tools/shot.mjs" index.html mid.png --slow=8 click=#next wait=300
```

- `node "KILN/tools/bundle.mjs" page.html index.html`: inlines Kiln's scripts and CSS and the page's web fonts into one file that needs no network. It names anything still loaded remotely.
- `node "KILN/tools/api.mjs"`: regenerates this file from the code.
- `python "KILN/style-from-image/extract.py" image.png`: palette and measurements from a reference image (needs Pillow).
