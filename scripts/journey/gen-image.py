#!/usr/bin/env python3
"""Generate journey images from scripts/journey/shots.json with Gemini 3 Pro Image.

  python3 scripts/journey/gen-image.py --code A1 --n 3      # three candidates for A1
  python3 scripts/journey/gen-image.py --wave 2              # every wave-2 shot whose refs are approved
  python3 scripts/journey/gen-image.py --code A2 --dry-run   # show the prompt and refs, call nothing
  python3 scripts/journey/gen-image.py --wave 4              # alt views of the site's existing lifestyle photos

Reads GEMINI_API_KEY from the environment (never printed). Candidates go to
images/visual-refresh/gen/<code>/<code>-v<n>.<ext>, each with a .json sidecar
holding the prompt, model and refs. A shot's refs are taken from
images/visual-refresh/approved/<code>.* : copy the picked candidate there to approve it.
images/ is gitignored, so originals stay local.
"""
import argparse, base64, json, mimetypes, os, sys, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SHOTS = Path(__file__).with_name("shots.json")
GEN = ROOT / "images/visual-refresh/gen"
APPROVED = ROOT / "images/visual-refresh/approved"
SOURCES = ROOT / "images/visual-refresh/sources"
MODEL = os.environ.get("EAVE_IMAGE_MODEL", "gemini-3-pro-image-preview")
API = "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent"


def load():
    data = json.loads(SHOTS.read_text())
    return data, {s["code"]: s for s in data["shots"]}


def prompt_for(data, shot):
    text = shot["prompt"]
    for k, v in data["houses"].items():
        text = text.replace("{%s}" % k, v)
    text = text.replace("{screen}", data["screen_rule"])
    tail = data["style_cutout"] if shot["kind"] == "cutout" else data["style_scene"]
    if shot["kind"] == "altview":
        text = data["altview_rule"] + " " + text
    return text + " " + tail


def approved(code):
    # "src:L-ranch" points at images/visual-refresh/sources/L-ranch.* (existing site photos)
    folder, code = (SOURCES, code[4:]) if code.startswith("src:") else (APPROVED, code)
    for p in sorted(folder.glob(code + ".*")):
        if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"):
            return p
    return None


def call(key, prompt, refs, aspect, size):
    parts = []
    for p in refs:
        mime = mimetypes.guess_type(p.name)[0] or "image/jpeg"
        parts.append({"inline_data": {"mime_type": mime, "data": base64.b64encode(p.read_bytes()).decode()}})
    parts.append({"text": prompt})
    body = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": aspect, "imageSize": size}},
    }
    req = urllib.request.Request(API.format(MODEL), data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "x-goog-api-key": key})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                out = json.loads(r.read())
            break
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")[:400]
            if e.code in (429, 500, 503) and attempt < 2:
                time.sleep(20 * (attempt + 1)); continue
            raise SystemExit(f"Gemini API error {e.code}: {msg}")
    for cand in out.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            blob = part.get("inlineData") or part.get("inline_data")
            if blob:
                return base64.b64decode(blob["data"]), blob.get("mimeType") or blob.get("mime_type")
    raise SystemExit("No image in the response: " + json.dumps(out)[:400])


def run(data, shot, n, dry):
    refs, missing = [], []
    for c in shot.get("refs", []):
        p = approved(c)
        (refs if p else missing).append(p or c)
    if missing:
        print(f"{shot['code']}: skipped, refs not approved yet: {', '.join(missing)}")
        return
    prompt = prompt_for(data, shot)
    if shot.get("style_ref"):
        sp = approved(shot["style_ref"])
        if sp:
            refs.append(sp)
            prompt = data["style_ref_rule"] + " " + prompt
    if dry:
        print(f"--- {shot['code']} ({shot['aspect']}, {shot['size']}) refs={[p.name for p in refs]}\n{prompt}\n")
        return
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise SystemExit("GEMINI_API_KEY is not set.")
    out = GEN / shot["code"]
    out.mkdir(parents=True, exist_ok=True)
    start = len(list(out.glob(shot["code"] + "-v*.json")))
    for i in range(start + 1, start + n + 1):
        img, mime = call(key, prompt, refs, shot["aspect"], shot["size"])
        ext = ".png" if "png" in (mime or "") else ".jpg"
        path = out / f"{shot['code']}-v{i}{ext}"
        path.write_bytes(img)
        path.with_suffix(".json").write_text(json.dumps(
            {"code": shot["code"], "model": MODEL, "prompt": prompt, "refs": [p.name for p in refs],
             "aspect": shot["aspect"], "size": shot["size"], "made": time.strftime("%Y-%m-%dT%H:%M:%S")}, indent=2))
        print(f"{shot['code']}: wrote {path.relative_to(ROOT)}")


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--code", nargs="+")
    g.add_argument("--wave", type=int)
    ap.add_argument("--n", type=int, default=1)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    data, by = load()
    shots = [by[c] for c in a.code] if a.code else [s for s in data["shots"] if s["wave"] == a.wave]
    for s in shots:
        run(data, s, a.n, a.dry_run)


if __name__ == "__main__":
    sys.exit(main())
