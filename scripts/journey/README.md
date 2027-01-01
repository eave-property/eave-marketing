# Journey images

The homepage journey (`index.html`, `assets/journey/`) stacks layers per shot: a key
plate, a foreground "rush" layer, a door leaf that swings, a pan, a drift, a wall wipe.
Each `.e-slot[data-code]` holds a drawn stand-in from `assets/journey/plates/` until
its real image lands. `shots.json` lists every image, its prompt, its references and
how it is cut into layers.

## Steps

1. **Anchors (wave 1).** `python3 scripts/journey/gen-image.py --code A1 C2 N3 --n 3`.
   Garrett picks one of each. Copy the pick to `images/visual-refresh/approved/<code>.jpg`.
2. **Scenes (wave 2).** `python3 scripts/journey/gen-image.py --wave 2 --n 2`. Each scene is
   an edit of its approved anchor, so the house stays the same. Shots whose references
   aren't approved yet are skipped and named. Approve picks the same way.
3. **Cutouts (wave 3).** `python3 scripts/journey/gen-image.py --wave 3`, approve, then cut:
   `swift scripts/journey/cutout.swift images/visual-refresh/approved/A4.png images/visual-refresh/cut/A4.png`.
   The cutout uses macOS Vision subject lifting; it also separates a house from its sky
   when a scene needs a sky layer. Keys, hands, devices and signs are drafts until the
   iStock pieces are bought.
4. **Check every image for personal data** (house numbers, signs, faces, plates, logos).
5. **Optimise.** `python3 scripts/journey/optimise.py` writes `images/opt/journey/<code>-1600.webp`
   and `-3840.webp` for scenes and `<code>.webp` for cutouts.
6. **Swap in.** Point each `.e-slot` at its WebP (the mobile `<source>` takes the 1600).

## Needs

- `GEMINI_API_KEY` in the environment (Google AI Studio key with billing on). The model
  defaults to `gemini-3-pro-image-preview`; override with `EAVE_IMAGE_MODEL`.
- Originals stay in `images/` (gitignored); only `images/opt/` is committed.
- Rough cost: about $0.24 per 4K image, so about $25 for anchors and scenes at two or three tries.

## App screens

`screens.json` says which demo capture goes where; `composite.py` does the work.

- **In a photo** (TV, tablet, monitors): the capture is warped onto the device, lit like the room and saved to `images/visual-refresh/composited/`. Run `optimise.py <code>` afterwards. Crop to one area of the app: a whole desktop page is unreadable at this size.
- **In the side panel**: always a 4:3 crop, so no chapter leaves a gap. Phone captures read best (about 90% of real size).
- Captures live in `Eave Store Assets/Katoa screenshots 2026-12-31` beside this repo (set `EAVE_CAPTURES` to use another folder). Fictional demo account only.
