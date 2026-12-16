---
name: Liga-finder
description: Find the exact printing of a Magic card and open it on LigaMagic.
colors:
  page: "#15171c"
  panel: "#1b1e24"
  pocket-edge: "#2a2e36"
  ink: "#edeff2"
  muted: "#a3a9b3"
  pull: "#e8642c"
  pull-ink: "#15171c"
typography:
  title:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  input:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
  sub:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  label:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
  meta:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.3
    fontFeature: "tnum"
rounded:
  pocket: "4px"
  page: "6px"
  control: "10px"
  action: "12px"
  print: "14px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  binder-page:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.page}"
    padding: "10px"
  pocket:
    textColor: "{colors.muted}"
    rounded: "{rounded.pocket}"
    padding: "5px"
    height: "44px"
  input:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.input}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "48px"
  input-small:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-primary:
    backgroundColor: "{colors.pull}"
    textColor: "{colors.pull-ink}"
    rounded: "{rounded.action}"
    height: "56px"
  result-bar:
    backgroundColor: "{colors.page}"
    padding: "12px 12px calc(16px + env(safe-area-inset-bottom))"
---

# Design System: Liga-finder

## Overview

**Creative North Star: "The Trade Binder Page"**

The edition grid is a page of a trade binder. Every printing of a card sits in its own plastic pocket on a black page, and the player finds the right one by its art and frame, then pulls it out. Everything else on screen is the binder around those pockets: a dark page, faint sleeve edges, quiet grey labels. The card art is the only colour that matters until the player commits, and then one orange marks the pulled pocket and the single action that follows it.

The surface is a tool used standing up, one-handed, under store light, so it is dense, legible and plain. The type is the device's own UI face with tabular numerals for set code, collector number and year, because those numbers are what the player compares. The world refuses the dark-scanner-with-neon look and the generic rounded-card shop grid: no glow, no gradients beyond the sleeve sheen, no tinted or overlaid art.

**Key Characteristics:**
- Binder-page black ground, pockets as the only repeated object.
- Card art shown untinted and uncovered, always at the 63:88 card ratio.
- One orange, spent only on the pulled pocket and the primary action.
- The pull: a tapped pocket rises out of the page before the result opens.
- Tabular numerals on every set / number / year.
- Dark only for now (see Open decisions under Do's and Don'ts).

## Colors

A near-black neutral page with cool grey ink and a single warm orange used as a pointer, not a decoration.

