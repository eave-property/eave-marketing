#!/usr/bin/env python3
"""Turn approved journey images into the files the homepage serves.

  python3 scripts/journey/optimise.py            # every approved image
  python3 scripts/journey/optimise.py A1 A4      # just these

Scenes (images/visual-refresh/approved/<code>.jpg|png) become
images/opt/journey/<code>-1600.webp and <code>-3840.webp. Cutouts
(images/visual-refresh/cut/<code>.png, from cutout.swift) keep their alpha and
become <code>.webp at 2000 px on the long side (2560 for full-width 16:9 bands). images/opt/ is committed.
"""
import json, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SHOTS = {s["code"]: s for s in json.loads(Path(__file__).with_name("shots.json").read_text())["shots"]}
APPROVED = ROOT / "images/visual-refresh/approved"
COMPOSITED = ROOT / "images/visual-refresh/composited"
CUT = ROOT / "images/visual-refresh/cut"
OUT = ROOT / "images/opt/journey"


def find(folder, code):
    for p in sorted(folder.glob(code + ".*")):
        if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"):
            return p


def resized(img, width):
    if img.width <= width:
        return img
    return img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)


def main(codes):
    OUT.mkdir(parents=True, exist_ok=True)
    for code in codes or list(SHOTS):
        shot = SHOTS[code]
        if shot["kind"] == "cutout":
            src = find(CUT, code)
            if not src:
                continue
            img = Image.open(src).convert("RGBA")
            side = 2560 if shot["aspect"] == "16:9" else 2000  # full-width bands need more pixels
            img.thumbnail((side, side), Image.LANCZOS)
            img.save(OUT / f"{code}.webp", "WEBP", quality=88, method=6)
            print(f"{code}: {code}.webp {img.width}x{img.height}")
        else:
            src = find(COMPOSITED, code) or find(APPROVED, code)  # app screens already blended in
            if not src:
                continue
            img = Image.open(src).convert("RGB")
            for w in (1600, 3840):
                r = resized(img, w)
                r.save(OUT / f"{code}-{w}.webp", "WEBP", quality=82 if w == 3840 else 80, method=6)
            resized(img, 96).save(OUT / f"{code}-lq.webp", "WEBP", quality=50, method=6)  # shows until the photo loads
            print(f"{code}: {code}-1600.webp, {code}-3840.webp (source {img.width}x{img.height})")


if __name__ == "__main__":
    main(sys.argv[1:])
