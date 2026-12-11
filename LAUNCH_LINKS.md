# App launch links (per channel)

Every channel uses one link: **eaveproperty.com/get**, with `utm_*` tags. This file is not deployed (`.vercelignore` skips `*.md`).

## What happens when someone taps one
1. **The /get page loads.** GA4 records the visit with its `utm_*` tags, so the session's source, medium and campaign come from the link.
2. **On a phone, it sends them to the right store.**
   - An iPhone or Android phone logs `store_click` (`store` = ios/android, `link_source` = get_page).
   - It then forwards the tags to `/get/ios` or `/get/android`. It only redirects to a store that is live in `stores.css`.
   - `vercel.json` turns them into:
     - **App Store:** `ct=<source>-<campaign>`, the campaign token. It shows in App Store Connect → App Analytics → Acquisition → Campaigns (provider token `pt=129645926` is included).
     - **Google Play:** `referrer=utm_source%3D…%26utm_medium%3D…%26utm_campaign%3D…`. It shows in the Play Console's acquisition reports by UTM campaign.
3. **On an iPad or a computer, it shows the page.** Both badges plus "Use Eave in your browser".

Tag rules:
- Letters, numbers and `_ . -` only.
- Apple's campaign token (`ct`) is capped at 30 characters. The site builds it as `<source>-<campaign>` when `utm_source` is 15 characters or fewer and `utm_campaign` 14 or fewer; otherwise it uses the source alone (up to 30). Longer or odd values fall back to `ct=website`.
- **One campaign code for the launch: `launch`.** Use it in every launch link, the Loops announcement and the social posts (not `app-launch` or `launch_day`).
- Tags carry through the site: if someone lands on any page with `utm_*` tags, every store badge and sign-up link they click afterwards in that tab carries the same tags (`/assets/utm.js`).

## Links

| Channel | Link |
|---|---|
| Instagram bio | `https://eaveproperty.com/get?utm_source=instagram&utm_medium=social&utm_campaign=launch&utm_content=bio` |
| Instagram post / story | `https://eaveproperty.com/get?utm_source=instagram&utm_medium=social&utm_campaign=launch&utm_content=post` |
| Facebook | `https://eaveproperty.com/get?utm_source=facebook&utm_medium=social&utm_campaign=launch` |
| LinkedIn | `https://eaveproperty.com/get?utm_source=linkedin&utm_medium=social&utm_campaign=launch` |
| Loops launch email (waitlist) | `https://eaveproperty.com/get?utm_source=loops&utm_medium=email&utm_campaign=launch` |
| Loops product / newsletter emails | `https://eaveproperty.com/get?utm_source=loops&utm_medium=email&utm_campaign=newsletter` |
| Partners sharing with clients | `https://eaveproperty.com/get?utm_source=partner&utm_medium=referral&utm_campaign=launch` |
| Print / QR code (flyers, signs) | `https://eaveproperty.com/get?utm_source=qr&utm_medium=print&utm_campaign=launch` |
| Inside the web app ("Get the app" row) | `https://eaveproperty.com/get?utm_source=webapp&utm_medium=app&utm_campaign=launch` |
| Press / media | `https://eaveproperty.com/get?utm_source=press&utm_medium=pr&utm_campaign=launch` |

To add a new channel, change `utm_source` (and `utm_content` for the placement). Keep `utm_campaign=launch` for the launch window, so GA4 and the store reports group it together.

## In GA4 (the property behind G-E28P3WD3XB)
- **Key event:** `store_click`, a tap on any App Store / Google Play badge or footer link, or an auto-redirect from /get.
- **Custom dimensions (event-scoped):** `store` (ios / android) and `link_source` (`get_page` for the /get redirect; empty for on-page badge and footer clicks).
- **Funnel exploration, "App launch funnel":**
  1. Session start.
  2. A page with store badges: `/`, `/residential`, `/get`, `/support/getting-started`, `/support/the-eave-app`, or a `/support/phone-*` page.
  3. `store_click`.
  - Broken down by first user medium (GA4 funnels can't use session-scoped source). For per-session channels use the Traffic acquisition report below.
- **Channel view:** Reports → Acquisition → Traffic acquisition. Filter session campaign = launch and add the `store_click` key event as a column.

## To finish
- **App Store provider token:** `pt=129645926` (Eave Property LLC, read from App Store Connect on 9 Dec) is on every iOS rule in `vercel.json`. After the app is released, generate one campaign link in App Store Connect (App Analytics → Acquisition → Campaigns) and confirm it shows the same pt.
- **QR codes:** generate them from the Print / QR link above. Use one per placement by changing `utm_content` (for example `flyer`, `yard-sign`).
- **Loops launch email:** use the Loops launch link for both badges (or two links: `/get/ios?…` and `/get/android?…` with the same tags).
