# ShopWithBNS Design Handbook

**Version 1.0 · December 2026 · For the Next.js storefront, the Vite ERP and the shared `packages/ui` component library**

## Summary

This handbook is the single source of truth for every colour, font, spacing value, radius, shadow and component state used across ShopWithBNS. It is built from the four client-approved colours (Gold `#DDC771`, Forest Green `#2D6C4E`, Off-White `#F3F2ED`, Warm Sand `#E2D9BE`) and the two client-approved typefaces (Cormorant Garamond and Montserrat), and extends them into a complete, accessible system of about 40 tokens. Every value here maps directly to a CSS custom property and a Tailwind token, so design and code never drift. Nothing in this document is decorative advice; every number is one a developer can paste.

The brand mood is **a heritage shop outside a temple**: warm, unhurried, trustworthy, slightly ceremonial. Not a startup, not a bazaar. The palette is deliberately low-saturation with one gold accent so product photography (jewellery, poshaks, idols) carries the colour.

---

## 1. Brand foundations

### 1.1 Who this is for

Bhatia Novelty Store (BNS) has sold devotional goods, imitation jewellery, Thakurji Shringar and kids' stationery outside Shreenathji Mandir, Nathdwara for years. The website is the shop's digital counter. Customers are mostly Indian devotees and families, many on mid-range Android phones, often arriving via WhatsApp links, YouTube and search. The ERP users are the owner and a small team.

### 1.2 Design principles

| Principle                 | What it means in practice                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Warm, not loud**        | Cream and sand backgrounds, deep green as the anchor. Gold appears in small doses. No pure white pages, no pure black text.       |
| **Product first**         | UI colours stay quiet so idols, jewellery and fabric photography stand out. Never put a saturated colour next to a product image. |
| **Heritage with clarity** | Cormorant Garamond for the voice, Montserrat for everything that must be read fast (prices, buttons, labels, tables).             |
| **One system, two apps**  | Storefront and ERP use the same tokens. The ERP uses a denser scale and more neutrals, but never different colours.               |
| **Accessible by default** | Every text/background pair in this document passes WCAG AA. Combinations that fail are listed as forbidden.                       |

### 1.3 What "not AI slop" means here

Avoid: purple-to-blue gradients, glassmorphism, oversized rounded pills everywhere, glowing drop shadows, Inter/Poppins as the display font, emoji in UI, stock "3D blob" illustrations, rainbow category chips.

Do instead: flat warm surfaces, thin 1px borders in sand, generous whitespace, serif display type at large sizes with tight tracking, a single gold hairline rule as the recurring motif, real product photography on cream backgrounds.

---

## 2. Colour system

### 2.1 Client-approved brand colours

These four are fixed. They are not to be altered, only extended.

| Token         | Name         | HEX       | RGB           | HSL            | CMYK (approx.) | Role                                                       |
| ------------- | ------------ | --------- | ------------- | -------------- | -------------- | ---------------------------------------------------------- |
| `brand-gold`  | Temple Gold  | `#DDC771` | 221, 199, 113 | 48°, 61%, 65%  | 0, 10, 49, 13  | Accent, highlights, ratings, badges, hairline rules        |
| `brand-green` | Forest Green | `#2D6C4E` | 45, 108, 78   | 151°, 41%, 30% | 58, 0, 28, 58  | Primary action, brand anchor, header, footer               |
| `brand-cream` | Off-White    | `#F3F2ED` | 243, 242, 237 | 50°, 20%, 94%  | 0, 0, 2, 5     | Page background                                            |
| `brand-sand`  | Warm Sand    | `#E2D9BE` | 226, 217, 190 | 45°, 38%, 82%  | 0, 4, 16, 11   | Section backgrounds, borders, dividers, secondary surfaces |

**Why these work together.** Green and gold sit roughly opposite each other on the colour wheel (a split-complementary pair around the yellow-green axis), so they create contrast without clashing. Cream and sand are tints of the same warm yellow hue as the gold, which is what makes the whole system feel like one material rather than four swatches.

### 2.2 Extended green scale (primary)

Built around `#2D6C4E` as the 600 step. Use for buttons, links, active states, header and footer.

| Token       | HEX       | Use                                                       |
| ----------- | --------- | --------------------------------------------------------- |
| `green-50`  | `#EEF5F1` | Success background tint, selected row tint in ERP         |
| `green-100` | `#D6E7DD` | Hover tint on green-outlined elements, subtle badges      |
| `green-200` | `#AFD0BC` | Disabled green fill, chart secondary                      |
| `green-300` | `#7FB497` | Focus ring on dark backgrounds                            |
| `green-400` | `#4F9471` | Hover for links on dark surfaces                          |
| `green-500` | `#3A7E5C` | Primary button hover                                      |
| `green-600` | `#2D6C4E` | **Brand green. Primary button, link, active nav, header** |
| `green-700` | `#245940` | Primary button pressed, footer background                 |
| `green-800` | `#1B4631` | Dark hero overlays, ERP sidebar                           |
| `green-900` | `#133324` | Deepest surface, text on gold when green-600 is too light |

### 2.3 Extended gold scale (accent)

Built around `#DDC771` as the 400 step. Gold is an accent and a surface colour; it is **never body text** (see 2.8).

