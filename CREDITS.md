# Credits

Kiln is original work. Its engines (Liquid Glass, mesh gradient, style-from-image) were written for it.
While designing it we studied the following open-source projects. Ideas adapted from them are listed here; no files were copied.

| Project | License | Copyright | What we learned from it |
|---|---|---|---|
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | MIT | Copyright (c) 2026 Emil Kowalski | Motion defaults in `style-from-image/README.md`: the ease-out and ease-in-out curves, press and transition durations, "never ease-in", "never animate from scale(0)" |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | Apache-2.0 | Copyright 2025 Paul Bakaus | The principle that a reference image is a measured contract checked side by side, and that the brief overrides anti-slop rules |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | MIT | Copyright (c) 2026 Leonxlnx | Screenshot-based finish checks with a capped number of rounds |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | MIT | Copyright (c) 2024 Next Level Builder | Persisting design decisions as tokens (CSS variables / JSON) that later steps read |

## Glass types, generator and motion layer

`styles/glass/`, `generator/` and `motion/` were written from scratch in plain JS. No file, function or shader from the projects below is included, so no third-party license text has to ship with Kiln. They are credited for the ideas named.

| Project | Author | License | What we took |
|---|---|---|---|
| [metaory/gradient-gl](https://github.com/metaory/gradient-gl) | metaory | MIT, Copyright (c) 2025 metaory | The idea that one seed stands for a whole set of shader parameters, so a film can be named by a number (`Slices.fromSeed`) |
| [paper-design/shaders](https://github.com/paper-design/shaders) | Paper | Apache-2.0 (checked on `main` and on npm `@paper-design/shaders` 0.0.84) | The set of gradient sources worth offering as one zero-dependency canvas shader (mesh, waves, noise); our GLSL is our own |
| [formkit/auto-animate](https://github.com/formkit/auto-animate) | FormKit Inc. | MIT, Copyright (c) 2022 FormKit Inc. | Watching a parent and animating its children when they are added, removed or moved, with no per-item setup (`Motion.list`) |
| [motiondivision/motion](https://github.com/motiondivision/motion) | Motion B.V. | MIT, Copyright (c) 2024 Motion B.V. | Interruptible springs that keep their velocity, and shared-element layout morphs (`Motion.spring`, `Motion.morph`) |

Approved for use but not used yet: [iyinchao/liquid-glass-studio](https://github.com/iyinchao/liquid-glass-studio) (MIT) and [dashersw/liquid-glass-js](https://github.com/dashersw/liquid-glass-js) (MIT), both for refraction outside Chromium. Kiln still falls back to frosted glass there.

Fonts referenced by the Type module are served by Google Fonts and Fontshare under their own licenses.
