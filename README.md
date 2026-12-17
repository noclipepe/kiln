# Kiln
by [noclipepe](https://github.com/noclipepe) · [Cheat sheet](docs/cheatsheet.html) · [API](API.md)

Give your AI agent a reference image. Get a finished, working UI in that style, with real refracting glass and animated backgrounds.

[![Kiln](assets/hero.jpg)](https://noclipepe.com/kiln/)

**[See it in motion: noclipepe.com/kiln](https://noclipepe.com/kiln/)**

| Ember & Oak | Water on a poster | Animated backgrounds |
| --- | --- | --- |
| ![Ember & Oak, fluted glass landing page](assets/ember.jpg) | ![Music player with liquid glass drops](assets/drops.jpg) | ![Sliced-gradient background films](assets/films.jpg) |

## Install

Choose one personal install. Both paths follow the official skill directories linked below.

**[Claude Code](https://code.claude.com/docs/en/skills)** — invoke with `/kiln`.

```sh
git clone --depth 1 https://github.com/noclipepe/kiln.git "$HOME/.claude/skills/kiln"
```

**[Codex](https://learn.chatgpt.com/docs/build-skills)** — invoke with `$kiln`.

```sh
git clone --depth 1 https://github.com/noclipepe/kiln.git "$HOME/.agents/skills/kiln"
```

**Manual install** — copy the whole extracted folder to `~/.claude/skills/kiln/` or `~/.agents/skills/kiln/`. Put `SKILL.md` directly inside `kiln/`. Start a new session.

Use Node.js 22+ and Chrome or Edge for the build and screenshot tools. Image measurements require Python and Pillow. Video export requires ffmpeg on your PATH.

## Guide

1. **Install** with the command above and start a new session. Kiln loads by itself when you ask for a UI. Call it directly with `/kiln` (Claude Code) or `$kiln` (Codex).
2. **Describe the page in one line**: what it is, what it needs, the mood. Name a glass if you want one (`fluted`, `liquid`, `frosted`, `blocks`, `rain`, `dichroic`, `cathedral`, `bubble`, `lenticular`) or let Kiln choose.
3. **Or attach a reference image** and add a distance: `close` keeps its look, `inspired` keeps a few qualities, `far` keeps one and invents the rest. Kiln never copies the layout.
4. **Add a moving background**: "a sliced gradient background", or "hero background, seed 12, in our brand colours". For video: "export seed 12 as an 8 second MP4 loop".
5. **Open the page in Chrome or Edge.** The glass refracts in Chromium browsers; Safari and Firefox show frosted glass. The agent checks its own screenshots before handing the page back.

## Try it

> Build a warm, calm landing page for Ember & Oak with fluted glass, three coffees with prices and an order button.

> Use the attached image at distance “inspired” to build Hush, a music player with a working scrubber and play button.

> Export seed 12 as a seamless eight-second background loop in MP4 at 1920 × 1080 and 30 fps.

## Parts

| Part | What you get |
| --- | --- |
| Glass | Liquid, fluted, frosted, blocks, rain, dichroic, cathedral, bubble and lenticular |
| Placements | Headers, docks, cards, buttons, sliders, toggles, sheets and more |
| Films | Seeded gradients, custom palettes, looping video export |
| Motion | Entrances, presses, springs, morphs and page transitions |

Real refraction requires Chromium. Other browsers get frosted glass.

Open [the cheat sheet](docs/cheatsheet.html) locally for interactive examples and prompts.

[MIT](LICENSE) · [Third-party credits](CREDITS.md)