| Token      | HEX       | Use                                                                       |
| ---------- | --------- | ------------------------------------------------------------------------- |
| `gold-50`  | `#FBF8EC` | Promo banner background, "Festive" section tint                           |
| `gold-100` | `#F5EFD2` | Badge background, highlight row                                           |
| `gold-200` | `#EDE2AD` | Hover on gold surfaces                                                    |
| `gold-300` | `#E5D48F` | Rating stars (filled)                                                     |
| `gold-400` | `#DDC771` | **Brand gold. Hairline rules, icons, badge fills, price-drop highlights** |
| `gold-500` | `#C9B05A` | Gold on cream where the 400 is too pale for 3:1 graphic contrast          |
| `gold-600` | `#A8903F` | Gold text on cream (large text only, 18px+)                               |
| `gold-700` | `#80692A` | Gold text on cream at any size (passes AA 4.5:1)                          |
| `gold-800` | `#5A491C` | Deep gold for headings on gold-50                                         |

### 2.4 Neutral scale (warm greys)

No cool greys anywhere. Every neutral is pulled toward the sand hue so text and borders feel like the same ink on the same paper.

| Token         | HEX       | Use                                                 |
| ------------- | --------- | --------------------------------------------------- |
| `neutral-0`   | `#FFFFFF` | Product image backgrounds, cards on cream, inputs   |
| `neutral-50`  | `#F3F2ED` | **Brand cream. Page background**                    |
| `neutral-100` | `#EBE8DF` | Alternate section background, table header          |
| `neutral-200` | `#E2D9BE` | **Brand sand. Borders, dividers, skeleton loaders** |
| `neutral-300` | `#CFC6AB` | Border hover, disabled text on dark                 |
| `neutral-400` | `#A89F86` | Placeholder text, disabled text                     |
| `neutral-500` | `#7D7560` | Secondary text, captions, metadata                  |
| `neutral-600` | `#5C553F` | Tertiary headings, table body text in ERP           |
| `neutral-700` | `#3F3A2B` | Body text (default)                                 |
| `neutral-800` | `#2A2619` | Headings                                            |
| `neutral-900` | `#1A170F` | Display headings, maximum contrast text             |

### 2.5 Semantic colours

Functional colours are harmonised to the warm palette. Success uses the brand green so "added to cart" and "order confirmed" feel like the brand, not a generic toast.

| Token     | HEX       | Background tint | Text on tint | Use                                             |
| --------- | --------- | --------------- | ------------ | ----------------------------------------------- |
| `success` | `#2D6C4E` | `#EEF5F1`       | `#1B4631`    | Order confirmed, in stock, payment captured     |
| `warning` | `#B7791F` | `#FBF3E3`       | `#6B4610`    | Low stock (≤5), pending payment, COD limit      |
| `error`   | `#A33A2E` | `#F9ECEA`       | `#6E2219`    | Out of stock, failed payment, validation errors |
| `info`    | `#3B6A8A` | `#EAF1F6`       | `#24435A`    | Shipping notes, informational banners           |

### 2.6 Surface roles

Map every background in the product to one of these. Do not invent new greys.

| Role                               | Token              | HEX                      |
| ---------------------------------- | ------------------ | ------------------------ |
| Page                               | `surface-page`     | `#F3F2ED`                |
| Card / panel                       | `surface-card`     | `#FFFFFF`                |
| Raised section (alternate bands)   | `surface-alt`      | `#EBE8DF`                |
| Featured section (festive, offers) | `surface-featured` | `#FBF8EC`                |
| Dark band (footer, hero overlay)   | `surface-dark`     | `#245940`                |
| Input field                        | `surface-input`    | `#FFFFFF`                |
| Overlay / scrim                    | `surface-scrim`    | `rgba(26, 23, 15, 0.55)` |

### 2.7 Contrast and accessibility report

Contrast ratios are computed against WCAG 2.1. AA requires 4.5:1 for normal text, 3:1 for large text (18px regular / 14px bold and above) and for UI component boundaries.

