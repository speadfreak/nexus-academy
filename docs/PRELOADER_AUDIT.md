# Preloader Audit — Learnyx Academy ET 🇪🇹

Branch: `frontend-rebuild` · Task: replace EVERY preloader with ONE signature
preloader ("MERIDIAN Ignition"). Audited: `index.html`, `src/main.tsx`, every
Suspense fallback, all page-level/full-screen loaders, boot/splash screens,
skeleton wrappers that act as full-page loaders, and every spinner pattern.

## A. FOUND AND REMOVED — preloaders / full-page loading screens

| # | Location | What it was | Action |
|---|----------|-------------|--------|
| 1 | `index.html` → `#nexus-boot-screen` | CSS-only boot screen painted from first frame (gold "L" tile + pulse + mono label), hidden when React mounted | **Removed** — replaced by the new `#lx-ignition` MERIDIAN Ignition preloader in `index.html` |
| 2 | `src/components/AppPreloader.tsx` | "Insane L v2" cinematic boot overlay (framer-motion, 13 animated layers: CRT scanlines, gyroscopic rings, particles, HUD brackets, cycling fake status text) shown over the app on first visit until ready | **File deleted** |
| 3 | `src/main.tsx` → `PreloaderGate` | React gate that delayed `ready`, held `AppPreloader` on screen, managed the `nexus-booted` sessionStorage flag and hid the boot screen | **Deleted** — readiness now signaled from the mounted tree via `BootSignal` (`lx:app-ready` + `window.__LX_APP_READY`) consumed by the index.html preloader |
| 4 | `src/main.tsx` → `RouteLoading` | Full-page route-transition loader (orbit ring + gold L + "LOADING") used as the Suspense fallback for every lazy route | **Deleted** — fallback is now `null` (route changes show nothing, per spec) |
| 5 | `src/components/RequireAuth.tsx` | Full-screen centered spinner (`min-h-screen` + `Loader2 animate-spin`) while auth state resolved on every authed route | **Removed** — returns `null` while auth resolves (no loading screen) |
| 6 | `src/index.css` → keyframes | 12 preloader-only keyframes: `preloader-orbit-1`, `preloader-scan-beam`, `preloader-bar-fill`, `v2-gyro-1/2/3`, `v2-energy-pulse`, `v2-bloom`, `v2-letter-in`, `v2-n-glow`, `v2-particle-float`, `v2-fade-in` | **Deleted** after confirming zero remaining references |

## B. FOUND AND KEPT — not preloaders

