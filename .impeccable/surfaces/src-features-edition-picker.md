---
version: 1
slug: "src-features-edition-picker"
primary_target: "src/features/edition-picker"
related_targets: ["src/App.tsx"]
---

## Scope
F7: manual search, edition picker, result. Mode: operate. Mobile-first from 360px. Spec: docs/specs/F7-edition-picker.md (Design + Telas sections are the brief).

## Direction contract
- **THESIS:** The edition grid is a trade-binder page: each printing sits in its own pocket and you pull the right one out by its art. Refuses the dark-scanner-with-neon default and the generic rounded-card shop grid.
- **OWN-WORLD:** Binder-page black #15171C, pocket edges #2A2E36 with a faint top sheen, page panel #1B1E24, text #EDEFF2 / muted #9AA0AA, one orange #E8642C only for selection and the primary action. System UI face, tabular numerals for set/number/year. Card art untinted, never overlaid.
- **STORY:** The player types the name, scans pockets by art and frame, pulls the matching printing, confirms it large, and opens LigaMagic on that exact printing.
- **FIRST VIEWPORT:** Sticky search at top; card name + edition count; filter field; year-span guide row; 3-column pocket grid; on the result step a fixed bottom primary "Ver no LigaMagic" within thumb reach.
- **FORM:** Card binder, my top grounded candidate (IMPECCABLE'S PICK), chosen by the user over the assigned roll. seed:2dee31b9c1b32c1d
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions
Dark-only vs light variant under store glare: decide at critique with the real screen.
