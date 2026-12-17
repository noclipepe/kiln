#!/usr/bin/env node
// Render one seamless loop of a Slices film to mp4 or webm, frame by frame (exact, not screen-recorded).
//   node generator/render.mjs out.mp4 seed=7 [seconds=8] [fps=30] [size=1920x1080] [any Slices option: source=waves slicing=rings ...]
// Needs Node 22+, Chrome or Edge, and ffmpeg on the PATH. Uses tools/shot.mjs.
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), [out, ...rest] = process.argv.slice(2);
if (!out) { console.error("usage: node render.mjs out.mp4 seed=7 [seconds=8] [fps=30] [size=1920x1080] [source= slicing= behaviors=a,b palette= count=]"); process.exit(1); }
const a = Object.fromEntries(rest.map((s) => s.split("="))), seconds = +(a.seconds || 8), fps = +(a.fps || 30), size = a.size || "1920x1080", n = Math.round(seconds * fps);
delete a.seconds; delete a.fps; delete a.size; a.period = seconds; a.ui = 0; a.pixelRatio = 1;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "slices-")), page = path.join(here, "slices.html") + "?" + new URLSearchParams(a).toString(), CH = 100;
for (let s = 0; s < n; s += CH) { // in chunks, to stay under the command-line length limit
  const steps = ["wait=400"]; for (let i = s; i < Math.min(n, s + CH); i++) steps.push(`eval=S.frame(${i},${n})`, "shot=" + path.join(dir, "f" + String(i).padStart(5, "0") + ".png"));
  const r = spawnSync(process.execPath, [path.join(here, "..", "tools", "shot.mjs"), page, path.join(dir, "last.png"), "--size=" + size, ...steps], { stdio: ["ignore", "ignore", "inherit"] });
  if (r.status) process.exit(r.status); process.stdout.write(`\r${Math.min(n, s + CH)}/${n} frames`); }
const codec = out.endsWith(".webm") ? ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "24"] : ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-movflags", "+faststart"];
const f = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(dir, "f%05d.png"), ...codec, out], { stdio: "inherit" });
fs.rmSync(dir, { recursive: true, force: true }); console.log(f.status ? "\nffmpeg failed" : `\nwrote ${out} (${seconds}s loop, ${n} frames)`); process.exit(f.status || 0);