| # | Location | Why it stays |
|---|----------|--------------|
| 1 | `index.html` inline recovery system (script + `#nexus-recovery` UI) | Safety net, not a preloader: stale-deploy chunk-failure reload guards, dynamic-import rejection recovery, 10s React-mount timeout with retry cap, cache-bust URL cleanup. **Behavior byte-preserved.** Visuals restyled to MERIDIAN only. One mechanical change: `showRecovery()` now hides `#lx-ignition` (the old boot screen's successor) instead of `#nexus-boot-screen`. |
| 2 | `index.html` theme anti-flash script | Pre-paint theme class (`html.dark`/`html.light`) from `nexus-theme-explicit` + `nexus-theme` — unchanged; the new preloader reads the same classes so it always matches the app theme. |
| 3 | `src/components/reader/PdfStage.tsx` `showProgressSplash` | The PDF reader's MB-progress load experience — part of the proven reader engine (kept per engine-preservation rule); an in-component loading state, not an app preloader. |
| 4 | `src/features/admin/AdminConsole.tsx` `SectionFallback` | Small in-panel `SkeletonRows` placeholder for lazy admin sections — inline skeleton, not a full-page loader. |
| 5 | `src/components/math/index.tsx` AiText fallback | Inline plain-text fallback while the KaTeX chunk loads. |
| 6 | `src/pages/PartnerStats.tsx` Suspense fallback | Blank `min-h-dvh bg-background` div — no loader visuals. |
| 7 | `src/dev/rebuild-harness/main.tsx` "Loading harness page…" | Dev-only harness entry, never in the production bundle. |
| 8 | All `Loader2 animate-spin` / `animate-spin` usages (~80 sites: admin panels, forms, buttons) | In-component busy indicators on buttons/rows/sections — explicitly kept per spec. |
| 9 | `src/components/UpdatePrompt.tsx` | PWA update toast; contains no loading UI. |
| 10 | `index.html` `<noscript>` block | Static no-JS message, not a loading screen. |

## C. THE ONE PRELOADER — MERIDIAN Ignition (`index.html`)

- Pure CSS + inline SVG (the real `logo.svg` mark inlined, ~2 KB), paints before
  React; no libraries, no fetched images, fixed overlay → zero CLS impact.
- Plays **once per browser session** (`sessionStorage.lx-ignition-played`):
  repeat visits in the same tab session skip it entirely (skip decision made in
  `<head>` before first paint). SPA route changes never reload the document, so
  they never show any preloader.
- Timeline: lattice draw-in + logo reveal + progress feel; ends as soon as the
  app signals ready (`lx:app-ready` from `BootSignal` in `main.tsx`), min hold
  700 ms, hard force-exit at ~1.15 s, curtain split ≤ 0.55 s → never more than
  ~1.6 s of intentional animation. No infinite spinner: the recovery script's
  React-mount guard is untouched as the long-load fallback.
- `prefers-reduced-motion`: static logo fade in/out only (no draw, no spin, no
  curtain split).
- Light + dark via the existing anti-flash theme classes; safe-area padding,
  `inset:0` overlay (100dvh-safe), fluid sizes via `vmin`/`clamp()` for 360 px.
- Accessibility: `role="status"` + visually-hidden "Loading Learnyx Academy ET"
  live text, decorative SVG `aria-hidden`, no focusable elements (no focus trap),
  node removed from the DOM when done.

## D. VERIFICATION PROOF

### Grep proof (post-removal)
- `grep -rniE "preloader|splash|bootscreen|boot-screen|loadingscreen|PageLoader|RouteLoader|FullScreenLoader|AppLoader"` across `src/` + `index.html`:
  only comments explaining the ONE-preloader rule, the intentionally-kept
  `PdfStage.tsx` reader load splash (in-component, engine-preserved), and the
  new `#lx-ignition` preloader itself. No legacy identifiers remain.
- `grep -rn "nexus-booted|nexus-boot-screen|nexus-pulse"` → **zero matches**
  (legacy boot screen fully removed).
- Both Suspense fallbacks in `main.tsx` are now `fallback={null}`.
- `id="lx-ignition"` appears exactly once (the new preloader).

### Chromium proof (scripts/verify-preloader.mjs, built app via vite preview)
42/42 checks passed:
- First visit: preloader appears → fully removed from DOM (no infinite spinner).
- Repeat visit (same session): skipped before first paint (`lx-skip-boot`, no node).
- `/auth`, `/dashboard` (→ `/auth?returnTo=%2Fdashboard`), `/pricing` (lazy),
  `/coverage` (lazy): no preloader, **0 spinners**, no full-page loader markup.
- Reduced motion: progress bar hidden, lattice spin off, static fade.
- Zero console/page errors on every route; no horizontal overflow at 360px.
- Screenshots: `docs/screenshots/preloader/` — `ignition-{light,dark}-{desktop,360}.png`,
  `ignition-curtain-{light,dark}.png` (mid-split reveal), `ignition-reduced-motion.png`,
  `route-{auth,dashboard-redirect,pricing,coverage}.png` (no loaders).

### Lighthouse mobile on / (local preview, emulated mobile, throttled)
| Metric | Before | After |
|---|---|---|
| Performance score | 68 | **69** |
| FCP | 3.4 s | 3.4 s |
| LCP | 5.0 s | 4.8 s |
| TBT | 290 ms | 280 ms |
| CLS | 0.009 | **0** |
| Speed Index | 3.4 s | 3.4 s |

Not worse on any metric. CLS dropped to 0 — the fixed-overlay preloader adds
zero layout shift. (Same serving/throttling conditions as the Round 2 log
baseline; production Vercel serves brotli over CDN, so real numbers are better.)

