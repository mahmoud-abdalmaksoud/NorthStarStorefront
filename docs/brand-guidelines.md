# NorthStar Brand Guidelines

> Single source of truth for the NorthStar visual identity, color system, typography, spacing, motion, and component craftsmanship.

## 1. Brand Foundation

- **Brand Name:** NorthStar (`translate="no"`)
- **Domain:** Contemporary architectural everyday apparel storefront
- **Brand Personality:** Composed, architectural, luminous, precision-tailored, quietly authoritative
- **Visual Positioning:** Nordic architectural fashion house — crisp cool mineral alabaster grounds, elevated porcelain surfaces, deep Polaris midnight navy anchor, fjord slate interactive blue, and burnished celestial brass accents.
- **Design Philosophy:** Spend boldness in one place (the architectural split-stage campaign hero and full-bleed 4:5 lookbook photography); keep commerce workflows, forms, pricing, and fulfillment flows razor-clear, high-contrast, and frictionless.
- **Voice & Copy Principles:** Plain active verbs, sentence case, honest non-promotional storefront language, specific button labels, and actionable error/empty states.

## 2. Logo & Brand Mark

- **Symbol:** Four-point geometric Polaris compass star with an inner architectural diamond focal point (`public/northstar.svg` and `shop-icon[name="star"]`).
- **Wordmark:** `NorthStar` rendered in `DM Sans Variable` medium-semibold (`600`), tight optical tracking (`-0.03em`), paired with the Polaris mark.
- **Clear Space:** Minimum padding equal to 50% of the star emblem width on all sides.
- **Minimum Size:** 20px icon-only; 24px full wordmark height.
- **Incorrect Usage:** Never stretch, rotate arbitrarily, apply neon drop shadows, or place over busy photography without a contrast-verified backdrop.

## 3. Color System (WCAG 2.2 AA/AAA Verified)

### Brand & Accent Palette

| Token | Name | Hex | Usage | Contrast Verified |
| --- | --- | --- | --- | --- |
| `--ns-navy-900` | Polaris Midnight | `#0F1D32` | Primary CTAs, hero architectural stage, selected chips | 16.91:1 with `#FFFFFF` |
| `--ns-navy-800` | Polaris Deep | `#132540` | Primary active states | 15.2:1 with `#FFFFFF` |
| `--ns-navy-700` | Polaris Hover | `#1B3152` | Primary button hover | 13.06:1 with `#FFFFFF` |
| `--ns-navy-600` | Fjord Slate | `#264773` | Interactive links, active nav indicator, brand accents | 9.41:1 on `#FFFFFF` |
| `--ns-brass-700` | Burnished Brass | `#9A5B13` | Focus rings, star ratings, sale/editorial highlights (Light) | 5.41:1 on `#FFFFFF` |
| `--ns-brass-400` | Polar Starlight | `#E2B66A` | Focus rings & brass accents on dark surfaces (Hero / Dark mode) | 8.96:1 on `#0F1D32` |

### Neutral & Surface Palette (Light Theme — Default)

| Token | Role | Hex | Contrast vs Primary Ink |
| --- | --- | --- | --- |
| `--bg-canvas` | Page ground (Alabaster Mist) | `#F5F6F8` | 16.41:1 |
| `--bg-surface` | Cards, forms, masthead, inputs (Porcelain) | `#FFFFFF` | 17.75:1 |
| `--bg-subtle` | Secondary panels, footer, media stage (Glacier Stone) | `#ECEFF4` | 15.3:1 |
| `--text-primary` | Headings & primary copy (Obsidian Slate) | `#101828` | — |
| `--text-secondary` | Descriptions, metadata, labels (Slate 600) | `#4B5768` | 7.34:1 on `#FFFFFF` |
| `--text-tertiary` | Captions & placeholders (Slate 500) | `#5E6B7E` | 5.41:1 on `#FFFFFF` |
| `--border-subtle` | Structural dividers & card hairlines | `#DDE3EC` | — |
| `--border-control` | Form inputs, checkboxes, button outlines | `#8290A4` | 3.24:1 UI contrast |

