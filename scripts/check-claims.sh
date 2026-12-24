#!/usr/bin/env bash
# Fails if any retired product claim remains in served HTML or llms.txt.
# Companion to check-prices.sh. Extend the list when a claim is retired.
set -u
cd "$(dirname "$0")/.."
PATTERNS=(
  'under about 3 MB'
  '~3 MB'
  'About 3 MB'
  'Partners, launching soon'
  'arrives this fall'
  'is coming this fall'
  'launches this fall'
  'coming this fall'
  'launching this fall'
  'launching fall 2026'
  'Launching fall 2026'
  'Guardian this fall'
  'ALL FIVE CAPABILITIES'
  'data-partners='
  'plus move-in/out condition reports'
  'a tenant issue-intake link'
  'floor of 30'
  'talking to our team'
  'talking to the team'
  'Voice, photo, and text capture are included for free'
  'href="https://app.eaveproperty.com" class="tier-btn-free"'
  'href="https://app.eaveproperty.com/" class="btn'
  'Installed</span><span class="mem2-field-v">2019'
  'wn-tl-seg now" data-season="summer"'
  'smart-home accounts are coming'
  'store &amp; smart-home accounts rolling out'
  'Smart-home connections</strong> &mdash; read-only device'
  'three core apps'
  'Three kinds of owner'
  'for pros &amp; agents'
  'three worlds, subordinate'
  'prep digest'
  'seasonal digest'
  'Intelligent Upkeep Score'
  'sharpened by your home'
  'two-way sync'
  'Two-way sync'
  'Connect Gmail'
  'connecting-gmail-for-receipts'
  'Gmail receipt scan'
  'Eave Guardian — Monthly'
  'Eave Leads'
  'Tenant issue link'
  'tenant issue link'
  'Editions launching soon'
  'launching soon · Join the waitlist'
  'Book a Home Audit'
  'eal humans read every message'
  'person reads every message'
  'Limbic Ventures'
  # Commit D (after both store approvals): the "app is coming" wording is retired.
  'apps are coming soon'
  'Mobile apps are coming soon'
  'which are coming soon'
  'nothing to install'
  'App Store — soon'
  'Google Play — soon'
  'ios-waitlist'
  'Be first when it lands'
  'is coming to Google Play'
  'is coming to the App Store'
  'is coming to the US App Store'
  'The Eave Property app for iPhone and Android phones is coming'
  '(coming to the US App Store'
  'When it arrives, Intelligence'
  'coming phone app'
  'in store review'
  'Native iOS'
  'native iOS'
  'in a phone browser'
  # 10 Dec claims decisions (CLAIMS.md rows dated 2026-12-10)
  'xport everything'
  'othing shows as overdue'
  'never contingent on a closing'
  'never sold or shared'
  'fee never buys'
  'Maintenance tab'
  'othing saves until you review it'
  'Nothing saves until you say so.</strong>'
  # 12 Dec: "no credit card" is not a value prop (Garrett)
  'o credit card'
  'No card.'
  'no card'
  'five seconds'
  # 17 Dec site update run: retired launch words and stale claims (plan Task 1).
  # 'store-soon' is the hidden "iPhone app — soon" / "Android app — soon" footer slot.
  'store-soon'
  'Nothing saves'
  'before it breaks'
  'Home upkeep without the overwhelm'
  'Home Upkeep Without the Overwhelm'
  'UPKEEP WITHOUT THE OVERWHELM'
  'your home’s memory, and the thinking'
  'your home&rsquo;s memory, and the thinking'
  "your home's memory, and the thinking"
  'app.eavehome.app/login'
  'reading is free on every plan'
  # Wave 0 (PR A): Free is 3 photo or document reads in total (eave lib/read-gate.ts FREE_READS = 3).
  'add forms work on'
  'add forms work too'
  'scans, work on every plan'
  'scans, work too'
  'scans work on every plan'
  'document reading work on every plan'
  'reads the photo on every plan'
  # PR A review: wider wordings of the same retired free-reading and free-Talk claims.
  'Talk and Snap in the add forms'
  'tools works on every plan'
  'inspection report is free'
  'is available on the free plan'
  'all work on the free plan'
  'Every source works on the Free plan'
  'This works on every plan, Free included'
  'so do Talk and typing'
  'photo reading need'
  'reading a bill work on every plan'
  'On the free plan the photo is saved'
  'voice and photo reading'
  'reading any document'
  'reviewed by the owner before'
  'Nothing is saved until you say so. Read the draft'
  # "portfolio" as a common noun in owner copy (the product name "Eave Portfolio" and the waitlist stay).
  '[a-z] portfolio[ s.,]'
  'app-demo.mp4'
  # 24 Dec (EAVE-756): talking uses the 3 free reads, and saving never starts a web search.
  '3 photo or document reads'
  'Parse with AI'
  'Speak it</strong>'
  'Speak it, Snap a photo'
  'Smart Plan'
  'smart plan'
  'auto-research'
  'uietly enriches'
  'plan builds itself'
  'Review before adding'
  'nagging you?'
  'peaking needs'
  'alk comes with'
  'oice comes with'
  "voice is part of Eave Intelligence"
  # 24 Dec (EAVE-756): talking uses the 3 free reads, and saving never starts a web search.
  '3 photo or document reads'
  'Parse with AI'
  'Speak it</strong>'
  'Speak it, Snap a photo'
  'Smart Plan'
  'smart plan'
  'auto-research'
  'uietly enriches'
  'plan builds itself'
  'Review before adding'
  'nagging you?'
  'peaking needs'
  'alk comes with'
  'oice comes with'
  "voice is part of Eave Intelligence"
)
fail=0
for p in "${PATTERNS[@]}"; do
  hits=$(grep -rln --include='*.html' -e "$p" . 2>/dev/null | grep -v '\.claude/'; grep -l -e "$p" llms.txt 2>/dev/null)
  if [ -n "$hits" ]; then
    echo "RETIRED CLAIM '$p' still present in:"; echo "$hits"; fail=1
  fi
