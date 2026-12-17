#!/usr/bin/env python3
"""Style from image: measure what a model cannot reliably eyeball.

  python extract.py <image> [--out DIR] [--k 8]

Writes into DIR (default: next to the image, "<name>.style/"):
  measured.json  palette with shares, color statistics, texture statistics, proposed roles with contrast
  swatches.png   the image next to its palette and the proposed roles, for a visual check
  tokens.css     CSS variables for the proposed roles (edit after you have looked at the image)

Needs Pillow (pip install pillow). No other dependencies.
"""
import sys, os, json, math, random, argparse
from PIL import Image, ImageDraw, ImageFilter, ImageOps

# ---------- color math (sRGB <-> OKLab / OKLCH) ----------
def lin(c):
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def unlin(c):
    c = max(0.0, min(1.0, c))
    return round(255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055))
def to_oklab(rgb):
    r, g, b = (lin(v) for v in rgb)
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)
def from_oklab(lab):
    L, a, b = lab
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return (unlin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
            unlin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
            unlin(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s))
def lch(lab):
    L, a, b = lab
    return L, math.hypot(a, b), (math.degrees(math.atan2(b, a)) + 360) % 360
def from_lch(L, C, h):
    return from_oklab((L, C * math.cos(math.radians(h)), C * math.sin(math.radians(h))))
def hexs(rgb): return "#%02x%02x%02x" % tuple(rgb)
def rel_lum(rgb): return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
def contrast(a, b):
    la, lb = rel_lum(a), rel_lum(b)
    return round((max(la, lb) + 0.05) / (min(la, lb) + 0.05), 2)
def hue_name(L, C, h):
    if C < 0.025: return "white" if L > 0.93 else "black" if L < 0.2 else "grey"
    names = [(20, "red"), (50, "orange"), (75, "amber"), (105, "yellow"), (135, "lime"), (165, "green"), (200, "teal"),
             (235, "cyan"), (265, "blue"), (290, "indigo"), (320, "violet"), (345, "magenta"), (360, "red")]
    n = next(nm for lim, nm in names if h < lim)
    if n in ("orange", "amber", "red") and L < 0.5 and C < 0.11: n = "brown"
    tone = "pale " if L > 0.85 else "light " if L > 0.72 else "deep " if L < 0.42 else ""
    return (("muted " if C < 0.06 else "") + tone + n).strip()
def hue_dist(a, b): return min(abs(a - b), 360 - abs(a - b))