| Foreground            | Background          | Ratio  | Normal text | Large text | Verdict                                                           |
| --------------------- | ------------------- | ------ | ----------- | ---------- | ----------------------------------------------------------------- |
| `neutral-700` #3F3A2B | cream #F3F2ED       | 10.4:1 | AAA         | AAA        | Default body                                                      |
| `neutral-800` #2A2619 | cream #F3F2ED       | 13.6:1 | AAA         | AAA        | Headings                                                          |
| `neutral-500` #7D7560 | cream #F3F2ED       | 4.6:1  | AA          | AAA        | Secondary text (minimum)                                          |
| `neutral-400` #A89F86 | cream #F3F2ED       | 2.7:1  | Fail        | Fail       | Placeholders only, never real content                             |
| `green-600` #2D6C4E   | cream #F3F2ED       | 5.9:1  | AA          | AAA        | Links, labels                                                     |
| `green-600` #2D6C4E   | white #FFFFFF       | 6.4:1  | AA          | AAA        | Links on cards                                                    |
| white #FFFFFF         | `green-600` #2D6C4E | 6.4:1  | AA          | AAA        | Primary button text                                               |
| white #FFFFFF         | `green-700` #245940 | 8.3:1  | AAA         | AAA        | Footer text                                                       |
| cream #F3F2ED         | `green-800` #1B4631 | 10.6:1 | AAA         | AAA        | Hero overlay text                                                 |
| `gold-400` #DDC771    | `green-700` #245940 | 5.0:1  | AA          | AAA        | Gold accents on dark green                                        |
| `gold-400` #DDC771    | `green-800` #1B4631 | 6.4:1  | AA          | AAA        | Gold headline accent in hero                                      |
| `gold-400` #DDC771    | cream #F3F2ED       | 1.5:1  | Fail        | Fail       | **Never as text on light**                                        |
| `gold-700` #80692A    | cream #F3F2ED       | 4.7:1  | AA          | AAA        | Gold text on light surfaces                                       |
| `green-900` #133324   | `gold-400` #DDC771  | 8.6:1  | AAA         | AAA        | Text on gold badges                                               |
| `neutral-900` #1A170F | `gold-400` #DDC771  | 10.9:1 | AAA         | AAA        | Text on gold badges (alt)                                         |
| `error` #A33A2E       | cream #F3F2ED       | 5.8:1  | AA          | AAA        | Error text                                                        |
| `warning` #B7791F     | cream #F3F2ED       | 3.3:1  | Fail        | AA         | Warning icons and large labels only; use `#6B4610` for small text |

### 2.8 Colour rules

1. **Gold is never small text on a light surface.** Use `gold-700` for text, `gold-400` for icons, rules, fills and stars.
2. **Primary buttons are always green-600 with white text.** There is no gold button. Gold buttons on cream fail contrast and cheapen the brand.
3. **Maximum one gold element per viewport section.** A hairline rule, a badge, or a star row. Not all three.
4. **Pure black `#000000` is never used.** Deepest text is `neutral-900`.
5. **Pure white is only for cards, inputs and image backgrounds**, never as the page background.
6. **Error and warning never appear on a dark green surface.** Move the message to a light panel.
7. **Approximate layout balance:** 60% cream/white surfaces, 25% sand and neutral text, 10% green, 5% gold.
8. **Dark mode is out of scope for v1.** The ERP uses a light theme with a `green-800` sidebar.

---

## 3. Typography

### 3.1 Typefaces

| Role                 | Family                 | Source       | Weights to load                 | Fallback stack                                            |
| -------------------- | ---------------------- | ------------ | ------------------------------- | --------------------------------------------------------- |
| Display and headings | **Cormorant Garamond** | Google Fonts | 500, 600, 700 (plus 500 italic) | `"Cormorant Garamond", Georgia, "Times New Roman", serif` |
| Body, UI, numbers    | **Montserrat**         | Google Fonts | 400, 500, 600, 700              | `Montserrat, "Segoe UI", Roboto, Arial, sans-serif`       |

Load via `next/font/google` in the storefront (self-hosted, zero layout shift) and via the Google Fonts CSS link in the ERP. Use `font-display: swap`. Load only the weights listed above; each extra weight costs roughly 20 to 40 KB.

Cormorant Garamond is light at small sizes. **Never use it below 20px, and never for prices, buttons, form labels, tables or body copy.** Montserrat handles all of those.

Enable `font-variant-numeric: tabular-nums` on prices, order tables and stock counts so digits align.

### 3.2 Type scale: storefront

Base 16px, ratio 1.25 (major third). Desktop sizes given; mobile sizes in brackets.

| Token          | Font       | Size        | Line height | Weight | Letter spacing                          | Use                                            |
| -------------- | ---------- | ----------- | ----------- | ------ | --------------------------------------- | ---------------------------------------------- |
| `display-xl`   | Cormorant  | 64px (40px) | 1.05        | 600    | -0.02em                                 | Hero headline only                             |
| `display-lg`   | Cormorant  | 48px (34px) | 1.1         | 600    | -0.015em                                | Section titles on home                         |
| `heading-1`    | Cormorant  | 40px (30px) | 1.15        | 600    | -0.01em                                 | Product name on PDP, category page title       |
| `heading-2`    | Cormorant  | 32px (26px) | 1.2         | 600    | 0                                       | Sub-sections, modal titles                     |
| `heading-3`    | Cormorant  | 24px (22px) | 1.3         | 600    | 0                                       | Card group titles, FAQ questions               |
| `heading-4`    | Montserrat | 18px (17px) | 1.4         | 600    | 0                                       | Product card name, sidebar headings            |
| `body-lg`      | Montserrat | 18px (17px) | 1.6         | 400    | 0                                       | Intro paragraphs, About page                   |
| `body`         | Montserrat | 16px        | 1.6         | 400    | 0                                       | Default body, product description              |
| `body-sm`      | Montserrat | 14px        | 1.5         | 400    | 0                                       | Metadata, helper text, breadcrumbs             |
| `caption`      | Montserrat | 12px        | 1.4         | 500    | 0.02em                                  | Timestamps, legal, image captions              |
| `overline`     | Montserrat | 12px        | 1.2         | 600    | 0.12em, uppercase                       | Eyebrow labels ("New arrival", "Shop by size") |
| `price-lg`     | Montserrat | 28px (24px) | 1.1         | 700    | -0.01em, tabular                        | PDP price                                      |
| `price`        | Montserrat | 18px        | 1.2         | 600    | 0, tabular                              | Card price                                     |
| `price-strike` | Montserrat | 14px        | 1.2         | 400    | 0, tabular, line-through, `neutral-500` | MRP when discounted                            |
| `button`       | Montserrat | 15px        | 1           | 600    | 0.01em                                  | All buttons                                    |
| `label`        | Montserrat | 14px        | 1.2         | 500    | 0                                       | Form labels                                    |