done
# Buyers no-say list (BRD §9 W5). Case-insensitive; these are phrasings, not prices.
NOSAY=(
  'off zillow'
  'off of zillow'
  'get your buyers off'
  'on zillow'
  'ai-verified'
  'ai verified'
  'ai-confirmed'
  'guaranteed accurate'
  'browse the mls'
  'search the mls'
  'search every listing'
  'mls data'
  'listing feed'
  'pulls listings'
  'great schools'
  'good schools'
  'safe neighbo'
  'up-and-coming'
  'family-friendly neighbo'
)
for p in "${NOSAY[@]}"; do
  hits=$(grep -rlin --include='*.html' -e "$p" . 2>/dev/null | grep -v '\.claude/'; grep -li -e "$p" llms.txt 2>/dev/null)
  if [ -n "$hits" ]; then
    echo "BANNED PHRASE '$p' found in:"; echo "$hits"; fail=1
  fi
done

# Escrow Desk copy is ministerial (eave spec AD-10). Checked only between
# <!-- ESCROW-DESK:START --> and <!-- ESCROW-DESK:END --> markers.
ministerial=$(python3 - <<'PY'
import glob, re
bad = re.compile(r"\b(default(s|ed)?|breach|in danger of|you should|recommend\w*|waiv(e|ing)|protects you|must be corrected|credited in full|verified|risk score)\b", re.I)
out = []
for f in glob.glob('**/*.html', recursive=True):
    if '.claude' in f: continue
    s = open(f, encoding='utf-8').read()
    for m in re.finditer(r'<!-- ESCROW-DESK:START -->(.*?)<!-- ESCROW-DESK:END -->', s, re.S):
        text = re.sub(r'<[^>]+>', ' ', m.group(1))
        for h in bad.finditer(text):
            out.append(f"{f}: '{h.group(0)}'")
print('\n'.join(out))
PY
)
if [ -n "$ministerial" ]; then
  echo "MINISTERIAL: banned word in Escrow Desk copy:"; echo "$ministerial"; fail=1
fi

[ $fail -eq 0 ] && echo "OK: no retired claims found."
exit $fail
