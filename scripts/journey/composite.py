#!/usr/bin/env python3
"""Put real app screens into the journey photos, and cut the side panel's screens.

  python3 scripts/journey/composite.py               # everything in screens.json
  python3 scripts/journey/composite.py O2 R1 docs    # just these

Photo screens: the capture is cropped, warped onto the device's own screen area,
lit like the room (exposure, tint, the photo's own reflections and grain) and
spills a little light around it. Result: images/visual-refresh/composited/<code>.jpg,
which optimise.py uses in place of the bare photo.
Device screens: the same for the cut-out phone, tablet and monitor, kept on a
transparent background: images/opt/journey/dev-<name>.webp.
Panel screens: one 4:3 crop each, to images/opt/journey/ui-<name>.webp.
"""
import json, os, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
CFG = json.loads(Path(__file__).with_name("screens.json").read_text())
SRC = Path(os.environ.get("EAVE_CAPTURES", ROOT.parent / "Eave Store Assets/Katoa screenshots 2026-12-31"))
PHOTOS = ROOT / "images/visual-refresh/approved"
OUT = ROOT / "images/visual-refresh/composited"
OPT = ROOT / "images/opt/journey"


def find_quad(img, rough):
    """Fit the four edges of the flat grey screen around a rough quad (pixels)."""
    k = img.width / 1376
    small = img.resize((1376, round(img.height / k)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.8))
    cx, cy = (int(sum(p[i] for p in rough) / 4 / k) for i in (0, 1))
    mark = (255, 0, 255)
    ImageDraw.floodfill(small, (cx, cy), mark, thresh=46)
    a = np.asarray(small).astype(int)
    m = (a == mark).all(-1)
    box = [int(min(p[0] for p in rough) / k) - 12, int(min(p[1] for p in rough) / k) - 12,
           int(max(p[0] for p in rough) / k) + 12, int(max(p[1] for p in rough) / k) + 12]
    keep = np.zeros_like(m); keep[box[1]:box[3], box[0]:box[2]] = True
    ys, xs = np.nonzero(m & keep)
    pts = np.stack([xs, ys], 1).astype(float)
    lines = []
    for i in range(4):                                   # top, right, bottom, left
        p, q = np.array(rough[i]) / k, np.array(rough[(i + 1) % 4]) / k
        u = (q - p) / np.linalg.norm(q - p); n = np.array([u[1], -u[0]])     # n points outwards
        t, dist = (pts - p) @ u, (pts - p) @ n
        L = np.linalg.norm(q - p); T, D = [], []
        for s in np.linspace(0.12, 0.88, 30):
            near = np.abs(t - s * L) < 1.2
            if near.any(): T.append(s * L); D.append(dist[near].max() + 0.5)
        c = np.polyfit(T, D, 1); r = np.abs(np.polyval(c, T) - D)
        ok = r <= np.median(r) * 2.5 + 0.2
        c = np.polyfit(np.array(T)[ok], np.array(D)[ok], 1)
        lines.append((p + n * c[1], u + n * c[0]))
    quad = []
    for i in range(4):
        (p1, d1), (p2, d2) = lines[i - 1], lines[i]
        s = np.linalg.solve(np.array([d1, -d2]).T, p2 - p1)[0]
        quad.append(tuple((p1 + d1 * s) * k))
    return quad


def coeffs(dst, src):
    A, b = [], []
    for (x, y), (u, v) in zip(dst, src):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; b += [u, v]
    return np.linalg.solve(np.array(A, float), np.array(b, float))