### 3.3 Type scale: ERP

The ERP is dense. Base is 14px. Cormorant appears only in the page title.

| Token         | Font                                        | Size | Line height | Weight                | Use                                   |
| ------------- | ------------------------------------------- | ---- | ----------- | --------------------- | ------------------------------------- |
| `erp-title`   | Cormorant                                   | 28px | 1.2         | 600                   | Page title ("Orders", "Inventory")    |
| `erp-heading` | Montserrat                                  | 16px | 1.4         | 600                   | Card and panel titles                 |
| `erp-body`    | Montserrat                                  | 14px | 1.5         | 400                   | Default                               |
| `erp-table`   | Montserrat                                  | 13px | 1.4         | 400, tabular          | Table cells                           |
| `erp-label`   | Montserrat                                  | 12px | 1.2         | 500, 0.04em uppercase | Column headers, form labels           |
| `erp-mono`    | `"JetBrains Mono", ui-monospace, monospace` | 13px | 1.4         | 400                   | SKUs, order IDs, Razorpay payment IDs |

### 3.4 Typography rules

1. Headings use sentence case ("Shop by size"), not Title Case, not ALL CAPS. The only uppercase is the `overline` token.
2. Maximum line length for body text is 68 characters (`max-width: 68ch`).
3. Product names on cards clamp to 2 lines (`line-clamp-2`); descriptions on cards are not shown.
4. The rupee symbol is typed as `₹` with no space before the number: `₹499`, never `Rs. 499` or `₹ 499`. Thousands use Indian grouping: `₹1,24,999`.
5. Hindi or transliterated product terms (Poshak, Mukut, Singhasan) are set in Montserrat like any other word; no italics.
6. Cormorant italic 500 is permitted only for one short pull-quote or tagline per page.

---

## 4. Spacing, layout and shape

### 4.1 Spacing scale

4px base. Tailwind defaults map directly.

| Token      | Value | Typical use                                     |
| ---------- | ----- | ----------------------------------------------- |
| `space-1`  | 4px   | Icon-to-label gap                               |
| `space-2`  | 8px   | Inside chips, between inline elements           |
| `space-3`  | 12px  | Input padding (vertical), card inner gaps       |
| `space-4`  | 16px  | Default component padding, grid gutter (mobile) |
| `space-5`  | 20px  | Card padding                                    |
| `space-6`  | 24px  | Grid gutter (desktop), between form fields      |
| `space-8`  | 32px  | Between component groups                        |
| `space-10` | 40px  | Section inner padding (mobile)                  |
| `space-12` | 48px  | Between major blocks                            |
| `space-16` | 64px  | Section padding (desktop)                       |
| `space-20` | 80px  | Hero vertical padding                           |
| `space-24` | 96px  | Between home page sections (desktop)            |

### 4.2 Grid and breakpoints

| Breakpoint | Min width | Columns | Gutter | Container max   |
| ---------- | --------- | ------- | ------ | --------------- |
| `xs`       | 0         | 4       | 16px   | 100% minus 32px |
| `sm`       | 640px     | 6       | 16px   | 100% minus 48px |
| `md`       | 768px     | 8       | 24px   | 100% minus 48px |
| `lg`       | 1024px    | 12      | 24px   | 960px           |
| `xl`       | 1280px    | 12      | 24px   | 1200px          |
| `2xl`      | 1536px    | 12      | 32px   | 1320px          |

Product grids: 2 columns at `xs`, 3 at `md`, 4 at `lg` and above. Never 5 or more; the product images get too small for jewellery detail.

ERP: fixed 240px sidebar (`green-800`), collapsible to 64px icon rail below 1280px. Content area has 24px padding and no max width.

### 4.3 Border radius

Restrained. The brand is heritage, not bubbly.

| Token         | Value  | Use                                                  |
| ------------- | ------ | ---------------------------------------------------- |
| `radius-none` | 0      | Product images in grid, hero images, hairline rules  |
| `radius-sm`   | 4px    | Inputs, chips, table cells, ERP everything           |
| `radius-md`   | 6px    | Buttons, cards, dropdowns                            |
| `radius-lg`   | 10px   | Modals, drawers, large promo cards                   |
| `radius-full` | 9999px | Avatar, quantity stepper, size selector circles only |

No pill-shaped buttons. Primary buttons are `radius-md`.

### 4.4 Borders and dividers

- Default border: `1px solid #E2D9BE` (sand)
- Hover border: `1px solid #CFC6AB`
- Focus border: `1px solid #2D6C4E` plus focus ring (see 4.6)
- Section divider: `1px solid #E2D9BE`
- **Brand motif:** a 2px gold rule, 48px wide, `#DDC771`, centred or left-aligned under section titles. This is the one decorative element that repeats across the site.

