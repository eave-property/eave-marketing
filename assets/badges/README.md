# Official store badges

Official artwork, unaltered, downloaded 2026-12-08:

- `app-store-badge.svg`: Apple Marketing Tools, black "Download on the App Store" badge (US English), from https://toolbox.marketingtools.apple.com/api/v2/badges/download-on-the-app-store/black/en-us
- `google-play-badge.png`: Google's English "Get it on Google Play" badge, from https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png (Partner Marketing Hub → Google Play → Badges)

Do not recolour, crop or redraw either one. Re-read Apple's and Google's current badge guidelines when downloading.
The pages show the App Store badge at 40px and the Play PNG at 60px (its file includes padding, so the visible badges match), App Store first (`/assets/stores.css`).
`scripts/check-store-links.sh` fails a flip whose badge file is missing.
