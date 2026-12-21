# 10K UNDERGROUNDMIX — Obsidian Studio / Liquid Glass

High-end agency / editorial showcase for [10kundergroundmix.com](https://www.10kundergroundmix.com). Stack stays Next.js (App Router) + Supabase RLS + Cloudflare R2 + Vercel. Primary nav order: **Book Me → Reactions → Beats → Vault → Contact**.

**URL map:** `/` = full homepage (no beat grid) · `/beats` = Beats catalog + lease compare · `/book` = Book Me (A/B + TV).

## Brand anchors

| Token | Value | Role |
| --- | --- | --- |
| `--liquid-canvas` / `--background` | `#070709` | Deep page canvas behind glass |
| `--liquid-panel-solid` | `#0C0C0E` | Opaque elevated shells (modals / drawers) |
| `--liquid-surface` | `rgba(255,255,255,0.03)` | Card / glass fill |
| `--liquid-surface-hover` | `rgba(255,255,255,0.055)` | Subtle card / control hover |
| `--liquid-accent` | `#E11D2E` | **Red only** for primary CTAs, active nav/filters, key badges |
| `--liquid-accent-deep` | `#9E1032` | Gradient start / pressed |
| `--liquid-hairline` / `--liquid-divider` | `rgba(255,255,255,0.08)` | Default 1px edge + hairline dividers |
| `--liquid-hairline-strong` | `rgba(255,255,255,0.12)` | Hover / emphasis edge |
| `--muted` / `--liquid-body` | `#B4BCC8` | Supporting / helper copy (readable on canvas) |
| `--liquid-ink` / `--foreground` | `#FFFFFF` | Headlines |

Do not introduce a second brand color. Gold / studio CSS aliases map to crimson for legacy class names only. Inactive nav hover stays neutral — crimson is for **active** state and primary actions.

## Typography

- **Display:** Plus Jakarta Sans (`--font-display` / `--font-plus-jakarta`) — headlines with tight tracking (`-0.03em` to `-0.04em`), bold weight, high contrast on the deep canvas.
- **Body:** Inter (`--font-sans` / `--font-inter`) — 14–16px, comfortable line-height (`1.5–1.75`), never compete with the display line.
- **Micro-labels:** JetBrains Mono (`--font-mono`) — uppercase, tracking `0.14em–0.18em`, color `#E11D2E`, **minimum 11px** (`0.6875rem`) for readability. Use `.micro-label`.
- Headline vs body: one hero line owns the viewport; body is short, muted, max ~36ch–40ch on promotional surfaces.

## Marks & icons

- Prefer **sharp SVG** marks (1.5–1.75 stroke, geometric fills). Avoid soft emoji as UI chrome.
- Logo assets live under `/brand/` and `/icons/`; keep edges crisp at 1x/2x.

## Liquid Glass surfaces

- Cards: `bg-white/[0.03]` via `--liquid-surface`, border `--liquid-hairline` (`white/0.08`), gentle `backdrop-filter` (`--liquid-blur` ≈ 20px). Prefer `.card-surface` / `.glass-panel` / `.glass-soft` over one-off hex fills.
- Dividers: `--liquid-divider` / `divide-white/[0.08]`.
- Modals / drawers: `.panel-modal` (opaque `--liquid-panel-solid`) so dimmers stay readable — do not flatten modal chrome into translucent page-card glass.
- Hairline accent option: `.glass-hairline` (gradient border via `border-box` / `padding-box`) — white → faint `#E11D2E` sweep, no thick frames.
- Inset highlight: `inset 0 1px 0 rgba(255,255,255,0.06)`.
- Cards for interaction only (lease tiers, packages, beat rows). Not decorative chrome in the hero.

## Motion

| Pattern | Spec |
| --- | --- |
| Scroll hero | CSS vars `--hero-y`, `--hero-scale`, `--hero-opacity`, `--hero-copy-y`; GPU `translate3d` / `scale`; studio BG scales & fades into copy |
| Reveal | One-shot IntersectionObserver; stagger **40–90ms** between siblings |
| Card hover | 1px lift + stronger hairline; **no bounce**; no layout shift |
| Red glint | Pointer-following radial on `.glass-glint` panels; `pointer-events: none` layer |
| Reduced motion | Disable hero parallax, reveals, glint tracking, card lift, wave animation |

**Hard rule:** motion and glint must never capture events from **audio dock**, **cart drawer**, or **TV / video preview** controls. Glint layers are always non-interactive; do not wrap media controls in glint hosts.

## Layout rhythm

- Sections: `.editorial-section` — `padding-block: var(--space-section)` (`clamp(2.75rem, 7vw, 5rem)`).
- Stacks: `.editorial-stack` — `gap: var(--space-stack)` (`1.25rem`).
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
| Fonts | `app/layout.tsx` (Plus Jakarta Sans, Inter, JetBrains Mono) |
| Shared controls | `components/ui.tsx` (`.input-control`, `.btn-crimson`, `.card-surface`) |
| Scroll hero | `components/hero-scroll.tsx` |
| Reveals | `components/reveal.tsx` |
| Pointer glint | `components/glass-glint.tsx` |
| Lease compare | `components/license-comparison.tsx` |
| Mix/clip compare | `components/package-comparison.tsx` |
| Studio showcase | `components/studio-showcase.tsx` |
