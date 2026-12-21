# 10K UNDERGROUNDMIX — Liquid Glass editorial system

High-end agency / editorial showcase for [10kundergroundmix.com](https://www.10kundergroundmix.com). Stack stays Next.js (App Router) + Supabase RLS + Cloudflare R2 + Vercel. Primary nav order: **Book Me → Reactions → Beats → Vault → Contact**.

**URL map:** `/` = Book Me · `/beats` = Beats catalog + lease compare · `/book` redirects to `/` (preserves `?tab=video`).

## Brand anchors

| Token | Value | Role |
| --- | --- | --- |
| `--liquid-bg` | `#0D0D0D` | Surface / glass fill |
| `--liquid-canvas` | `#050507` | Page canvas behind glass |
| `--liquid-accent` | `#E11D2E` | **Single** accent (CTAs, micro-labels, focus, selected) |
| `--liquid-accent-deep` | `#9E1032` | Gradient start / pressed |
| `--liquid-hairline` | `rgba(255,255,255,0.12)` | Default 1px edge |
| `--liquid-hairline-soft` | `rgba(255,255,255,0.08)` | Dividers |
| `--liquid-body` | `#94A3B8` / `#CBD5E1` | Supporting copy |
| `--liquid-ink` | `#FFFFFF` | Headlines |

Do not introduce a second brand color. Gold / studio CSS aliases map to crimson for legacy class names only.

## Typography

- **Display:** Syne (`--font-display`) — headlines with tight tracking (`-0.03em` to `-0.04em`), bold weight, high contrast on `#0D0D0D`.
- **Body:** Manrope (`--font-sans`) — 14–16px, comfortable line-height (`1.5–1.75`), never compete with the display line.
- **Micro-labels:** JetBrains Mono (`--font-mono`) — uppercase, tracking `0.14em–0.18em`, color `#E11D2E`, **minimum 11px** (`0.6875rem`) for readability. Use `.micro-label`.
- Headline vs body: one hero line owns the viewport; body is short, muted, max ~36ch–40ch on promotional surfaces.

## Marks & icons

- Prefer **sharp SVG** marks (1.5–1.75 stroke, geometric fills). Avoid soft emoji as UI chrome.
- Logo assets live under `/brand/` and `/icons/`; keep edges crisp at 1x/2x.

## Liquid Glass surfaces

- Fill: `#0D0D0D` at ~90–95% opacity over canvas.
- Blur: `backdrop-filter: blur(20–24px)` on panels that sit over imagery.
- Hairline: **1px** border. Prefer `.glass-hairline` (gradient border via `border-box` / `padding-box`) over flat gray — white → faint `#E11D2E` sweep, no thick frames.
- Inset highlight: `inset 0 1px 0 rgba(255,255,255,0.06)`.
- Cards for interaction only (lease tiers, packages, beat rows). Not decorative chrome in the hero.

## Motion

| Pattern | Spec |
| --- | --- |
| Scroll hero | CSS vars `--hero-y`, `--hero-scale`, `--hero-opacity`, `--hero-copy-y`; GPU `translate3d` / `scale`; studio BG scales & fades into copy |
| Reveal | One-shot IntersectionObserver; stagger **40–90ms** between siblings |
| Card hover | 1–2px lift + accent hairline; **no bounce** |
| Red glint | Pointer-following radial on `.glass-glint` panels; `pointer-events: none` layer |
| Reduced motion | Disable hero parallax, reveals, glint tracking, card lift, wave animation |

**Hard rule:** motion and glint must never capture events from **audio dock**, **cart drawer**, or **TV / video preview** controls. Glint layers are always non-interactive; do not wrap media controls in glint hosts.

## Layout rhythm

- Sections: `.editorial-section` — `padding-block: clamp(2.5rem, 6vw, 4.5rem)`.
- Hero mobile: compact (`py-8` / shorter min-height); desktop can breathe.
- Comparisons (lease tiers; mix vs clips) sit **above** checkout / booking forms.

## Showcase (/book)

- Desktop: lazy interactive **abstract** studio panel (idle-enabled tilt) — red radials, EQ bars, waveform mesh. **No face photography** on `/` or `/book`; portrait remains on Contact only (`StudioAbstract`).
- Mobile + `prefers-reduced-motion`: static abstract fallback — no tilt.
- Mixing tab: Dual-Deck A/B Monitor sits under the Book Me hero/tabs, above mix/clip compare and prep.
- Video tab: Recent work TV sits under hero/tabs, above pricing/compare and the booking form.

## Implementation map

| Concern | Where |
| --- | --- |
| Tokens + glass + motion | `app/globals.css` |
| Fonts | `app/layout.tsx` (Syne, Manrope, JetBrains Mono) |
| Scroll hero | `components/hero-scroll.tsx` |
| Reveals | `components/reveal.tsx` |
| Pointer glint | `components/glass-glint.tsx` |
| Lease compare | `components/license-comparison.tsx` |
| Mix/clip compare | `components/package-comparison.tsx` |
| Studio showcase | `components/studio-showcase.tsx` |