# ---------- k-means in OKLab ----------
def kmeans(pts, k, iters=16, seed=7):
    rnd = random.Random(seed)
    cents = [rnd.choice(pts)]
    while len(cents) < k:  # k-means++
        d = [min((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2 for c in cents) for p in pts]
        t = rnd.random() * sum(d); acc = 0
        for p, w in zip(pts, d):
            acc += w
            if acc >= t: cents.append(p); break
        else: cents.append(rnd.choice(pts))
    for _ in range(iters):
        sums = [[0, 0, 0, 0] for _ in cents]
        for p in pts:
            j = min(range(len(cents)), key=lambda i: (p[0] - cents[i][0]) ** 2 + (p[1] - cents[i][1]) ** 2 + (p[2] - cents[i][2]) ** 2)
            s = sums[j]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3] += 1
        cents = [(s[0] / s[3], s[1] / s[3], s[2] / s[3]) if s[3] else c for s, c in zip(sums, cents)]
    return [(c, s[3] / len(pts)) for c, s in zip(cents, sums) if s[3]]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("image"); ap.add_argument("--out"); ap.add_argument("--k", type=int, default=8)
    a = ap.parse_args()
    src = ImageOps.exif_transpose(Image.open(a.image)).convert("RGB")
    out = a.out or os.path.splitext(a.image)[0] + ".style"
    os.makedirs(out, exist_ok=True)
    W, H = src.size
    small = src.resize((64, max(8, round(64 * H / W))), Image.LANCZOS) if W >= H else src.resize((max(8, round(64 * W / H)), 64), Image.LANCZOS)
    px = list(small.get_flattened_data() if hasattr(small, "get_flattened_data") else small.getdata()); labs = [to_oklab(p) for p in px]

    # palette: cluster, then merge clusters that look the same
    cl = sorted(kmeans(labs, a.k), key=lambda c: -c[1])
    merged = []
    for c, w in cl:
        for m in merged:
            if math.dist(c, m[0]) < 0.045:
                t = m[1] + w; m[0] = tuple((m[0][i] * m[1] + c[i] * w) / t for i in range(3)); m[1] = t; break
        else: merged.append([c, w])
    pal = []
    for c, w in sorted(merged, key=lambda m: -m[1]):
        L, C, h = lch(c); rgb = from_oklab(c)
        pal.append({"hex": hexs(rgb), "share": round(w, 3), "L": round(L, 3), "C": round(C, 3), "h": round(h), "name": hue_name(L, C, h), "_rgb": rgb})

    # spot colors: small, vivid areas that clustering by area averages away (a moon, a logo, a button)
    cs = sorted(math.hypot(l[1], l[2]) for l in labs)
    thr = max(0.085, cs[int(len(cs) * .9)])
    vivid = [l for l in labs if math.hypot(l[1], l[2]) >= thr]
    spots = []
    if len(vivid) >= 12:
        for c, w in sorted(kmeans(vivid, min(4, len(vivid) // 6)), key=lambda c: -c[1]):
            L, C, h = lch(c)
            if any(hue_dist(h, sp["h"]) < 28 for sp in spots): continue
            rgb = from_oklab(c)
            spots.append({"hex": hexs(rgb), "share": round(w * len(vivid) / len(labs), 3), "L": round(L, 3), "C": round(C, 3), "h": round(h), "name": hue_name(L, C, h), "_rgb": rgb})

    # color statistics
    Ls = sorted(l[0] for l in labs); n = len(Ls)
    Cs = [math.hypot(l[1], l[2]) for l in labs]
    meanL, meanC = sum(Ls) / n, sum(Cs) / n
    p05, p95 = Ls[int(n * .05)], Ls[int(n * .95)]
    chroma_px = [(l, c) for l, c in zip(labs, Cs) if c > 0.04]
    warm = sum(1 for l, c in chroma_px if l[1] > 0 and lch(l)[2] < 110 or lch(l)[2] > 330) / max(1, len(chroma_px))
    fams = []  # hue families among chromatic palette colors
    for p in pal:
        if p["C"] < 0.04: continue
        for f in fams:
            if hue_dist(f["h"], p["h"]) < 38: f["share"] += p["share"]; f["members"].append(p["hex"]); break
        else: fams.append({"h": p["h"], "name": hue_name(.6, .12, p["h"]), "share": p["share"], "members": [p["hex"]]})
    fams.sort(key=lambda f: -f["share"])
    for f in fams: f["share"] = round(f["share"], 3)
    neutral_share = round(sum(p["share"] for p in pal if p["C"] < 0.04), 3)

    # texture statistics on a 256px grey copy
    g = src.convert("L"); g.thumbnail((256, 256), Image.LANCZOS)
    ed = list(g.filter(ImageFilter.FIND_EDGES).crop((2, 2, g.width - 2, g.height - 2)).tobytes())
    edge_density = sum(1 for v in ed if v > 40) / len(ed)          # share of pixels on a clear edge
    mean_edge = sum(ed) / len(ed) / 255
    bl = g.filter(ImageFilter.GaussianBlur(1.2)); gd, bd = list(g.tobytes()), list(bl.tobytes())
    resid = sorted(abs(x - y) for x, y in zip(gd, bd))
    grain = resid[len(resid) // 2] / 255                             # median fine noise: high = grain/texture everywhere
    stats = {
        "scheme": "dark" if meanL < 0.42 else "light" if meanL > 0.72 else "mid",
        "mean_lightness": round(meanL, 3), "lightness_range": [round(p05, 3), round(p95, 3)],
        "contrast": "high" if p95 - p05 > 0.62 else "medium" if p95 - p05 > 0.35 else "low",
        "mean_chroma": round(meanC, 3),
        "colorfulness": "vivid" if meanC > 0.12 else "colorful" if meanC > 0.075 else "muted" if meanC > 0.03 else "near-monochrome",
        "temperature": "warm" if warm > 0.62 else "cool" if warm < 0.38 else "mixed",
        "warm_share_of_color": round(warm, 2), "neutral_share": neutral_share,
        "hue_families": fams,
        "edge_density": round(edge_density, 3), "mean_edge": round(mean_edge, 3),
        "detail": "busy" if edge_density > 0.22 else "moderate" if edge_density > 0.08 else "calm, large shapes",
        "grain": round(grain, 4), "surface": "textured/grainy" if grain > 0.012 else "slightly textured" if grain > 0.005 else "smooth",
    }

    # proposed roles
    bg = pal[0]
    dark_ui = bg["L"] < 0.6
    chromatic = [p for p in pal if p["C"] >= 0.05]
    def accent_score(p):  # chroma, apart from the background in hue or lightness, and not the dominant mass
        sep = hue_dist(p["h"], bg["h"]) / 180 if bg["C"] > 0.04 else 0.6
        return p["C"] * (0.45 + sep) * (0.6 + min(1, abs(p["L"] - bg["L"]) * 2.5)) * (0.4 if p["share"] > 0.3 else 1)
    cand = [p for p in chromatic if p is not bg] + [sp for sp in spots if sp["share"] >= 0.004 and math.dist(to_oklab(sp["_rgb"]), to_oklab(bg["_rgb"])) > 0.12]
    accent = max(cand, key=accent_score) if cand else None
    bh, bC = (bg["h"], bg["C"]) if bg["C"] > 0.02 else ((fams[0]["h"], 0.02) if fams else (260, 0.0))
    def tone(L, C): return from_lch(L, C, bh)
    ink = tone(0.965, min(0.02, bC * .25 + .006)) if dark_ui else tone(0.2, min(0.045, bC * .4 + .012))
    step = 0.055 if dark_ui else -0.04
    surface = tone(max(0.08, min(0.98, bg["L"] + step)), bC * .9)
    surface2 = tone(max(0.08, min(0.985, bg["L"] + step * 2.1)), bC * .85)
    bg_rgb = bg["_rgb"]
    if contrast(ink, bg_rgb) < 7:  # mid-tone background: push the UI background away from the ink
        Lb = bg["L"]
        while contrast(ink, tone(Lb, bC)) < 7 and 0.1 < Lb < 0.97: Lb += -0.02 if dark_ui else 0.02
        bg_rgb = tone(Lb, bC); surface = tone(Lb + step, bC * .9); surface2 = tone(Lb + step * 2.1, bC * .85)
    roles = {"bg": hexs(bg_rgb), "surface": hexs(surface), "surface-2": hexs(surface2), "ink": hexs(ink),
             "ink-2": "color-mix(in oklab, var(--ink) 66%, transparent)", "line": "color-mix(in oklab, var(--ink) 14%, transparent)"}
    checks = {"ink on bg": contrast(ink, bg_rgb), "ink on surface-2": contrast(ink, surface2)}
    if accent:
        ar = accent["_rgb"]; aL, aC, ah = accent["L"], accent["C"], accent["h"]
        while contrast(ar, bg_rgb) < 3 and 0.12 < aL < 0.95:   # the accent must read as a fill on the background
            aL += 0.02 if dark_ui else -0.02; ar = from_lch(aL, aC, ah)
        on = (255, 255, 255) if contrast((255, 255, 255), ar) >= contrast((16, 16, 20), ar) else (16, 16, 20)
        roles.update({"accent": hexs(ar), "on-accent": hexs(on)})
        checks.update({"accent on bg": contrast(ar, bg_rgb), "on-accent on accent": contrast(on, ar)})
        second = [p for p in cand if p is not accent and hue_dist(p["h"], accent["h"]) > 30 and hue_dist(p["h"], bg["h"]) > 30 and p["C"] > 0.07]
        if second: roles["accent-2"] = max(second, key=accent_score)["hex"]
    # mesh background: the image's own colors, dark to light for a dark UI, plus the accent last
    fam = sorted([p for p in pal if p is not accent], key=lambda p: p["L"] if dark_ui else -p["L"])[:5]
    mesh = [p["hex"] for p in fam] + ([accent["hex"]] if accent else [])

    for p in pal + spots: p.pop("_rgb")
    data = {"image": os.path.basename(a.image), "size": [W, H], "palette": pal, "spot_colors": spots, "stats": stats,
            "proposed_roles": roles, "contrast_checks": checks, "mesh_colors": mesh,
            "note": "Proposed roles are a starting point computed from shares and contrast. Look at the image and correct them."}
    json.dump(data, open(os.path.join(out, "measured.json"), "w"), indent=2)

    css = [":root {"] + [f"  --{k}: {v};" for k, v in roles.items()] + ["}"]
    open(os.path.join(out, "tokens.css"), "w", newline="\n").write("\n".join(css) + "\n")

    # swatch sheet
    th = src.copy(); th.thumbnail((520, 520), Image.LANCZOS)
    sw = Image.new("RGB", (th.width + 560, max(th.height, 60 + 46 * len(pal) + 210)), (24, 24, 28)); sw.paste(th, (0, 0))
    d = ImageDraw.Draw(sw); x0 = th.width + 24; y = 16
    d.text((x0, y), "palette (share, name)", fill=(220, 220, 220)); y += 22
    for p in pal:
        d.rectangle([x0, y, x0 + int(20 + 300 * p["share"] / pal[0]["share"]), y + 36], fill=p["hex"])
        d.text((x0 + 336, y + 4), f'{p["hex"]}  {p["share"] * 100:.0f}%', fill=(235, 235, 235)); d.text((x0 + 336, y + 20), p["name"], fill=(170, 170, 170)); y += 46
    d.text((x0, y), "spot colors (small vivid areas)", fill=(220, 220, 220)); y += 20; x = x0
    for sp in spots:
        d.rectangle([x, y, x + 64, y + 30], fill=sp["hex"]); d.text((x, y + 34), f'{sp["hex"]} {sp["share"] * 100:.1f}%', fill=(190, 190, 190)); x += 110
    y += 54; d.text((x0, y), "proposed roles", fill=(220, 220, 220)); y += 22; x = x0
    for k in ("bg", "surface", "surface-2", "ink", "accent", "on-accent", "accent-2"):
        if k in roles and roles[k].startswith("#"):
            d.rectangle([x, y, x + 64, y + 48], fill=roles[k], outline=(90, 90, 90)); d.text((x, y + 54), k, fill=(200, 200, 200)); x += 74
    sw.save(os.path.join(out, "swatches.png"))
    print(json.dumps({"out": out, "scheme": stats["scheme"], "colorfulness": stats["colorfulness"], "temperature": stats["temperature"],
                      "detail": stats["detail"], "surface": stats["surface"], "roles": roles, "contrast": checks}, indent=1))

if __name__ == "__main__":
    main()