### 4.5 Shadows

Warm, soft, low. Shadows use the neutral-900 hue, never grey-black.

| Token       | Value                             | Use                              |
| ----------- | --------------------------------- | -------------------------------- |
| `shadow-xs` | `0 1px 2px rgba(26,23,15,0.06)`   | Cards at rest                    |
| `shadow-sm` | `0 2px 8px rgba(26,23,15,0.08)`   | Card hover, dropdowns            |
| `shadow-md` | `0 6px 20px rgba(26,23,15,0.10)`  | Sticky add-to-cart bar, popovers |
| `shadow-lg` | `0 16px 40px rgba(26,23,15,0.14)` | Modals, drawers                  |

No coloured glows. No inner shadows.

### 4.6 Focus states

All interactive elements: `outline: 2px solid #2D6C4E; outline-offset: 2px`. On dark green surfaces: `outline-color: #DDC771`. Use `:focus-visible` so mouse clicks do not show the ring.

### 4.7 Motion

| Token           | Value                        | Use                             |
| --------------- | ---------------------------- | ------------------------------- |
| `duration-fast` | 120ms                        | Hover colour changes, toggles   |
| `duration-base` | 200ms                        | Dropdowns, tooltips, card lift  |
| `duration-slow` | 320ms                        | Drawers, modals, carousel slide |
| `ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Everything                      |

Respect `prefers-reduced-motion`: disable carousel autoplay and reduce all durations to 0.

---

## 5. Component specifications

Every component below lives in `packages/ui` and is used by both apps. States listed are mandatory.

### 5.1 Buttons

| Variant                | Background  | Text        | Border          | Hover         | Pressed        | Disabled                                       |
| ---------------------- | ----------- | ----------- | --------------- | ------------- | -------------- | ---------------------------------------------- |
| Primary                | `green-600` | white       | none            | `green-500`   | `green-700`    | `green-200` bg, white text, cursor not-allowed |
| Secondary              | transparent | `green-600` | 1px `green-600` | `green-50` bg | `green-100` bg | `neutral-300` border and text                  |
| Tertiary / ghost       | transparent | `green-600` | none            | `green-50` bg | `green-100` bg | `neutral-400` text                             |
| Destructive (ERP only) | `error`     | white       | none            | `#8F3228`     | `#6E2219`      | `#D9A9A3`                                      |
| On-dark (footer, hero) | `gold-400`  | `green-900` | none            | `gold-300`    | `gold-500`     | `gold-200` at 60% opacity                      |

Sizes: `sm` 36px height / 12px horizontal padding; `md` 44px / 20px (default, meets 44px touch target); `lg` 52px / 28px (hero and PDP add-to-cart). Font: `button` token. Loading state shows a 16px spinner replacing the label, width locked, button disabled; this is the frontend half of the double-click rule.

### 5.2 Inputs

Height 44px (`md`), 36px (`sm`, ERP). Background white, border sand, radius `sm`, padding 12px, text `body` in `neutral-800`. Placeholder `neutral-400`. Label above in `label` token, `neutral-700`. Helper text `body-sm` in `neutral-500`. Error state: border and helper text `error`, with an icon. Required asterisk in `error` colour.

Quantity stepper: `radius-full` container, minus and plus buttons 36px, number in `price` token tabular. Minus is disabled at 1; plus is disabled at available stock. The value is read-only text, not a free input.

### 5.3 Product card

- Container: white, `radius-md`, `shadow-xs`, border none; hover `shadow-sm` and image scale 1.03 over `duration-base`.
- Image: 4:5 aspect ratio, `radius-none` inside the card's clipped top, background `neutral-50`. Second image on hover if available.
- Badges (top-left, stacked, max 2): "New" `green-600` bg white text; "Sale" `gold-400` bg `green-900` text; "Few left" `warning` tint; "Sold out" `neutral-700` bg white text. `caption` token, `radius-sm`, 4px 8px padding.
- Wishlist icon: top-right, 36px circle white, heart outline `neutral-700`, filled `error` when saved.
- Body padding 16px: overline category (`overline`, `neutral-500`), name (`heading-4`, `neutral-800`, 2-line clamp), rating row (gold-300 stars 14px, count in `body-sm` `neutral-500`), price row (`price` in `neutral-900`, `price-strike` to its right, discount percent in `green-600` `caption`).
- Size hint for Shringar: "Sizes 0–6" in `body-sm` `neutral-500`.
- Add to cart appears on hover (desktop) or always (mobile) as a full-width secondary button.

### 5.4 Category tile and mega-menu

Category tile: square image, `radius-md`, scrim gradient from transparent to `rgba(26,23,15,0.6)` at bottom, label in `heading-3` white, count in `body-sm` cream.

Mega-menu: white panel, `shadow-md`, top border 2px `gold-400`. Column headings `overline` in `green-600`. Links `body-sm` `neutral-700`, hover `green-600` with underline. Featured image on the right. The four verticals (Jewellery, Thakurji Shringar, Divine Idols, Kids Stationery) are top-level; facets (by type, by deity, by size, by material, by price) are columns.

### 5.5 Hero carousel