### Dark Theme Parity (`[data-theme="dark"]`)

| Token | Role | Hex | Contrast Verified |
| --- | --- | --- | --- |
| `--bg-canvas` | Deep Midnight Ground | `#0B121E` | 17.17:1 with `#F2F5FA` |
| `--bg-surface` | Elevated Midnight Card | `#121C2E` | 15.61:1 with `#F2F5FA` |
| `--bg-subtle` | Recessed Surface | `#19263D` | 13.4:1 with `#F2F5FA` |
| `--text-primary` | Crisp Ice White | `#F2F5FA` | — |
| `--text-secondary` | Cool Mist Slate | `#A5B4C9` | 8.10:1 on `#121C2E` |
| `--text-brand` | Luminous Fjord | `#89B8F8` | 8.35:1 on `#121C2E` |
| `--action-primary-bg` | Porcelain Primary CTA | `#EEF2F8` | 15.05:1 with `#0F1D32` |

### Semantic Status Palette

| Status | Light Text | Light Surface | Light Border | Dark Text | Dark Surface |
| --- | --- | --- | --- | --- | --- |
| Success | `#155E3E` | `#EAF6F0` | `#A7D7C0` | `#7EE2B8` | `#0F2A20` |
| Warning | `#854D0E` | `#FEF7E6` | `#E8CA82` | `#FCD34D` | `#33250B` |
| Danger | `#A61B29` | `#FDF0F1` | `#E8B2B8` | `#FCA5AF` | `#341319` |
| Info / Progress | `#1D467A` | `#ECF3FC` | `#B3CBEB` | `#93C5FD` | `#13253E` |

## 4. Typography System

- **Primary & Display Typeface:** `DM Sans Variable` (self-hosted via `@fontsource-variable/dm-sans`, respecting `font-src 'self'`).
- **Monospace Typeface (Order/Tracking/SKU codes):** `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`.
- **Optical Sizing & Features:** `font-optical-sizing: auto`; `font-variant-numeric: tabular-nums` for prices, quantities, counts, and receipts; `text-wrap: balance` on headings.
- **Scale:**
  - Hero Display: `clamp(2.5rem, 5.2vw, 4.125rem)` / weight `600` / line-height `1.04` / tracking `-0.032em`
  - Page H1: `clamp(2rem, 3.6vw, 2.875rem)` / weight `600` / line-height `1.1` / tracking `-0.028em`
  - Section H2: `clamp(1.5rem, 2.4vw, 2rem)` / weight `600` / line-height `1.18` / tracking `-0.022em`
  - Card / Sub-section H3: `1.0625rem` / weight `600` / line-height `1.35` / tracking `-0.01em`
  - Body: `1rem` / weight `400` / line-height `1.6`
  - Small / Meta: `0.875rem` / weight `450` / line-height `1.45`
  - Caption / Badge: `0.8125rem` / weight `600` / line-height `1.3`

## 5. Layout, Spacing, Shape & Motion

- **Spacing Scale:** Strict 4px (`0.25rem`) geometric progression (`--space-1` through `--space-24`).
- **Container:** `82rem` max-width with fluid `--gutter: clamp(1rem, 3vw, 2.25rem)`.
- **Breakpoints:** Mobile `360px` (`< 36rem`), Small Tablet `576px` (`36rem`), Tablet/Compact Desktop `864px` (`54rem`), Desktop `1152px` (`72rem`), Wide `1440px+`.
- **Border Radii Hierarchy:** `4px` badges, `6px` inputs & buttons, `10px` cards & dropdowns, `14px` hero & major containers, `9999px` pills & icon badges.
- **Motion & Reduced-Motion Tiering:** Compositor-only `transform` and `opacity` (120–240ms, `cubic-bezier(0.16, 1, 0.3, 1)`). Under `prefers-reduced-motion: reduce`, spatial transforms and loops are removed (Tier 1/2), while subtle opacity, color, focus-ring, and progress cues remain legible (Tier 3).