### Primary
- **Pull Orange** (#e8642c): the pulled or suggested pocket's border, the primary "Ver no LigaMagic" button, the focus ring on those two, text selection and the input caret. Text on it is Pull Ink (#15171c), never white.

### Neutral
- **Binder-Page Black** (#15171c): the app ground, the sticky search band, the sticky year row and the fixed result bar.
- **Page Panel** (#1b1e24): the binder page behind the pockets, inputs and secondary buttons.
- **Pocket Edge** (#2a2e36): every 1px hairline: pocket borders, input and secondary button borders, the result bar's top rule.
- **Ink** (#edeff2): titles, input text, set codes inside pockets, focus ring on neutral controls.
- **Muted** (#a3a9b3): labels, notes, counts, the year row, pocket metadata, the app header and footer. Raised from the contract's #9AA0AA for contrast on the panel; do not lower it.

### Named Rules
**The One Orange Rule.** Pull Orange marks what the player has pulled or is about to act on, and nothing else. If an element is orange and is neither the pulled/suggested pocket nor the primary action (or its focus, selection or caret), it is wrong.

**The Untouched Art Rule.** Card art is never tinted, filtered, overlaid with text or badges, or cropped off its card ratio. State lives on the pocket around the art, never on the art.

## Typography

**UI Font:** system-ui (with -apple-system, Segoe UI, Roboto, sans-serif). It is the working face of a utility on the player's own phone; it carries no display role.

### Hierarchy
- **Title** (700, 1.375rem, line-height 1.2, balanced wrap): the card name above the binder and on the result.
- **Input** (400, 1.0625rem): the card-name field; the filter field drops to 1rem.
- **Primary action** (700, 1.0625rem): the "Ver no LigaMagic" label.
- **Body** (400, 1rem, line-height 1.5): notes, empty and error copy, result set line.
- **Sub** (400, 0.875rem): edition count, Portuguese name on the result.
- **Label** (400, 0.8125rem): field labels and the year row (year row adds 0.04em tracking and tabular numerals).
- **Meta** (400, 0.75rem, line-height 1.3, tabular numerals): pocket set code (bold, Ink) and "number · year" (Muted), one line each with ellipsis.
- **App name** (700, 0.9375rem, Muted): the header wordmark, deliberately quieter than the card title.

**The Tabular Numbers Rule.** Every set code, collector number and year renders with tabular numerals so columns of pockets compare at a glance.

## Layout

Single column, mobile-first from 360px, capped at 64rem and centred. Side gutter 12px. Vertical stack gap 12px. Spacing values in use: 2, 4, 6, 8, 10, 12, 16 and 24px, with 4 / 8 / 12 as the working rhythm.

- **Sticky search band** at the top (12px vertical padding, Binder-Page Black ground).
- **Year row** sticks directly beneath it and shows the year span of the pockets currently on screen (e.g. "2026" or "2024–2010").
- **The binder grid** reflows by whole pockets only: `repeat(auto-fill, minmax(min(30%, 160px), 1fr))`, 8px gaps, 10px page padding. Three pockets across on phones, more on wide screens. No breakpoints; the grid's own minmax is the breakpoint.
- **Result step:** centred column; the large print is height-bound (`min(44dvh, 446px)`) so the secondary actions stay above the fixed bar on short phones.
- **Fixed result bar** at the bottom with the primary action (max 40rem wide) inside thumb reach, honouring the safe-area inset. The page keeps 96px + safe-area bottom padding so content never hides under it.

## Elevation & Depth

Flat by default, with tonal layering (page, then panel, then pocket hairline). Shadow appears only when a card physically leaves the page.

### Shadow Vocabulary
- **Pull shadow** (`0 10px 18px rgb(0 0 0 / 0.5)`): a pulled, hovered, focused or suggested pocket.
- **Print shadow** (`0 16px 32px rgb(0 0 0 / 0.55)`): the large result print, the card held up off the binder.
- **Sleeve sheen** (`linear-gradient(180deg, rgb(255 255 255 / 0.1), rgb(255 255 255 / 0.02) 30%)`): the pocket face; light catching the top edge of the plastic. Not a shadow, and the only gradient in the system.

**The Out-of-the-Pocket Rule.** Only an object that has left its pocket casts a shadow. Panels, inputs, buttons and the result bar stay flat.

## Shapes

Small, honest radii that follow the physical objects: pockets and thumbnails 4px (a card corner at thumbnail scale), the binder page 6px, controls 10px, the primary action 12px, the large print 14px (a real card corner at that size). Borders are 1px Pocket Edge hairlines. Card imagery is always clipped to 63:88 (thumbnails) or 488:680 (result).

## Components

### Binder page and Pocket (signature)
*A plastic sleeve on a black page; you pull the print out by its art.*
- **Binder page:** Page Panel ground, 6px radius, 10px padding, grid of pockets with 8px gaps.
- **Pocket:** a full-width button, minimum 44px tall, 5px padding, 4px gap, 1px Pocket Edge border, 4px radius, sleeve-sheen face, Muted text. Contents: the art thumbnail (63:88, 4px radius; "Sem imagem" placeholder when art is missing), then set code in bold Ink and "number · year" in Muted.
- **Pulled state** (tap/active, keyboard focus, the suggested print via `aria-current`, hover on hover-capable pointers): rises 6px, border turns Pull Orange, gains the pull shadow, over 180ms on `cubic-bezier(0.16, 1, 0.3, 1)`. After a tap the pocket stays pulled for 180ms before the result opens. Focus adds a 3px Pull Orange outline at 2px offset.
- **Reduced motion:** no rise and no shadow; only the border turns orange, and the result opens immediately.

### Inputs
*A dark slot in the page, quiet until focused.*
Page Panel ground, Ink text, 1px Pocket Edge border, 10px radius, 14px side padding, 48px tall (filter variant 44px, 1rem). Placeholder in a dimmer grey; caret in Pull Orange. Focus: 3px Ink outline at 2px offset. Always paired with a visible Label above (6px gap).

### Buttons
- **Primary ("Ver no LigaMagic")**: *the one orange thing to press.* Full-width up to 40rem inside the fixed result bar, 56px tall, 12px radius, Pull Orange with Pull Ink text, 700 weight. It is a link (`target="_blank"`, `rel="noopener noreferrer"`). Focus: 3px Pull Orange outline at 2px offset.
- **Secondary ("Outras edições", "Buscar outra", "Tentar de novo", "Limpar filtro")**: *neutral and in-flow.* Page Panel ground, Ink text, 1px Pocket Edge border, 10px radius, 16px side padding, 44px tall. Hover: border lifts to Muted. Focus: 3px Ink outline at 2px offset.

### Result
The chosen print large (print radius, print shadow), then the Title, optional Portuguese name in Sub, the set line in Body Muted with the set code bold in Ink, then the secondary actions centred with 8px gaps.

### Status notes
Idle hint, "Buscando…", not-found and empty-filter notes are plain Muted Body paragraphs (`role="status"`); the network error switches to Ink text with `role="alert"` and a secondary retry button. No banners, boxes or icons.

## Do's and Don'ts

### Do:
- **Do** put new screens on Binder-Page Black (#15171c) with Page Panel (#1b1e24) for grouped content and 1px Pocket Edge (#2a2e36) hairlines.
- **Do** show card art untinted and uncovered at 63:88, with state carried by the pocket border and lift.
- **Do** keep every touch target at least 44px, and the primary action at 56px in the fixed bottom bar.
- **Do** set set codes, collector numbers and years in tabular numerals.
- **Do** reflow grids by whole pockets (`minmax(min(30%, 160px), 1fr)`), never by shrinking art below legibility.
- **Do** honour reduced motion by dropping transforms and shadows and keeping only the border change.
- **Do** keep Muted at #a3a9b3 or lighter on the panel.

### Don't:
- **Don't** use Pull Orange (#e8642c) for anything except the pulled/suggested pocket, the primary action, and their focus, selection and caret.
- **Don't** tint, filter, crop or overlay card art, or place badges on it.
- **Don't** add glow, neon or decorative gradients; the sleeve sheen is the only gradient.
- **Don't** give shadows to panels, inputs or buttons; only a pulled pocket and the result print lift.
- **Don't** use white text on Pull Orange; use Pull Ink (#15171c).

### Open decisions
- **Dark-only vs a light variant under store glare** is unresolved. The build ships dark only (`color-scheme: dark`). Decide at critique with a real phone under store light whether a light variant follows the system light mode.
