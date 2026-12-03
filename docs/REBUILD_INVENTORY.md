# REBUILD INVENTORY — Learnyx Academy ET 🇪🇹 (frontend-rebuild branch)

> Extracted from the `pre-rebuild-backup` tag (commit `a4b42da`) before any UI change.
> This is the source of truth: **every feature below must survive the rebuild.**
> Backend (src/convex/**) is UNTOUCHABLE — the frontend adapts to it, never the reverse.

## 1. Route map (all 41 routes)

| Path | Component | Access |
|---|---|---|
| `/` | Landing | public (marketing chrome inside page) |
| `/auth` | Auth (OTP + Google + guest + onboarding) | public |
| `/coverage` | Coverage (public library matrix) | public |
| `/privacy`, `/terms` | legal pages | public |
| `/about`, `/faq`, `/help`, `/tools`, `/contact`, `/pricing` | marketing pages | public |
| `/for-students`, `/for-teachers`, `/for-parents` | Audiences | public |
| `/for-schools`, `/school-setup` | ForSchools / SchoolSetup wizard | public, gated by `SCHOOL_FEATURE_ENABLED` |
| `/school-admin` | SchoolAdmin (director console) | director-gated in-page |
| `/dashboard`, `/library` (alias) | Dashboard ("The Library") | RequireAuth |
| `/exam-prep` | ExamPrep hub | RequireAuth |
| `/tutor` | Tutor (AI study room) | RequireAuth |
| `/todos`, `/focus`, `/plans`, `/journey`, `/calendar`, `/notes`, `/mistakes`, `/flashcards`, `/study-cards`, `/achievements`, `/groups`, `/settings`, `/notifications`, `/upgrade` | respective pages | RequireAuth |
| `/mistakes/practice/:mistakeId` | MistakePractice | RequireAuth |
| `/rooms/:roomId` | Room (LiveKit video) | RequireAuth |
| `/read/:contentId` | Reader (pdf.js + AI companion) | RequireAuth |
| `/exam-prep/digital/:contentId` | DigitalExam (converted papers) | RequireAuth |
| `/mock-exam` | MatricExam ↔ MockExam via MATRIC_OS_ENABLED flag | RequireAuth |
| `/aptitude-hub` | AptitudeHub (SAT brain map) | RequireAuth |
| `/admin`, `/admin/content-upload` (redirect stub) | Admin Command OS | admin-gated in-page + server-side |
| `/partner/:secretToken` | PartnerStats | public, token-gated |
| `/:code` | AffiliateRedirect (RESERVED_CODES, load-bearing order) | public |
| `*` | NotFound | public |

Post-login: `returnTo` (sanitized) else `/dashboard`; onboarding (stream+grade) intercepts if profile incomplete. Roles: super_admin/admin/moderator (platform), school director, student (default).

## 2. Backend contract (409 public Convex functions, 67 modules — all verified to exist)

Frontend consumes ~88% of the public backend surface. Critical app-wide single-subscription shell: `AppBootstrapProvider` (profile.getProfile, admin.isCurrentUserAdmin, configKeys.getMultiLanguageEnabled/getSchoolFeatureEnabled/getMatricOsEnabled, tour.getTourStatus) — **must stay single-subscription** (a duplicate-subscription bug once burned ~1M queries/19 days and suspended the Convex project).

Module → features:
- **users/profile/auth/tour**: currentUser, getProfile, updateProfile, avatar upload, username, resolveLoginIdentifier, tour status.
- **content/contentAdmin/contentAI/media/scratchpads/bookmarks/coverage/sampleContent/pdfSplitter**: library CRUD, reader content, download URLs, upload pipeline (generateUploadUrl + adminUploadContent + classifyContentText), duplicate finder, YouTube search, reader AI Q&A, scratchpads, bookmarks, coverage matrix, R2 branding, PDF splitter (30MB).
- **categories/subjects**: taxonomies (18 call sites for subjects.getAll), admin CRUD + seeds.
- **ai/aiRouter/aiHealth**: tutor conversations/branching/regenerate/search/follow-ups/notes-from-chat, sendMessage (capacity-aware router: Groq/Gemini/Cerebras/OpenRouter, 429 pre-route, queue requests getQueueRequest/getMyPendingQueueRequest via useQuerySafe), admin AI health dashboard.
- **flashcards/studyCards**: FSRS decks, memory stats, weakness report, AI generation (6 actions), spoken-answer eval, exam attack.
- **studyPlans/todos/focusSessions/studySessions/recap/quotes**: AI Study Commander, todos CRUD, FlowState focus sessions (server-persisted), streaks/week activity/history, AI recaps, daily quote.
- **dailyChallenge/learning/quizzes**: daily challenges, mistake lab (spaced revision, practice-similar, topic mastery), quiz generate/submit.
- **mockExam/matricEngine/matricBlueprints/matricAdmin**: legacy AI mock (flag-gated) + MATRIC OS deterministic engine (server-authoritative timer, sessions, results intelligence, vault).
- **examPrep/examPrepDigital/examQuality**: past-paper hub, digital paper engine (practice/exam modes), OCR submission (browser Tesseract), question reports, admin QC console (17 fns).
- **subscriptions/manualPayments/paymentsDb**: entitlements, status, trial program (admin bulk ops), TeleBirr manual flow (config, pricing options, proof submit+upload, pending queue, approve/reject, SLA), my payments.
- **affiliates/marketing/testimonials**: promoter codes (resolve/visit/attach), partner stats by token, admin promoter+payout ledger (23 fns), referral codes/stats, discount codes, announcements, testimonials CMS (featured public list, submit, admin moderation).
- **studyGroups/squads/rooms/roomsActions/groupChat**: Squads (24 fns: dashboard, leaderboard, challenges, battles, AI threads, board, exam prep, roles), LiveKit rooms (join token server-minted), group chat (messages, attachments, voice notes).
- **calendar/notes/notifications/reminders**: events, notes (AI enhance/askMyNotes), notifications extended, reminder banner/settings/quiet-hours sync.
- **aptitude/aptitudeActions**: skill map, warmups, node practice, full mock, vocab deck.
- **schools**: student class join/share, director console (school, classes, rosters, seat purchase), admin schools console (stats, approve/reject seats, CRUD).
- **configKeys**: feature flags (multi-language, school feature, matric OS), seat pricing, premium prices (PREMIUM_PRICE_ETB/3MO/6MO/12MO), KV store, backend version.
- **admin/adminCenter/adminManagement/adminTopics/systemEvents/telegram/github/fraudDetection/safety**: Command OS dashboard/finance/system/integrations/users, premium toggle, admins (super_admin), audit log, topics seeds, system events (client error reporter logs here), Telegram broadcast/channels/link/contact group, GitHub verify, fraud patterns, safety reports/block.
- **journey/xp/achievements**: level, journey analytics, achievements.
- Direct client calls (preserve exactly): use-auth.ts currentUser, Auth resolveLoginIdentifier, scanOcr submitOcrPageText, main.tsx logClientError global reporter, Admin getBackendVersion/getSystemEvents cursor/ExamEngineAdmin OCR polls.

Known quirks to preserve: `subscriptions.touch` heartbeat from shell + MatricExam; `as never` casts (do not propagate further); paymentsDb result cast in Upgrade; only aiRouter/aiHealth use useQuerySafe today.

## 3. Feature list (verify-each checklist)

Content library (textbooks/past exams/worksheets, grade/stream/subject browse) · PDF reader (pdf.js canvas + thumbnails + search + AI companion + study dock + exam/practice modes + scratchpad + read-aloud + soundtrack) · AI Tutor (conversations, branching, regenerate, search, photo/voice input, immersive mode, queue UX) · MATRIC OS mock engine (flag-gated legacy MockExam) · Exam Prep hub (papers browser + digital player + OCR scan runner) · Aptitude/SAT brain-map hub · Flashcards (FSRS, weakness hunter, exam attack) · Study Cards · Quizzes · Mistake Lab + practice · Study Plans (AI commander) · Todos · Focus FlowState (server sessions + intelligence) · Journey analytics · Calendar · Notes (AI-enhanced) · Daily challenges · XP/levels/Achievements · Squads (24-fn suite + group chat + LiveKit rooms) · TeleBirr manual payments + subscription tiers + trial program · Referrals · Affiliate program + /CODE redirect + /partner stats · Schools (student card, director console, admin console) · Testimonials (real only) · Notifications (+bell) · Reminders/quiet hours · 4-language i18n (en/am/om/ti) with admin master toggle · Light/dark theme · Settings (profile, appearance, a11y text-scale, reduce-motion, high-contrast, tutor/reader prefs, Telegram link, data, referral) · Admin Command OS (~18 tabs incl. content pipeline, users, payments, schools, affiliates, marketing, testimonials, exam QC, matric vault, AI health, fraud, safety, telegram, audit, admins) · Tour · Guest lock · Premium gates (honest) · PWA install prompt + update prompt (never auto-reload mid-exam) · Boot preloader + recovery system · Music FlowEngine player.

## 4. Fragile areas

1. **PDF reader**: iframe/canvas pipeline once broke in prod after aggressive refactor — keep rendering core, only rebuild chrome. Large-file MB progress required; never a blank screen; fallback download.
2. **Convex query load**: single-subscription AppBootstrap; never poll with useQuery; no duplicate subscriptions of same data in multiple components; "skip" gating everywhere; pagination.
3. **Deploy-window skew**: useQuerySafe only on aiRouter/aiHealth — other ~300 queries crash-protect only via error boundaries; keep boundaries intact.
4. **LiveKit rooms**: permission handling + clean disconnect on leave.
5. **Payments**: TeleBirr payload shapes and status states must not change.
6. **Tutor 429s**: friendly retry UX, no lost input, queue request polling via useQuerySafe.
7. **MATRIC OS components**: never break (flag-gated shell must keep working).
8. **Route order**: `/partner/:token` before `/:code` catch-all; RESERVED_CODES.
9. **index.html boot/recovery system + theme anti-flash script** — keep semantics, may restyle colors only.
10. **applySavedA11yPrefs() + i18n import order in main.tsx** — side-effectful, order matters.

## 5. Assets to keep

- `public/logo.svg`, icon-192/512, apple-touch-icon, favicon-32, pdf.js worker/cmaps/standard_fonts, Netlify `_headers`/`_redirects`, manifest.webmanifest.
- i18n JSON: en (~800 keys/19 ns), am (359/7), om+ti (198/6) — **no language or key may be lost**; admin master toggle behavior via useLanguage.
- Legal copy: Terms (JJ ownership + not-affiliated-with-MoE clause), Privacy, 48-hour refund promise, honest-pricing copy.
- Credits: "Developed by Joseph James" — Landing footer signature, Landing founder quote (JJ), DashboardShell footer, About page, ToS line, en/pages.json founder keys.
- Fonts: Manrope (body) + JetBrains Mono (mono) — display font changes to Fraunces in rebuild; **Noto Sans Ethiopic added** for Ge'ez script quality.

## 6. Round 2 outcome (page-by-page status)

Every legacy page file has been DELETED except the ones marked "kept":

| Page | Status |
|---|---|
| Landing, marketing nav/footer | rebuilt (Round 1) |
| /dashboard | **rebuilt** → features/dashboard/DashboardHome.tsx |
| /library | **rebuilt** (split from Dashboard) → features/library/LibraryBrowser.tsx |
| /read/:contentId | **chrome rebuilt, core kept** (pages/Reader.tsx restyled in place; PdfStage pipeline untouched) |
| /tutor | **rebuilt** → features/tutor/TutorRoom.tsx |
| /notes | **rebuilt** → features/notes/NotesWorkspace.tsx |
| /exam-prep | **rebuilt** → features/exams/ExamPrepHub.tsx |
| /exam-prep/digital/:contentId | **rebuilt chrome, engine kept** → features/exams/DigitalExamPlayer.tsx |
| /mock-exam (legacy engine) | **rebuilt chrome, engine kept** → features/exams/MockExamRoom.tsx |
| /mock-exam (MATRIC OS) | **kept-logic** (MatricExam.tsx untouched — flag-gated engine) |
| /aptitude-hub | **rebuilt** → features/exams/AptitudeHubMap.tsx (brain-map geometry verbatim) |
| /flashcards, /study-cards | **rebuilt** → features/exams/FlashcardsLab.tsx, StudyCardsDesk.tsx |
| /mistakes, /mistakes/practice/:id | **rebuilt** → features/exams/MistakeLab.tsx, MistakePracticeRunner.tsx |
| /plans | **rebuilt** → features/exams/StudyPlansDesk.tsx |
| /groups, /rooms/:roomId | **rebuilt** → features/community/SquadsHub.tsx, SquadRoom.tsx (LiveKit wiring verbatim) |
| /todos, /focus, /calendar, /notifications | **rebuilt** → features/personal/* |
| /upgrade | **rebuilt** → features/personal/UpgradeDesk.tsx (TeleBirr payloads byte-identical) |
| /settings | **rebuilt** → features/personal/SettingsDesk.tsx |
| /achievements, /journey | **rebuilt** → features/personal/* |
| /coverage | **rebuilt** (public, editorial matrix) |
| /privacy, /terms | **chrome restyled, legal text byte-identical** |
| 404 | **rebuilt** |
| /pricing /about /faq /contact /tools /for-* /school-setup | **upgraded in place** |
| /admin | **rebuilt shell** → features/admin/AdminConsole.tsx (8 rebuilt sections + 9 reused legacy sections; all gates intact) |
| /school-admin | **rebuilt** → features/admin/SchoolDirectorConsole.tsx (aggregate-only privacy verbatim) |
| /admin/content-upload | **kept** (redirect stub) |
| /partner/:token | **restyle in place** (contract identical) |
| /:code (AffiliateRedirect) | **kept-logic** (load-bearing; zero changes) |
| /auth | auth backdrop rebranded (Round 1); flow untouched |