Full-bleed, 16:9 on desktop and 4:5 on mobile. Image with `green-900` scrim at 35% opacity. Eyebrow `overline` in `gold-400`, headline `display-xl` in cream, sub in `body-lg` cream at 85% opacity, one primary button (on-dark variant, gold) and optional ghost link. Dots bottom-centre: 8px, `neutral-0` at 50%, active `gold-400`, 24px wide. Autoplay 6s, pauses on hover and on reduced-motion.

### 5.6 Navigation header

Two rows. Top bar 36px, `green-700` background, cream `caption` text: shipping promise left, phone number and "Video Call" link right. Main bar 72px, white, border-bottom sand: logo left, search centre (max 560px), icons right (account, wishlist, cart with `gold-400` count badge). Category row 44px below, `overline` links in `neutral-700`, active underline 2px `green-600`. Sticky main bar on scroll with `shadow-xs`.

### 5.7 Search bar

Input 48px, white, border sand, `radius-md`, search icon left in `neutral-500`. Results panel: white, `shadow-md`, grouped sections with `overline` headings ("Products", "Categories", "Did you mean"). Product rows show 48px thumbnail, name `body-sm`, price `price` small. Matched substring highlighted with `gold-100` background. Keyboard navigable; arrow keys move, Enter selects, Escape closes.

### 5.8 Price and stock display

- In stock: `success` dot 8px plus "In stock" `body-sm`.
- Low stock: `warning` dot plus "Only 3 left".
- Out of stock: `neutral-500` text "Sold out", add-to-cart replaced by secondary "Notify me".
- Discount: current price `price-lg` `neutral-900`, MRP `price-strike`, "Save ₹200 (29%)" in `green-600` `body-sm`. Inclusive-of-GST note in `caption` `neutral-500`.

### 5.9 Toasts and alerts

Toast: bottom-centre on mobile, bottom-right on desktop, white, `radius-md`, `shadow-md`, 4px left border in the semantic colour, icon, `body-sm` text, dismiss icon. Auto-dismiss 4s except errors. Inline alert: semantic tint background, semantic dark text, `radius-sm`, 12px 16px padding.

### 5.10 Tables (ERP)

Header row `neutral-100` background, `erp-label` text `neutral-600`. Body `erp-table` `neutral-800`, row height 44px, row border-bottom 1px `neutral-100`, hover `green-50`, selected `green-100`. Numeric columns right-aligned, tabular. Status chips: `radius-sm`, semantic tint and text, `caption` token: Paid (success), Pending (warning), Failed (error), Shipped (info), Delivered (success), Cancelled (neutral-200 bg, neutral-700 text).

### 5.11 Footer

`green-700` background, 4 columns of links in cream `body-sm`, column headings `overline` in `gold-400`. Business profile block (one source of truth: address, phone, hours) in cream. Newsletter input white with on-dark gold button. Bottom bar `green-800` with copyright and payment icons (Razorpay, UPI, cards) in monochrome cream. 2px gold rule between main footer and bottom bar.

---

## 6. Imagery and iconography

### 6.1 Product photography

- Background: `#F3F2ED` cream or pure white, never grey, never gradient. One background per category for consistency; cream for idols and Shringar, white for jewellery and stationery.
- Aspect ratio: 4:5 for all catalogue images; 1:1 crop for thumbnails and search results.
- Lighting: soft, warm, from upper-left. No hard shadows, no reflections on brass or ashtadhatu idols that hide detail.
- Every variant (each poshak size, each colour) gets its own image. Minimum 1200px on the long edge; serve via the image CDN at 400, 800 and 1200.
- Lifestyle shots: a Laddu Gopal in a home temple, jewellery on a hand or neck, stationery on a desk. Warm wood, marigold, brass and cream in the scene; no saturated blue or magenta props.

### 6.2 Illustration and pattern

One optional pattern: a thin line-art lotus or paisley in `gold-400` at 8% opacity, used only as a section background texture on `surface-featured`. No 3D illustrations, no clipart deities, no gradient blobs.

### 6.3 Icons

Lucide icon set (ships with shadcn/ui), 1.5px stroke, 20px default, 24px in header. Colour inherits from text. No filled icons except the wishlist heart when active and rating stars.

---

## 7. Design tokens for code

### 7.1 CSS custom properties

Place in `packages/config/tokens.css` and import once in each app.

