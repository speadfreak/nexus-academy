# MERIDIAN — the Learnyx Academy ET 🇪🇹 design system

The new visual identity, rebuilt from zero in `frontend-rebuild`.
**Light is the default theme. Dark is a designed mode, not an inversion.**

## 1. Identity

**"MERIDIAN" — cinematic, editorial, premium, unmistakably Ethiopian-modern.**

Three references: an Addis publishing house (paper, ink, serif display),
the Ethiopian highlands (forest green, moss, highland night), and heritage
gold craft (Meskel lattice, warm brass). Teenage-ethusiast energy comes
from motion and layout, never from gimmicks.

## 2. Palette (single source of truth: `src/index.css`)

Semantic tokens (`:root`, `.light`, `.dark`):

| Token | Light "Highland Paper" | Dark "Highland Night" |
|---|---|---|
| `--background` | warm ivory `oklch(0.977 0.011 95)` | `#0D120E` green-black |
| `--foreground` | forest ink `oklch(0.245 0.02 155)` | champagne ivory `#F4F0E7` |
| `--primary` | forest `oklch(0.47 0.09 155)` | heritage gold `#E6A72E` |
| `--premium` | gold `oklch(0.62 0.125 72)` | bright gold `#F4C45F` |
| `--destructive` | terracotta `oklch(0.545 0.15 32)` | terracotta `#C0654F` |
| `--accent` | soft gold wash | moss surface `#20281F` |

**The palette remap** — the strategic lever of this rebuild. The frontend
hardcoded Tailwind hue utilities ~4,000 times (amber 1804, emerald 812,
rose 625, teal 309, violet 269). Instead of touching 148k lines, `@theme`
re-anchors the hue scales to the identity while **keeping each step's
lightness curve** so contrast relationships are preserved:

- `amber-*` → **heritage gold** (hue 78–90, slightly deeper chroma)
- `emerald-*` → **highland forest** (hue ~152)
- `rose-*` → **terracotta** (hue 33–40)
- `teal-*` → **deep teal** (hue ~183)
- `violet-*` → **plum** (hue ~330)

Legibility overrides (`.light .text-amber-300` etc.) were re-anchored to
the new hues so the bright scale steps stay readable on paper.

## 3. Typography

| Face | Role | Notes |
|---|---|---|
| **Fraunces** (opsz 9–144) | `--font-display` — headlines, hero statements, section titles | editorial serif; `hero-display` class sets SOFT/WONK variation, tight tracking |
| **Manrope** | `--font-sans` — all UI + body | unchanged, proven metrics |
| **Noto Sans Ethiopic** | Ge'ez script (Amharic, Afaan Oromoo, Tigrigna) | included in both font stacks after the Latin face so Ethiopic glyphs render in the same rhythm |
| **JetBrains Mono** | `--font-mono` — labels, stats, admin | unchanged |

Font loading: Google Fonts `<link>` with preconnect (no CSS `@import`
waterfall), `font-display: swap`.

## 4. Signature motif

- **Meskel lattice** (`.pattern-meskel`): a barely-there diamond
  cross-hatch inspired by Meskel Demera lattice work, mask-faded from the
  top. Used on heroes, signature sections, auth backdrop.
- **Film grain** (`.grain`): static SVG turbulence overlay, 5–7% opacity.
- **Aurora orbs** (`.aurora-orb-*`): slow drifting gradient fields.
- **Gold thread**: scroll-progress line on the Landing hero.

All decorative layers are `aria-hidden`, `pointer-events: none`, painted
once (no scroll repaints), and disabled under reduced motion where they
animate.

## 5. Motion rules

- Transform + opacity only. Never animate layout properties.
- Durations: micro 150–250ms, transitions 350–500ms, reveals 700ms
  (`cubic-bezier(0.16,1,0.3,1)` expo-out).
- `.reveal` + `<Reveal>`: IntersectionObserver one-way latch, stagger via
  `--reveal-delay`. Immediately revealed under `prefers-reduced-motion`
  and `html.reduce-motion`.
- `.interactive-press`: shared press states (scale + shadow).
- `.cta-signature`: cinematic shine sweep on hover; disabled under
  reduced motion.
- Magnetic CTA pull (SignatureCTA) only for hover+fine-pointer devices,
  ≤6px, disabled under reduced motion.

## 6. Components (`src/components/ds/index.tsx`)

`Reveal` · `Eyebrow` (gold/forest/terracotta/teal/plum) ·
`SectionHeading` (eyebrow + Fraunces title + lede) · `SignatureCTA`
(the one primary action — forest-on-paper light, gold-on-moss dark,
magnetic) · `GhostCTA` (secondary, hairline) · `SignatureBackdrop`
(lattice + grain + orbs) · `StatRing` (honest progress rings).

Deeper primitives remain the shadcn/ui library (`src/components/ui`) —
restyled globally through the token layer, not rewritten, so all 35 pages
keep working.

## 7. Layout & interaction model

- **Public site**: sticky nav transparent→solid, full-screen mobile menu,
  footer with sitemap + language + developer credit (`SiteFooter`).