def photo(code, c):
    img = Image.open(PHOTOS / f"{code}.jpg").convert("RGB"); W, H = img.size
    q = [(c["quad"][i] / 100 * W, c["quad"][i + 1] / 100 * H) for i in range(0, 8, 2)]
    if c["find"]:
        q = find_quad(img, q)
    side = lambda a, b: np.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1])
    aspect = (side(0, 1) + side(3, 2)) / (side(1, 2) + side(0, 3)) if code != "P3" else 1.55
    ui = Image.open(SRC / c["ui"]).convert("RGB")
    x0, y0, x1 = c["crop"]; ui = ui.crop((x0, y0, x1, min(ui.height, y0 + round((x1 - x0) / aspect))))
    # Work on a padded tile at 2x, then come down, for clean edges and text.
    pad = 420
    bx = [int(max(0, min(p[0] for p in q) - pad)), int(max(0, min(p[1] for p in q) - pad)),
          int(min(W, max(p[0] for p in q) + pad)), int(min(H, max(p[1] for p in q) + pad))]
    tw, th = bx[2] - bx[0], bx[3] - bx[1]; S = 2
    dst = [((p[0] - bx[0]) * S, (p[1] - bx[1]) * S) for p in q]
    src = [(0, 0), (ui.width, 0), (ui.width, ui.height), (0, ui.height)]
    warp = ui.transform((tw * S, th * S), Image.PERSPECTIVE, coeffs(dst, src), Image.BICUBIC).resize((tw, th), Image.LANCZOS)
    mask = Image.new("L", (tw * S, th * S)); ImageDraw.Draw(mask).polygon(dst, fill=255)
    mask = mask.resize((tw, th), Image.LANCZOS)
    tile = img.crop(bx); t = np.asarray(tile).astype(float) / 255; m = np.asarray(mask).astype(float)[..., None] / 255
    u = np.asarray(warp).astype(float) / 255
    inside = m[..., 0] > 0.99
    # The photo's own light on the glass: what differs from the screen's flat tone.
    soft = np.asarray(tile.filter(ImageFilter.GaussianBlur(14))).astype(float) / 255
    sheen = soft - np.percentile(soft[inside], 30, axis=0)
    grain = t - np.asarray(tile.filter(ImageFilter.GaussianBlur(1.6))).astype(float) / 255
    lit = u * c["exposure"] * np.array(c["tint"]) + 0.012 + np.clip(sheen, -0.06, 0.35) * c["reflect"] + grain * 0.8
    # A thin shadow where the glass meets the bezel.
    edge = np.asarray(mask.filter(ImageFilter.GaussianBlur(9))).astype(float)[..., None] / 255
    lit *= 0.80 + 0.20 * np.clip((edge - 0.5) * 2, 0, 1)
    # Light spill around the device.
    base = Image.fromarray((np.clip(u * m, 0, 1) * 255).astype("uint8"))
    spill = np.asarray(base.filter(ImageFilter.GaussianBlur(120))).astype(float) / 255 * c["glow"] * np.array(c["tint"])
    fade = Image.new("L", (tw, th)); ImageDraw.Draw(fade).rectangle((90, 90, tw - 90, th - 90), fill=255)
    spill *= np.asarray(fade.filter(ImageFilter.GaussianBlur(60))).astype(float)[..., None] / 255
    room = 1 - (1 - t) * (1 - spill)
    out = room * (1 - m) + np.clip(lit, 0, 1) * m
    img.paste(Image.fromarray((np.clip(out, 0, 1) * 255).round().astype("uint8")), bx[:2])
    OUT.mkdir(parents=True, exist_ok=True); img.save(OUT / f"{code}.jpg", quality=95, subsampling=0)
    print(code, "quad %", " ".join(f"{p[0] / W * 100:.2f},{p[1] / H * 100:.2f}" for p in q))


def panel(name, spec):
    f, x, y, w = spec
    im = Image.open(SRC / f).convert("RGB").crop((x, y, x + w, y + round(w * 0.75)))
    im = im.resize((1080, 810), Image.LANCZOS)
    OPT.mkdir(parents=True, exist_ok=True); im.save(OPT / f"ui-{name}.webp", "WEBP", quality=86, method=6)


def device(name, c):
    base = ROOT / "images/visual-refresh"
    photo_ = Image.open(base / f"approved/{c['cut']}.jpg").convert("RGB")
    alpha = Image.open(base / f"cut/{c['cut']}.png").convert("RGBA").getchannel("A")
    alpha = alpha.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.4))
    q = [tuple(c["quad"][i:i + 2]) for i in range(0, 8, 2)]   # measured by hand; the glass has a gradient
    ui = Image.open(SRC / c["ui"]).convert("RGB"); x0, y0, x1 = c["crop"]
    if name == "phone":
        ui = ui.crop((x0, y0, x1, ui.height))
    else:
        ui = ui.crop((x0, y0, x1, y0 + round((x1 - x0) / (1.38 if name == "tablet" else 1.62))))
    glass = Image.new("L", ui.size)                      # the display's own rounded corners
    ImageDraw.Draw(glass).rounded_rectangle((0, 0, ui.width - 1, ui.height - 1), radius=ui.width * c["radius"], fill=255)
    W, H = photo_.size; S = 2; dst = [(x * S, y * S) for x, y in q]
    src = [(0, 0), (ui.width, 0), (ui.width, ui.height), (0, ui.height)]; k = coeffs(dst, src)
    # Shrink towards size before warping, so small text stays smooth.
    put = lambda im: im.transform((W * S, H * S), Image.PERSPECTIVE, k, Image.BICUBIC).resize((W, H), Image.LANCZOS)
    u = np.asarray(put(ui)).astype(float) / 255; m = np.asarray(put(glass)).astype(float)[..., None] / 255
    t = np.asarray(photo_).astype(float) / 255
    soft = np.asarray(photo_.filter(ImageFilter.GaussianBlur(20))).astype(float) / 255
    sheen = np.clip(soft - np.percentile(soft[m[..., 0] > 0.99], 25, axis=0), -0.05, 0.3)
    out = t * (1 - m) + np.clip(u * c["exposure"] + sheen * 0.55, 0, 1) * m
    im = Image.fromarray((np.clip(out, 0, 1) * 255).round().astype("uint8")); im.putalpha(alpha)
    im = im.crop(alpha.point(lambda v: 255 if v > 8 else 0).getbbox()); im.thumbnail((1200, 1200), Image.LANCZOS)
    im.save(OPT / f"dev-{name}.webp", "WEBP", quality=88, method=6)
    print(name, im.size, " ".join(f"{x:.0f},{y:.0f}" for x, y in q))


if __name__ == "__main__":
    want = sys.argv[1:]
    for code, c in CFG["photo_screens"].items():
        if not want or code in want: photo(code, c)
    for name, c in CFG["device_screens"].items():
        if not want or name in want: device(name, c)
    for name, spec in CFG["panel_screens"].items():
        if not want or name in want: panel(name, spec)