```css
:root {
  /* Brand */
  --brand-gold: #ddc771;
  --brand-green: #2d6c4e;
  --brand-cream: #f3f2ed;
  --brand-sand: #e2d9be;

  /* Green */
  --green-50: #eef5f1;
  --green-100: #d6e7dd;
  --green-200: #afd0bc;
  --green-300: #7fb497;
  --green-400: #4f9471;
  --green-500: #3a7e5c;
  --green-600: #2d6c4e;
  --green-700: #245940;
  --green-800: #1b4631;
  --green-900: #133324;

  /* Gold */
  --gold-50: #fbf8ec;
  --gold-100: #f5efd2;
  --gold-200: #ede2ad;
  --gold-300: #e5d48f;
  --gold-400: #ddc771;
  --gold-500: #c9b05a;
  --gold-600: #a8903f;
  --gold-700: #80692a;
  --gold-800: #5a491c;

  /* Neutral (warm) */
  --neutral-0: #ffffff;
  --neutral-50: #f3f2ed;
  --neutral-100: #ebe8df;
  --neutral-200: #e2d9be;
  --neutral-300: #cfc6ab;
  --neutral-400: #a89f86;
  --neutral-500: #7d7560;
  --neutral-600: #5c553f;
  --neutral-700: #3f3a2b;
  --neutral-800: #2a2619;
  --neutral-900: #1a170f;

  /* Semantic */
  --success: #2d6c4e;
  --success-bg: #eef5f1;
  --success-fg: #1b4631;
  --warning: #b7791f;
  --warning-bg: #fbf3e3;
  --warning-fg: #6b4610;
  --error: #a33a2e;
  --error-bg: #f9ecea;
  --error-fg: #6e2219;
  --info: #3b6a8a;
  --info-bg: #eaf1f6;
  --info-fg: #24435a;

  /* Surfaces */
  --surface-page: var(--neutral-50);
  --surface-card: var(--neutral-0);
  --surface-alt: var(--neutral-100);
  --surface-featured: var(--gold-50);
  --surface-dark: var(--green-700);
  --surface-scrim: rgba(26, 23, 15, 0.55);

  /* Text */
  --text-primary: var(--neutral-700);
  --text-heading: var(--neutral-800);
  --text-secondary: var(--neutral-500);
  --text-on-dark: var(--neutral-50);
  --text-link: var(--green-600);

  /* Type */
  --font-display: "Cormorant Garamond", Georgia, "Times New Roman", serif;
  --font-body: Montserrat, "Segoe UI", Roboto, Arial, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;

  /* Shape */
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 10px;
  --radius-full: 9999px;

  /* Shadow */
  --shadow-xs: 0 1px 2px rgba(26, 23, 15, 0.06);
  --shadow-sm: 0 2px 8px rgba(26, 23, 15, 0.08);
  --shadow-md: 0 6px 20px rgba(26, 23, 15, 0.1);
  --shadow-lg: 0 16px 40px rgba(26, 23, 15, 0.14);

  /* Motion */
  --duration-fast: 120ms;
  --duration-base: 200ms;
  --duration-slow: 320ms;
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);

  /* Focus */
  --focus-ring: 2px solid var(--green-600);
}
```

### 7.2 Tailwind preset

Place in `packages/config/tailwind-preset.ts` and reference from both apps' `tailwind.config.ts` via `presets: [bnsPreset]`.

```typescript
import type { Config } from "tailwindcss";

const bnsPreset: Partial<Config> = {
  theme: {
    extend: {
      colors: {
        brand: {
          gold: "#DDC771",
          green: "#2D6C4E",
          cream: "#F3F2ED",
          sand: "#E2D9BE",
        },
        green: {
          50: "#EEF5F1",
          100: "#D6E7DD",
          200: "#AFD0BC",
          300: "#7FB497",
          400: "#4F9471",
          500: "#3A7E5C",
          600: "#2D6C4E",
          700: "#245940",
          800: "#1B4631",
          900: "#133324",
        },
        gold: {
          50: "#FBF8EC",
          100: "#F5EFD2",
          200: "#EDE2AD",
          300: "#E5D48F",
          400: "#DDC771",
          500: "#C9B05A",
          600: "#A8903F",
          700: "#80692A",
          800: "#5A491C",
        },
        neutral: {
          0: "#FFFFFF",
          50: "#F3F2ED",
          100: "#EBE8DF",
          200: "#E2D9BE",
          300: "#CFC6AB",
          400: "#A89F86",
          500: "#7D7560",
          600: "#5C553F",
          700: "#3F3A2B",
          800: "#2A2619",
          900: "#1A170F",
        },
        success: { DEFAULT: "#2D6C4E", bg: "#EEF5F1", fg: "#1B4631" },
        warning: { DEFAULT: "#B7791F", bg: "#FBF3E3", fg: "#6B4610" },
        error: { DEFAULT: "#A33A2E", bg: "#F9ECEA", fg: "#6E2219" },
        info: { DEFAULT: "#3B6A8A", bg: "#EAF1F6", fg: "#24435A" },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', "Georgia", "serif"],
        sans: ["Montserrat", '"Segoe UI"', "Roboto", "Arial", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      fontSize: {
        "display-xl": [
          "4rem",
          { lineHeight: "1.05", letterSpacing: "-0.02em", fontWeight: "600" },
        ],
        "display-lg": [
          "3rem",
          { lineHeight: "1.1", letterSpacing: "-0.015em", fontWeight: "600" },
        ],
        "heading-1": [
          "2.5rem",
          { lineHeight: "1.15", letterSpacing: "-0.01em", fontWeight: "600" },
        ],
        "heading-2": ["2rem", { lineHeight: "1.2", fontWeight: "600" }],
        "heading-3": ["1.5rem", { lineHeight: "1.3", fontWeight: "600" }],
        "heading-4": ["1.125rem", { lineHeight: "1.4", fontWeight: "600" }],
        "body-lg": ["1.125rem", { lineHeight: "1.6" }],
        body: ["1rem", { lineHeight: "1.6" }],
        "body-sm": ["0.875rem", { lineHeight: "1.5" }],
        caption: ["0.75rem", { lineHeight: "1.4", fontWeight: "500" }],
        overline: [
          "0.75rem",
          { lineHeight: "1.2", letterSpacing: "0.12em", fontWeight: "600" },
        ],
      },
      borderRadius: { sm: "4px", md: "6px", lg: "10px" },
      boxShadow: {
        xs: "0 1px 2px rgba(26,23,15,0.06)",
        sm: "0 2px 8px rgba(26,23,15,0.08)",
        md: "0 6px 20px rgba(26,23,15,0.10)",
        lg: "0 16px 40px rgba(26,23,15,0.14)",
      },
      transitionDuration: { fast: "120ms", base: "200ms", slow: "320ms" },
      transitionTimingFunction: { standard: "cubic-bezier(0.2, 0, 0, 1)" },
      maxWidth: { container: "1200px", prose: "68ch" },
    },
  },
};

export default bnsPreset;
```