- **Student app**: floating collapsible sidebar (desktop, ⌘B) +
  **bottom tab bar** (mobile: Library/Tutor/Exams/Squads/More-sheet,
  44px+ targets, `env(safe-area-inset-bottom)`), **⌘K command palette**
  everywhere, More opens a native-style bottom sheet containing the full
  nav (no feature lost).
- Immersive surfaces (Tutor room) own the viewport; tabs/header hidden,
  `learnyx:open-nav` event preserved.

## 8. Accessibility

- WCAG AA contrast in both themes (verified on tokens; scale steps preserve
  original luminance relationships).
- Visible focus: `focus-visible:outline-*` tokens + `.focus-ring`.
- Semantic HTML, aria-labels on icon buttons, `aria-current` on nav.
- Reduced motion: `.reveal`, `.cta-signature`, orbs, grain and the
  magnetic pull all disable; `html.reduce-motion` kills global animation.
- Keyboard: palette (⌘K), sidebar (⌘B), Escape closes all overlays.

## 9. Performance commitments

- One fixed pseudo-element per theme for ambient washes (never repaint on
  scroll). Decorative layers composited once.
- Route-level code splitting unchanged (all pages lazy).
- Fonts: preconnect + swap; no blocking @import.
- No polling loops introduced; single-subscription AppBootstrap preserved.
- Lenis was deliberately NOT reintroduced: the app is native-scroll by
  design (the old wheel-easing library hurt trackpad/mobile feel); the
  cinematic feel comes from scroll-linked transform animations instead.

## 10. App-side primitives (Round 2 — `src/components/ds/app.tsx`)

Added for the page-by-page rebuild; every rebuilt screen composes from these:

- **PageHeader** — editorial page opener: mono Eyebrow, Fraunces `hero-display`
  title, lede, right-aligned actions slot. Left-aligned (app pages).
- **SectionCard** — glass panel with mono header row + ONE action slot.
- **StatCard** — honest stat tile (icon + label + value + sub), tone accents,
  optional link. Token-based so light/dark are both designed.
- **EmptyState** — icon tile + one-line title + body + max ONE action.
- **ChipToggle** — filter chip with count badge, 44px-friendly.
- **SkeletonLine / SkeletonBlock** — loading placeholders.
- **ProgressBar** — thin token progress bar (gold/forest/teal).

Deeper screens reuse these plus the shadcn/ui library and the established
`.glass-panel` / `.type-*` utilities. Cover art (BookTile) keeps its
self-colored subject palettes by design — they are objects, not surfaces.

## 11. Rebuild architecture notes (Round 2)

- Pages live in `src/features/<domain>/` (dashboard, library, tutor, notes,
  exams, community, personal, admin). Routes in `src/main.tsx` lazy-import
  from the feature folders; `src/lib/navigation.ts` prefetch map mirrors
  them (same module specifier = same chunk, pure cache warm-up).
- Engines preserved verbatim across redesigns: PDF pipeline (PdfStage),
  digital exam engine, legacy mock engine (phase machine, autosave, dwell
  clocks), MATRIC OS (untouched), LiveKit join/permission/leave, Focus
  server-timestamp timer, TeleBirr payment payloads/status states.
- Dev-only rebuild harness: `rebuild-harness.html` +
  `vite.config.rebuild-harness.ts` + `src/dev/rebuild-harness/**`
  (fixture-backed Convex stubs, `?page=&theme=&state=` params, per-wave
  registry/fixture fragments). Screenshot pipeline:
  `scripts/round2-screens.mjs` (Playwright, light/dark × desktop/360px,
  console-error + horizontal-overflow gates, optional `--states=`).

## Public nav + hero primitives (frontend-rebuild polish pass)

| Piece | File | Notes |
|---|---|---|
| CinematicNav | `src/components/marketing/CinematicNav.tsx` | Floating glass pill: scroll morph, hide/show, gold progress line, sliding layoutId highlight, desktop mega-menu (hover + keyboard), theme icon morph. Used by Landing AND MarketingLayout. |
| CinematicMobileMenu | `src/components/marketing/CinematicMobileMenu.tsx` | Lazy chunk (Radix Dialog). Full-screen mobile menu, staggered rows 44px+, lang+theme controls, pinned CTA + safe-area. |
| HeroCards | `src/components/marketing/HeroCards.tsx` | The 5 fixture product cards (book / tutor / timer / streak / squad). aria-hidden decorative; localized labels. |
| HeroCollage | `src/components/marketing/HeroCollage.tsx` | Lazy, desktop-only. Drift (CSS) × depth, scene tilt + pointer spotlight (rAF, IO-paused), scroll convergence. |
| hero-scroll | `src/lib/hero-scroll.ts` | Lenis scoped to the hero: desktop, fine pointer, no reduced-motion, hero-in-view only. Anchor interception while active. |

Rules still apply: transform/opacity only; every effect respects
prefers-reduced-motion AND `html.reduce-motion`; one primary action per
section; both themes designed. New utilities: `.cta-glow`, `.hero-spotlight`,
`.hero-drift-*`, `.scroll-cue-line`, `.hero-key-halo`, `html.lenis-active`
(scoped Lenis CSS) — see the CINEMATIC NAV + HERO block at the end of
`src/index.css`.
