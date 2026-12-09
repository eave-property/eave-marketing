# Official store badges

Garrett downloads these himself, unaltered, and commits them here before the first store flip:

- `app-store-badge.svg`: Apple Marketing Tools, black "Download on the App Store" badge (US English).
- `google-play-badge.png`: Google Play badge generator, English "Get it on Google Play".

Do not recolour, crop or redraw either one. Re-read Apple's and Google's current badge guidelines when downloading.
The pages show them at one height (40px, `.store-badge-img` in `/assets/stores.css`), App Store first.
`scripts/check-store-links.sh` fails a flip whose badge file is missing.