### 7.3 shadcn/ui mapping

When initialising shadcn/ui in `packages/ui`, map its semantic variables to the tokens above so every generated component is on-brand without edits:

| shadcn variable          | Token           |
| ------------------------ | --------------- |
| `--background`           | `--neutral-50`  |
| `--foreground`           | `--neutral-700` |
| `--card`                 | `--neutral-0`   |
| `--primary`              | `--green-600`   |
| `--primary-foreground`   | `--neutral-0`   |
| `--secondary`            | `--neutral-100` |
| `--secondary-foreground` | `--neutral-800` |
| `--muted`                | `--neutral-100` |
| `--muted-foreground`     | `--neutral-500` |
| `--accent`               | `--gold-100`    |
| `--accent-foreground`    | `--gold-800`    |
| `--destructive`          | `--error`       |
| `--border`               | `--neutral-200` |
| `--input`                | `--neutral-200` |
| `--ring`                 | `--green-600`   |
| `--radius`               | `6px`           |

### 7.4 Font loading (Next.js)

```typescript
import { Cormorant_Garamond, Montserrat } from "next/font/google";

export const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

export const body = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});
```

---

## 8. Do and don't

| Do                                            | Don't                                   |
| --------------------------------------------- | --------------------------------------- |
| Green-600 primary buttons with white text     | Gold buttons on cream backgrounds       |
| Gold as a 2px hairline under section titles   | Gold gradients or metallic textures     |
| Cormorant at 24px and above for headings      | Cormorant for prices, buttons or body   |
| Cream page with white cards                   | Pure white page or grey (#F5F5F5) page  |
| Warm neutrals for all text                    | Cool greys (#6B7280 etc.) anywhere      |
| One badge colour per meaning, always the same | Random badge colours per campaign       |
| `radius-md` 6px buttons                       | Pill buttons, 16px+ radius cards        |
| Soft warm shadows                             | Coloured glows, hard black shadows      |
| Sentence case headings                        | Title Case or ALL CAPS headings         |
| Product photos on cream or white              | Product photos on gradients or patterns |
| `₹499` Indian number formatting               | `Rs 499`, `INR 499`, `₹ 499.00`         |
| Lucide outline icons at 1.5px                 | Mixed icon sets, filled icons, emoji    |

---

## 9. Quick reference card

**Colours:** Gold `#DDC771` (accent only) · Green `#2D6C4E` (primary) · Cream `#F3F2ED` (page) · Sand `#E2D9BE` (borders) · Body text `#3F3A2B` · Headings `#2A2619` · Secondary text `#7D7560` · Error `#A33A2E` · Warning `#B7791F`

**Fonts:** Cormorant Garamond 600 for headings 24px+ · Montserrat 400/500/600 for everything else · Tabular numbers for prices

**Shape:** Radius 4/6/10 · Border 1px sand · Shadow `0 1px 2px rgba(26,23,15,.06)` at rest

**Spacing:** 4px base · 16px component padding · 64px section padding desktop

**Buttons:** 44px tall · green-600 · white text · 6px radius · 15px Montserrat 600

**Never:** gold text on light · pure black · pure white page · pill buttons · cool greys · Cormorant under 20px

---

## 10. Next steps

1. **Create `packages/config`** with `tokens.css` and `tailwind-preset.ts` from section 7, and wire both apps to the preset. Owner: lead developer. Before any component work starts.
2. **Initialise shadcn/ui in `packages/ui`** with the variable mapping in 7.3, then build the Button, Input, Badge, Card and Toast primitives and verify every state in section 5 against the contrast table in 2.7.
3. **Build a Storybook or a `/design` route in the storefront** that renders every token, type style and component state on one page. This is the visual regression baseline and the page the client approves.
4. **Photograph or re-process the top 50 products** to the 4:5 cream/white standard in 6.1 before launch, starting with Thakurji Shringar where the current site shows placeholder images.
5. **Add an automated contrast check** (axe or Pa11y in CI) so no future colour pair falls below AA.
6. **Client sign-off** on this handbook, specifically the extended scales and the "gold is never text on light" rule, since that affects how the logo colours are applied in the header.
7. **Review in six months** after launch analytics show which components and states are actually used, and prune the rest.
