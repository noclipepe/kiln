# Style from references

Replace KILN in commands with the path to the Kiln installation.

The user gives one to three images and a brief. You design the brief **inspired by** the images. Inspiration is not reproduction: the result must not read as "the same thing, repackaged".

The method: turn each reference into **abstract qualities**, choose a **distance**, keep only as many qualities as the distance allows, and deliberately make everything else new.

## 1. Read each reference as qualities, not features

Look at the image (read it as an image). Then describe it **only** in these eight qualities. No concrete features: not "blue background", "dots", "red accent", "glass tiles", "vertical stripes", and no names of brands, products or styles.

| Quality | What to say | Scale to place it on |
|---|---|---|
| **Temperature** | how warm or cold it feels | cold … neutral … warm … hot |
| **Density** | how much is going on per area | sparse … airy … even … packed |
| **Rhythm** | how elements repeat and how regular the beat is | none … loose … steady … strict; fast or slow; one direction or many |
| **Contrast** | how far light and dark, and loud and quiet, are apart | soft … medium … hard; where the extremes sit |
| **Material character** | what the surfaces would feel like, in physical words | e.g. "hard and cold with soft light inside", "dry and matte", "wet and thick" (the feel, not the material's name) |
| **Light** | where light comes from and what it does | flat / from behind / from inside / raking; diffuse or sharp; stable or shifting |
| **Mood** | three adjectives a person would use about a place or a piece of music | not "modern, clean, sleek" |
| **Type character** | what letters on it would be like | voice: quiet / assertive / technical / warm / strange; build: narrow or wide, light or heavy, mechanical or drawn |

Test for each line: could it describe something with a completely different look? If a line only fits this exact image, it is still a feature. Rewrite it.

`python "KILN/style-from-image/extract.py" <image> --out <folder>` (needs Pillow) gives numbers to support temperature, contrast, density and colorfulness (`stats` in `measured.json`), and the exact colors. The colors are needed only at distance **close**.

## 2. Choose the distance

Use what the brief says; if it says nothing, **inspired**.

| Distance | Keep | Change | Use when |
|---|---|---|---|
| **close** | most of the qualities, and the reference's actual palette and material | layout and content: never rebuild the reference's composition or widgets | "in the style of", "match this", brand work |
| **inspired** (default) | **2 or 3 qualities**, the ones that carry the reference | **everything else, on purpose:** palette, material, type, shapes | "inspired by", "something like this", or nothing said |
| **far** | **1 quality** | everything else, **plus one unexpected second source** that the reference has nothing to do with: a Swiss poster, an editorial magazine spread, industrial hardware, packaging, a transit map, a lab instrument, a ceramic glaze, a ledger | "take this somewhere new", "surprise me" |

For **inspired** and **far**, changing is as deliberate as keeping:

- **Palette:** do not use the reference's hues. Keep only what a kept quality implies (if Temperature is kept, stay as warm or as cold; if Contrast is kept, keep the distance between light and dark), and choose the hues fresh.
- **Material:** if the reference's material is the thing everyone would recognise (its name would be the first word a person says), you do **not** reproduce it at these distances. Translate the kept quality into another material or into no material at all: find your own translation from the product (how would this quality show up in sound, in a list, in a control?). Also change orientation and where the main masses sit: direction and composition are recognisable too. The second source's natural colors do not bring the reference's hues back in.
- **Type and shape:** choose them from the product and the second source, not from the reference.
- **Second source (far):** name it, say which two or three qualities you take from *it*, and let it decide structure and type.

With two or three references: read each as qualities, then choose kept qualities across them (at most 3 in total for inspired, 1 or 2 for far), not a feature from each.

## 3. Decide

Write this into `style.json` under `idea` before designing. If an answer reads like a mood ("sleek and immersive"), it is not decided.

- **qualities:** the eight lines per reference.
- **distance**
- **kept:** which qualities, and for each, the concrete form it takes *in this product* (where it does its work: the hero, the main control, a transition. Not wallpaper).
- **changed:** palette, material, type, shape: what each is now and where it comes from (the product, the second source, your own decision).
- **second source** (far): what, and what it contributes.
- **reaction:** how the style responds to this product's content (music level moves X; the track changes Y).
- **own:** one element that exists in no reference.

## 4. Write the style

The example shows the format only. Do not reuse its ideas.

```json
{
  "sources": ["ref.jpg"],
  "idea": {
    "qualities": { "ref.jpg": { "temperature": "hot core, cold edge", "density": "even", "rhythm": "strict, fast, one direction", "contrast": "hard", "material": "hard and cold with soft light inside", "light": "from behind, shifting", "mood": ["nocturnal", "humming", "tense"], "type": "assertive, wide, mechanical" } },
    "distance": "inspired",
    "kept": { "rhythm": "the track list is set as strict narrow columns; the seek bar is a row of equal bars", "light": "the cover is lit from behind and its light spills onto the controls" },
    "changed": { "palette": "bone and ink with one acid green, from the product's lo-fi genre", "material": "matte paper, no glass", "type": "a narrow grotesque, from concert posters", "shape": "square, hairline rules" },
    "second_source": null,
    "reaction": "column heights follow the audio level",
    "own": "the playhead is a gap that travels through the columns"
  },
  "color": { "scheme": "light", "roles": { "bg": "#ece8df", "surface": "#e2ddd2", "ink": "#16171a", "accent": "#b7f000", "on-accent": "#16171a" } },
  "material": { "kind": "matte paper", "recipe": "flat fills, 3% grain, 1px ink rules, no shadows" },
  "shape": { "radius": "0-2px" },
  "type": { "pairing": 8 },
  "motion": { "feel": "mechanical" }
}
```

Roles must pass contrast: ink on background and surfaces 4.5:1, accent fills 3:1 against the surface they sit on (an accent that only reaches 3:1 is for fills and marks, not small text). At distance close, start from `proposed_roles` in `measured.json` and correct them by looking; if the image has a frame, a device or a backdrop around the part that matters, crop first.

### Translating what you saw

**Material → how to build it**

| Material | Build |
|---|---|
| paper and ink, print | flat fills, no shadows or one hard offset shadow, 1px lines in ink, grain overlay 2-5% (`MeshGradient.grainCSS()` or an SVG `feTurbulence` layer), slight off-white |
| matte flat | flat fills, large radii or none, depth from color steps only (bg → surface → surface-2) |
| liquid glass (clear, rounded, refracting at the rim) | `Glass` type `liquid` or `LiquidGlass` (see `API.md`), over real content or a background film in the image's colours |
| fluted / reeded / ribbed glass (vertical bands, shapes broken into shifted slices) | `FlutedGlass.background` with the image's colours as `colors` for a large surface, `Glass` type `fluted` for panes over content (see `API.md`). Never stripes over a blur |
| paint, brushwork, hand-made media | draw it: short strokes along a flow field on a canvas, each with a light and a dark side, in the measured colors; rough edges with an SVG turbulence displacement. Keep text on calm, solid masses |
| chrome, metal | multi-stop linear gradients with hard stops, thin bright edge highlights, dark reflections; mono or cool palette |
| soft plastic, clay | large radii, two soft shadows (light top-left, dark bottom-right), low contrast between surface and bg |
| neon, emissive | near-black bg, saturated ink, glow only on the few lit elements (`drop-shadow` in the element's own color), thin lines |
| photographic | the image (or crops of it) as real content with scrims; UI in one neutral plus one color taken from the photo |
| dot-matrix, LCD | monospace or dot font, one ink color, a dot grid pattern, hard on/off states, no gradients |
| grainy gradient | `MeshGradient` (see `API.md`) with `colors` from `mesh_colors`, `grain` 0.04-0.08 |

**Type direction → pairing** (numbers are the pairings in `API.md`, "Type")

| You saw | Use |
|---|---|
| elegant serif, editorial, art, calm | 1 (Instrument Serif + Geist) or 2 (Fraunces + Inter Tight) |
| bold confident grotesque, product | 3 (Clash Display + Satoshi) or 8 (Cabinet Grotesk + Switzer) |
| quirky, hand-made, lively | 4 (Bricolage Grotesque + Instrument Sans) |
| wide, artistic, fashion, record sleeve | 5 (Syne + DM Sans) |
| futuristic, rounded, techno | 6 (Unbounded + Manrope) |
| neutral, precise, Swiss | 7 (General Sans) |
| technical, instrument, code | 9 (Space Grotesk + JetBrains Mono) |
| light, geometric, airy | 10 (Outfit + Figtree) |

Match weight, case and tracking to the lettering in the image when it has any: all-caps wide-tracked titles stay all-caps and wide-tracked.

**Motion feel → values**

Defaults for anything not listed: enter and move with `cubic-bezier(0.23,1,0.32,1)` (ease-out), on-screen moves `cubic-bezier(0.77,0,0.175,1)`; never `ease-in`; press feedback 100-160ms; UI transitions under 300ms; never animate from `scale(0)` (start at .95 plus opacity).

| Feel | Press | Movement | Ambient |
|---|---|---|---|
| still, print-like | scale .98, 80ms, no overshoot | 180ms `cubic-bezier(.2,.8,.2,1)` | none |
| mechanical, crisp | scale .96, 70ms | 140ms `cubic-bezier(.3,0,0,1)`, or stepped | none, or a ticking indicator |
| calm, drifting | scale .97, 120ms | 420ms `cubic-bezier(.22,1,.36,1)` | slow background drift, 40-60s loops |
| soft, bouncy | scale .92, spring back | spring: stiffness 260, damping 18 (or `cubic-bezier(.2,1.5,.4,1)` 380ms) | gentle float on one element |
| liquid | glass engine defaults | glass engine springs | slow mesh |
| energetic, loud | scale .9, fast spring | 220ms with overshoot | beat-synced pulse where the product has a beat |

**Shape:** take radii from the image. Sharp print → 0-4px. Soft product shots → 16-28px. Pills and bubbles → 999px. Organic or hand-drawn → uneven radii or an SVG shape, used on one or two elements.

**Signature (distance close only):** one device from the image may be carried over, redrawn in code, as a structural element. At inspired and far the reference's signature device is exactly what must not appear.

## 5. Design from it

1. Build the interface for the brief the way a good product designer would: complete, usable, every control at a practical size (touch targets 44px or more), text 4.5:1. **Usability rules do not bend for style.** The layout comes from the product, never from a reference.
2. Apply `style.json` everywhere. No leftover defaults.
3. `style.json` decides colour, material and type. If the style uses no glass, the glass rules in `SKILL.md` do not apply; its other sections (background, colour, craft, finish and check) do.
4. Then do "Craft" in `SKILL.md` in full: the style runs through every component, an existing main state change gets one signature transition, and hover / press / drag feel like the material. A styled hero beside default controls is not a finished result.
5. Never show or redraw a reference's picture, logo, lettering or brand. (Only if the user says an image *is* the content, such as "this is the album cover", is it shown.)

## 6. Recognizability check

Put the reference and your screen side by side and imagine a person who knows the reference well.

- **They should feel the connection.** Ask: which of the kept qualities can I point at on the screen? If none is visible, you went too far or kept it only in words.
- **They must not be able to name the source at a glance** (inspired and far). Ask: what is the first word they would say about my screen? If it is the reference's name, its brand, or the name of its material or signature device, **change more**: replace that element with another translation of the same quality, and look again. Repeat until the first word is something else.
- close: they may name the source, but the layout and content must be yours.

Then the rest:

- [ ] Qualities were written without features; `kept` has the right count for the distance
- [ ] inspired / far: palette, material, type and shape all differ from the reference; far: the second source is clearly present
- [ ] No reference layout, widget set, picture or lettering
- [ ] The reaction is built and visible in normal use; the `own` element is there
- [ ] The check list in `SKILL.md` passes
- [ ] Usability: every control present and full size, 44px targets, contrast passes
- [ ] Cover the reference: is the screen a good, distinctive screen by itself?
