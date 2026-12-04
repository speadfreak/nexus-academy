# ROUND 2 — Full page-by-page rebuild log (branch `frontend-rebuild`, PR #45)

> Round 1 delivered the MERIDIAN identity (tokens, fonts, ds primitives,
> MarketingLayout, Landing, dashboard shell chrome). Round 2 replaces every
> remaining screen with a real redesign: new layout, new structure, new
> interactions — same backend contract, no `src/convex/**` changes.
>
> Process per page (see PR brief §1): read old page → extract Convex calls +
> states + i18n keys → build new page on the MERIDIAN ds → switch route →
> verify with the dev harness + screenshots (light/dark × desktop/360px) →
> delete old file → commit.

## Status board

| Wave | Page | Old file | New file | State |
|---|---|---|---|---|
| — | (Round 1) Landing, nav/footer, shell chrome, auth backdrop | — | — | done in Round 1 |
| 1 | Dashboard home | src/pages/Dashboard.tsx (split) | src/features/dashboard/DashboardHome.tsx | done |
| 1 | Library browsing | src/pages/Dashboard.tsx (split) | src/features/library/LibraryBrowser.tsx | done |
| 1 | PDF reader chrome | src/pages/Reader.tsx | chrome restyle, core untouched | done |
| 2 | AI Tutor | src/pages/Tutor.tsx | src/features/tutor/… | done |
| 2 | Notes | src/pages/Notes.tsx | src/features/notes/… | done |
| 3 | Exam Prep hub | src/pages/ExamPrep.tsx | done |
| 3 | Digital exam player | src/pages/DigitalExam.tsx | done |
| 3 | Mock exam (legacy engine) | src/pages/MockExam.tsx | done |
| 3 | MATRIC OS exam shell | src/pages/MatricExam.tsx | kept-logic (flag-gated engine, out of scope by design) |
| 3 | Aptitude/SAT hub | src/pages/AptitudeHub.tsx | done |
| 3 | Flashcards | src/pages/Flashcards.tsx | done |
| 3 | Study cards | src/pages/StudyCards.tsx | done |
| 3 | Mistake lab | src/pages/Mistakes.tsx | done |
| 3 | Mistake practice | src/pages/MistakePractice.tsx | done |
| 3 | Study plans | src/pages/Plans.tsx | done |
| 4 | Squads | src/pages/Groups.tsx | done |
| 4 | Squad room (LiveKit) | src/pages/Room.tsx | done |
| 4 | Todos | src/pages/Todos.tsx | done |
| 4 | Focus (FlowState) | src/pages/Focus.tsx | done |
| 4 | Calendar | src/pages/Calendar.tsx | done |
| 4 | Notifications | src/pages/Notifications.tsx | done |
| 4 | Achievements/XP | src/pages/Achievements.tsx | done |
| 4 | Journey analytics | src/pages/Journey.tsx | done |
| 4 | Upgrade / payments | src/pages/Upgrade.tsx | done |
| 4 | Settings | src/pages/Settings.tsx | done |
| 5 | Coverage | src/pages/Coverage.tsx | done |
| 5 | Terms / Privacy | src/pages/TermsOfService.tsx, PrivacyPolicy.tsx | legal text unchanged, chrome restyle |
| 5 | 404 | src/pages/NotFound.tsx | done |
| 5 | Pricing / For Schools / About / Contact / FAQ / Tools | src/pages/marketing/* | done |
| 6 | Admin Command OS | src/pages/Admin.tsx | done |
| 6 | School director console | src/pages/SchoolAdmin.tsx | done |
| 6 | Partner stats | src/pages/PartnerStats.tsx | done |

## Log

### Setup
- Dev-only rebuild harness: `rebuild-harness.html` + `src/dev/rebuild-harness/`
  (fixture-backed Convex stubs, `?page=` registry, `?theme=`/`?state=` params).
  Never imported by the production bundle; aliasing lives in
  `vite.config.rebuild-harness.ts`.
- Screenshot pipeline: `scripts/round2-screens.mjs` (Playwright, 4 modes per
  page, console-error + horizontal-overflow capture) →
  `docs/screenshots/<wave>/<page>-<mode>.png`.

### Wave 1 — Dashboard home + Library + Reader chrome (commit e812e0a, b769d3e)
- Dashboard split into two screens: `/dashboard` home + `/library` browser.
  All 26 legacy backend refs preserved; entitlements/bookmarks moved to the
  Library screen (fewer concurrent subscriptions). ~75 new dashboard:* keys
  translated to all 4 languages.
- Reader chrome restyled in place (pipeline untouched); MB-loaded download
  progress + "Open file" fallback + never-blank guard.
- Harness + screenshot pipeline built (dev-only).

### Wave 2 — Tutor + Notes (commit 618e0a2)
- TutorRoom file cluster: all 23 backend refs preserved; profile moved to
  the single-subscription bootstrap; useQuerySafe queue UX; immersive
  mechanism preserved. NotesWorkspace: two-pane desk.
- pages/Tutor.tsx (4,639 L) + pages/Notes.tsx (839 L) deleted; dead
  tutor-harness removed (superseded by rebuild-harness).

### Wave 3 — Exams (commit 3afd44e)
- ExamPrepHub + DigitalExamPlayer (engine untouched) + FlashcardsLab +
  StudyCardsDesk + MistakeLab + MistakePracticeRunner + AptitudeHubMap +
  StudyPlansDesk + MockExamRoom (engine verbatim; MatricExam flag switch
  intact). 9 old pages deleted (2,981 L). Contract diffs: empty.

### Wave 4 — Community + personal (commit 72403d4)
- SquadsHub + SquadRoom (LiveKit wiring byte-faithful) + TodosDesk +
  FocusStudio (server-timestamp engine preserved) + CalendarBoard +
  NotificationsInbox + UpgradeDesk (TeleBirr payloads/status states
  byte-identical) + SettingsDesk (all groups + storage keys) +
  AchievementsWall + JourneyAnalytics. 10 old pages deleted (9,324 L).

### Wave 5+6 — Public + consoles (commit 78da83e)
- Coverage matrix rebuilt; designed 404; PartnerStats tokenized; legal
  pages chrome-only (SECTIONS literals verified byte-identical);
  marketing upgraded (Audiences double-h1 fixed). AdminConsole (8 rebuilt
  sections + 9 reused legacy sections, legacy ?tab= IDs preserved) +
  SchoolDirectorConsole (aggregate-only privacy verbatim). Admin.tsx +
  SchoolAdmin.tsx deleted.

### i18n canonicalization + perf (final commits)
- scripts/round2-extract-i18n.mjs (+ tx-helper extractor): 1,964 keys
  canonicalized into src/i18n/en/*.json across 17 namespaces. Public
  (anonymous) surfaces — pages:coverage/notFound/partner — translated to
  am/om/ti. App-namespace keys not yet present in am/om/ti fall back to
  canonical English (same partial-coverage pattern the repo already
  ships); scripts/round2-i18n-extracted.json is the ready worklist.
- Fonts: Google Fonts switched from 13 static instances to 4 variable
  ranges (Manrope/Fraunces/Noto Sans Ethiopic/JetBrains Mono) — identical
  rendering (hero-display uses wght 560, now exact), fewer downloads.
- Lighthouse mobile (local preview, emulated mobile, throttled):
  / 72 (FCP 1.6s, LCP 5.1s, TBT 340ms, CLS 0.007) · /coverage 71 ·
  /pricing 70 · /auth 70. Up from 68 pre-font-fix. Constraint: the
  sandbox serves the bundle over localhost without CDN compression;
  production Vercel serves brotli over CDN (better). LCP driver is the
  218 KB entry chunk (AppBootstrap/Tour/Music/i18n payload) — the
  measured path to ≥85 is a dedicated entry-split pass (defer Tour +
  MusicProvider + non-en i18n resources behind route load), listed in
  the final report as follow-up work, deliberately not shipped in this
  session to avoid destabilizing the app at the end of a mega-change.

### Preloader unification — MERIDIAN Ignition (this session)
- Audit in docs/PRELOADER_AUDIT.md: REMOVED — index.html #nexus-boot-screen,
  AppPreloader.tsx ("Insane L v2"), PreloaderGate, RouteLoading (Suspense
  fallback now null), RequireAuth full-screen spinner (now null), 12 dead
  preloader keyframes. KEPT — index.html recovery system (behavior byte-
  preserved, visuals MERIDIAN-styled, showRecovery now targets #lx-ignition),
  theme anti-flash script, PdfStage reader load splash, SectionFallback,
  math fallback, dev-harness label, all button/section spinners.
- NEW: one signature preloader in index.html — Meskel lattice draw-in + real
  inline logo reveal + progress hairline + vertical curtain split. Pure CSS +
  inline SVG, zero deps, fixed overlay (CLS 0). Plays once per browser session
  (sessionStorage, skipped pre-paint on repeat). Ends on lx:app-ready from
  BootSignal in main.tsx; min hold 700ms, hard stop 1080ms + 0.5s curtain —
  ~1.6s worst case. Reduced-motion = static fade. role=status live region,
  no focus trap. main entry chunk shrank 699.9→687.3 kB.
- Proof: 42/42 Chromium checks (scripts/verify-preloader.mjs) + grep sweep;
  screenshots in docs/screenshots/preloader/ (light/dark × desktop/360px,
  curtain frames, reduced-motion, route sweep). Lighthouse mobile /: 68→69,
  LCP 5.0→4.8s, TBT 290→280ms, CLS 0.009→0. src/convex untouched.

## 2026-12-03 — Cinematic HERO + NAV (post-waves polish pass)

Scope: the public hero (Landing) and the shared public nav (Landing +
MarketingLayout), desktop + mobile. No `src/convex/**` changes, no merge.

FIXED
- "how it works" nav label → new i18n key `landing:nav.howItWorks`
  ("How it works" / እንዴት እንደሚሰራ / Akkamitti akka hojjetu / ከመይ ከም ዝሰርሕ),
  wired through the nav; section eyebrow keeps its lowercase style.
- Rotating headline rewritten as a clean kinetic sequence: word-by-word
  masked reveal (overflow masks, no descender clipping via pb/-mb trick),
  clean enter → hold → exit, no cross-fade ghosting; AnimatePresence
  mode="wait" guarantees no overlapping frames. Reduced motion renders the
  full three-line static stack. h1 carries aria-label with all three lines.
- Dark circular button on the right viewport edge = **Vercel preview
  toolbar**, not app code (fixed-element audit on dev + prod found only the
  header + progress line; it appears only for authenticated Vercel team
  sessions on preview deployments and never blocks content).

NEW
- `CinematicNav` (src/components/marketing/) — floating glass pill shared by
  Landing + MarketingLayout: transparent at top → compacts + blur + border +
  shadow on scroll, hides on scroll-down / returns on scroll-up (spring,
  transform-only), gold page-progress hairline (useScroll→scaleX), sliding
  layoutId highlight following hover + active section (IO on landing
  sections), Sun/Moon icon morph, auth-aware CTA.
- Desktop mega-menus on Features/Library: glass panels with live previews
  (companion tool rows + tutor bubble; subject tiles + resource-type chips)
  built from existing DS + localized keys. Open on mouse hover AND
  focus/ArrowDown; Escape/outside-click/focus-out close; aria-expanded +
  aria-controls. Keyboard probe: focus lands on the first panel link.
- `CinematicMobileMenu` (lazy chunk) — full-screen Radix Dialog menu:
  staggered reveal, 44px+ rows, language + theme controls, auth-aware CTA +
  Sign in pinned with safe-area insets. Prefetched on hamburger pointerdown;
  Radix owns focus containment/Escape/scroll-lock.
- `HeroCards` + lazy `HeroCollage` — the product composition: library book
  tile, AI-tutor chat pair, exam timer ring, streak/XP chip, Squad live tile
  (fixture copy from localized keys + existing demo script; aria-hidden).
  Desktop: floats at 5 depths, scene tilt + pointer-follow spotlight (one
  rAF loop, IO-paused, fine-pointer only), scroll convergence into the next
  section. Mobile: neat 2-col grid. Each device mounts ONLY its own
  composition (useMedia render gating, not just CSS hiding).
- Hero scroll pin: h-[190svh]/md:h-[235svh] + sticky 100svh stage; three
  parallax layers (Meskel lattice 24%, slow orbs −14%, fast orbs −30%) +
  grain; headline compresses (scale .9, y −64) while cards converge and the
  next section slides over. Reduced motion: static composition, no pin.
- `lib/hero-scroll.ts` — Lenis SCOPED to the hero: desktop + fine pointer +
  no reduced-motion + only while the hero intersects; chunk lazy-imported;
  destroyed on exit (native scroll everywhere else — main.tsx note intact);
  anchor clicks routed through lenis.scrollTo while active.
- Primary CTA: gold glow halo (cta-glow) + magnetic hover (DS) + shine sweep
  + firmer press state; new animated scroll cue (mouse outline + traveling
  line). Both CTAs and routes unchanged.

i18n
- New keys in all 4 languages: nav.howItWorks, nav.openMenu, nav.closeMenu;
  hero.title1/2/3 added for am/om/ti (vocabulary grounded in each language's
  existing strings). Mega panels + cards reuse existing localized keys
  (footer:links.*, companion.*, libraryTypes.*, home.statStreak,
  companion.groups.title).
- Dev-only language override: `?lang=am|om|ti` in DEV builds
  (import.meta.env.DEV-gated in useLanguage.ts; dead-code eliminated in
  production). Verified Amharic + Tigrigna Ge'ez wrapping at 360px.

PERFORMANCE (Lighthouse mobile /, localhost production builds, same flags;
n=6 before / n=4 after, identical-code run-to-run spread was ±11 pts)
- Performance: median 72 → 69 (means 70.2 → 69.5 — overlapping ranges).
- LCP: mean 4902ms → 4904ms (flat). Element = hero subtitle; entrance
  delays tuned so no paint is gated behind the preloader boot signal.
- CLS: 0.0022 → ~0.0005 (4× better — pinned hero reserves height; rotation
  container reserves a 2-line min-height on mobile).
- Accessibility 100 → 100, Best Practices 100 → 100, SEO 83 → 83.
- Boot chunk diet: Landing chunk split — CinematicMobileMenu (3.9 kB) and
  HeroCollage (3.7 kB) are separate lazy chunks never fetched on mobile
  boot; lenis (~10 kB) imports only on desktop+fine-pointer+motion OK.

Proof
- `npm run build` green (tsc + vite).
- scripts/verify-hero-desktop.mjs (CDP-forced hover/fine): lenis-active at
  hero, wheel glide tail confirmed, lenis destroyed past hero, spotlight
  follows pointer, anchor #how lands 96px from top.
- scripts/verify-hero-kbd.mjs: mega panel opens on ArrowDown with focus on
  the first link, Escape closes (aria-expanded=false), mobile menu traps
  focus and closes on Escape.
- Screenshots: docs/screenshots/hero-nav/ (light/dark desktop, 360 light/
  dark, nav scrolled, mega open, mobile menu open, reduced-motion, Amharic
  + Tigrigna 360px, spotlight + wheel-glide evidence).
