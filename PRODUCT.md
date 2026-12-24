# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Confirmed by the Dec 2026 messaging refresh, in priority order:

1. **New homeowners**, just closed, holding a closing folder, an inspection report and a list in their head. Reach Eave through Google checklists, the App Store or their agent.
2. **Buyers**, shopping or under contract. Reach Eave through their agent first, buyer pages second.
3. **Owners of rentals or several houses** (2 to 5 homes). Usually already use Eave.
4. **Sellers** getting a house ready to list. Reach Eave through their agent.
5. **Partners**: real-estate agents and inspectors who want clients to stay close after closing. Reached by outreach and the CRMLS Marketplace, not search.

Organizations that run buildings (churches, HOAs, condos, small businesses) are served by Eave Commercial, by invitation only, and are not a messaging audience until it opens.

## Product Purpose

Eave keeps the maintenance plan and the records for the property you own, whether that's your home, a rental or a building, starting before you buy it. It reads the paperwork owners already have, remembers it, and tells them what to do next. Success is an owner who stops carrying the house in their head.

## Positioning

The one property record that runs from the house hunt through ownership to the sale, then transfers to the next owner. Eave plans the work without selling the job: it never sells a job to a contractor. It keeps a reviewed record, where general AI assistants answer from memory.

## Operating Context

- The web app at app.eaveproperty.com, and phone apps on the App Store (iPhone, US) and Google Play (Android phones), live since 11 Dec 2026.
- Sign-up doors in the app: Buying (looking, offer, under contract), Selling, Selling and buying, Just got the keys, Lived here a while, plus agent/inspector and organization gates.
- Paperwork that drives it: closing folders, inspection reports, seller disclosures, manuals, warranties, receipts, utility bills.
- The marketing site eaveproperty.com is static HTML/CSS/JS on Vercel; staging at staging.eaveproperty.com.

## Capabilities and Constraints

- Every claim on the site must have a row in CLAIMS.md; `scripts/check-claims.sh` fails on retired words.
- Free: one home, records, Upkeep Score, export, household sharing, 3 photo or document reads in total. Intelligence: $2.99/mo or $24/yr. Multi-Property add-on for homes 2 to 5: $4.99/mo or $39/yr. Buyer search: $3.99/mo, $39.99 once, $19.99 at close. Partner seats $2.99/client/mo. Escrow Desk $10.99 per home per side.
- Naming ladder: "property" at first contact with the kinds named (home, rental, building); the owner's word on product pages; the searcher's phrase on search pages.
- Undecided: whether Commercial opens to self-serve sign-up; comparison pages that name competitors.

## Brand Commitments

- Name: Eave Property (Eave in copy), legal entity Eave Property LLC.
- Brand colours are blue (#6FA8C9) and navy (#1F3A52); the old jade (#2E6464) is retired.
- The handwritten Sacramento wordmark.
- Tagline "Your property's memory"; promise "Property upkeep, without the overwhelm".
- Voice: calm, plain, sentence case; says what it won't do. No AI-isms (em-dash clause glue, "not X but Y", triads, aphorism closers).
- Retired words: "powered by Gemini" in marketing, "portfolio", eavehome.app, "Nothing saves", "before it breaks", Lifetime as an offer, "soon" for live apps.

## Evidence on Hand

- App screenshots: seven App Store frames (`../Eave Store Assets/app-store-iphone-6.3-2026-12-09/`), device-framed captures in `images/opt/`, five production demo accounts.
- Sourced figures already on the site: ConsumerAffairs 92%, Thumbtack 68% and 79%, Bankrate $8,808, NAR 86%, FinanceBuzz $5,650.
- App Store: 2 ratings, 5.0 average. No customer testimonials, case studies or press yet; never fabricate them.
- Lifestyle images in `images/Lifestyle/` are AI-generated scenes, not real customer homes.

## Product Principles

1. The record belongs to the owner, and it moves with the house.
2. Plan the work; never sell the job.
3. Show the real product doing its job; claims only from CLAIMS.md.
4. Meet each owner in their own word and moment, then hand them to the matching door.

## Accessibility & Inclusion

The site targets WCAG 2.2 AA and reports 2.1 AA; no overlay widgets. Motion respects prefers-reduced-motion. Buyer pages follow fair-housing rules (no neighbourhood scoring).
