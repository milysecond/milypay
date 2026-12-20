---
version: alpha
name: Milysec / Milypay
description: "Lab register shared by Milysec (venture studio) and Milypay (a Milysec company). Mint green and purple on near-black, MoonWalk wordmark, Bricolage Grotesque headings, Inter body."
omitted:
  - section: spacing
    reason: "No spacing scale is defined in the press kit or the taste-catalogue stock take"
  - section: motion
    reason: "No motion tokens defined; only observed behaviours are described in prose"
colors:
  primary: "#08D592"
  primary-bright: "#14F195"
  primary-dim: "#059669"
  primary-hover: "#07C47F"
  on-primary: "#04120C"
  secondary: "#9C32DF"
  secondary-highlight: "#A93EE8"
  canvas: "#070A08"
  surface: "#0C100D"
  on-canvas: "#FFFFFF"
  on-canvas-muted: "#FFFFFF8C"
  hairline: "#FFFFFF14"
  wash-green: "#08D59214"
  light-canvas: "#F7F8F7"
  light-surface: "#FFFFFF"
  light-surface-secondary: "#F1F3F1"
  light-cream: "#EEF8F3"
  light-ink: "#0F172A"
  light-muted: "#64748B"
  light-hairline: "#0F172A1A"
typography:
  wordmark:
    fontFamily: MoonWalk
    fontWeight: 400
    letterSpacing: -0.05em
    fontFeature: '"kern" 1'
  headline-display:
    fontFamily: Bricolage Grotesque
    fontWeight: 600
    letterSpacing: -0.03em
  body-md:
    fontFamily: Inter
    fontFeature: '"ss01" 1, "cv11" 1'
  label-mono:
    fontFamily: ui-monospace
rounded:
  card: 2px
  md: 6px
  lg: 8px
  xxl: 16px
  full: 9999px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
  button-mono-solid:
    backgroundColor: "{colors.on-canvas}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    typography: "{typography.label-mono}"
  lab-panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
---

## Overview

Milysec (milysec.com) and Milypay (milypay.xyz) are one visual system, the "lab" register: high-information, dark by default, mint and purple on near-black, SVG and 3D marks rather than photography. Milysec is forced dark; Milypay has full light and dark token sets but currently renders dark.

Sources: taste-catalogue/current-brands.md (stock take of 31 Aug 2026, values copied from CSS custom properties, theme-color and the milysec.com/press and /assets kits) and taste-catalogue/likes/milysec.md, milypay.md. Font sizes and a spacing scale are not recorded there, so they are TBD.

## Colors

- `primary` mint #08D592 is the CTA and brand green. `primary-hover` #07C47F on buttons; `primary-bright` #14F195 and `primary-dim` #059669 are supporting greens.
- `secondary` purple #9C32DF is the accent; it is for status and gradient use, not a second CTA. `secondary-highlight` #A93EE8 appears in the glossy icon gradient.
- Brand gradient: green to purple (#08D592 to #9C32DF), used as a hairline under lockups and as accents.
- Dark: `canvas` #070A08, `surface` #0C100D, text white, muted text white at 55% (#FFFFFF8C), hairlines white at 8% (#FFFFFF14).
- Light: `light-canvas` #F7F8F7, white cards, ink #0F172A, muted #64748B.
- Text on green is `on-primary` #04120C.

## Typography

- **MoonWalk**: logo wordmark only (MILYSEC / MILYPAY). Never for headings or body.
- **Bricolage Grotesque**: headings and display, weights 500–800; display at 600 with -0.03em tracking.
- **Inter**: body and UI, weights 400–600; Milypay body enables ss01 and cv11.
- **System mono**: uppercase labels, facts and technical values, tracked about 0.10–0.14em, 9–11px.
- Type sizes for each level are TBD (not recorded in the sources).

## Layout

High density, not sparse hero marketing. Uppercase mono eyebrows, numbered "FIG."-style sections and small meta text are part of the existing lab look. Milysec is a studio narrative; Milypay is a product catalogue with per-call prices.

## Elevation & Depth

Mostly flat. Depth comes from tonal steps (canvas, panel) and hairline borders. Milypay primary buttons carry a green glow shadow (0 6px 20px #08D592 at 22%); dark bodies carry a soft radial green glow at the top. Light cards use a soft shadow (0 12px 32px #0F172A at 6%).

## Shapes

Buttons are 6px (`rounded.md`). Lab panels and cards are sharper: 0–2px. Pills (`full`) are for avatars and chips.

## Motion

Milysec uses pulse, ping, spin and fade-in-up, plus orbit and float animations in its embedded device widget. Milypay is essentially static: hover opacity and 150ms colour transitions.

## Voice & Content Strategy

Studio voice: "Ship with confidence", outcomes for leaders. Milypay: "Keep agent spend in AUD on every call." Spell it **Milypay**, never MilyPay.

## Components

- `button-primary`: mint fill, #04120C text, 6px radius.
- `button-mono-solid`: white fill on dark, 11px uppercase mono label tracked 0.12em, 6px radius.
- `lab-panel`: panel surface, 2px radius.
- Icons: 24 outline glyphs on a 16 grid, 1.25 stroke, round caps, brand green; purple only for status.
- Logo: 3D glossy green squircle with two stacked purple spheres. On dark or white backgrounds only; clear space equals the logo height on all sides.

## Do's and Don'ts

- Do keep Milysec and Milypay on the same tokens.
- Do use official lockups only, and credit and link milysec.com when reusing assets.
- Don't recolour, stretch, rotate or crop the mark, or add shadows, outlines or busy photo backgrounds.
- Don't set the wordmark in anything but MoonWalk, or use MoonWalk outside the logo.
- Don't treat ThreeUI Fragment Mono, Geist or Mulish stacks in Milysec CSS as brand; they are embedded-widget leakage.
