# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two primary users, with equal weight:

- **Buyer at a store or event:** a Magic: The Gathering player comparing the asking price of a physical card with the LigaMagic quote for that exact edition. Standing, in a hurry, often using the phone with one hand, under store lighting.
- **Collector at home:** someone registering their own cards in their LigaMagic collection, usually several cards in a row and with more time.

Both do the same core job: point the phone at a card and land on the right edition in LigaMagic without typing.

## Product Purpose

Liga-finder identifies a physical Magic card from the phone camera (collector line: set code + number; card name as fallback) and opens the LigaMagic card page with that edition already selected. Success is going from camera to the correct edition page in seconds, without searching manually.

## Positioning

- Works in the browser (PWA) on iPhone and Android from a link, with no app store install. The only Brazilian scanner with LigaMagic integration (LigaLens) is Android-only, and the official LigaMagic app has no scanner.
- Targets the **exact printing**, not only the card name, by reading the collector line; general scanners (ManaBox, Delver Lens, Dragon Shield) are known to misidentify reprints and show USD/EUR prices with no LigaMagic link.
- No login, no ads. Portuguese-language cards supported.

## Operating Context

- Physical cards, often in sleeves (glare), under strong or weak store light.
- Card data comes from the Scryfall API; prices and collection live on LigaMagic, reached only through deep links (no scraping, no official API).
- Fallback when recognition is uncertain: user picks the edition from a thumbnail grid, or searches the card name manually (English or Portuguese).

## Capabilities and Constraints

- Built: LigaMagic URL builder with edition (`&ed=`), Scryfall client (set/number, fuzzy name, prints, PT names), collector-line parser. Camera, OCR, recognition flow and edition picker are specified in `docs/specs/` but not built yet.
- Undecided: whether LigaMagic's `&ed=` reliably preselects the edition (manual validation pending); set-code mapping between Scryfall and LigaMagic beyond known cases.
- Out of MVP scope (post-MVP): batch scanning, export to the LigaMagic collection, scan history, offline image recognition for pre-2019 cards. Because collectors are an equal primary user, these are the first post-MVP priorities.
- Cards printed before 2019 have no set code in the collector line; they rely on the name + manual edition pick.

## Brand Commitments

- Name: **Liga-finder**.
- Voice: direct and neutral. Short sentences, no slang, action first ("Aponte para a carta", "Ver no LigaMagic"). UI text in Brazilian Portuguese; code in English.
- Not affiliated with LigaMagic or Wizards of the Coast; it only generates links to LigaMagic. This disclaimer must remain visible in the product and docs.

## Evidence on Hand

- Specs and API findings: `docs/specs/` (overview in `docs/specs/00-overview.md`). No user testimonials, usage metrics, or press exist. Do not fabricate any.
- No logo or brand assets exist yet.

## Product Principles

1. Camera to correct edition in seconds: every extra tap needs a reason.
2. Exact printing over a plausible guess: when unsure, show the candidates instead of picking silently.
3. Works anywhere from a link: no install, no account, both iOS and Android.
4. Respect the sources: only link to LigaMagic and use Scryfall within its rate limits; never scrape.

## Accessibility & Inclusion

- WCAG 2.2 AA (contrast, focus, labels, target size ≥ 44px).
- In-store use: one-handed operation, primary actions within thumb reach, legible under strong glare and low light.
