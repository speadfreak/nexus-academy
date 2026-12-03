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
| 1 | Dashboard home | src/pages/Dashboard.tsx (split) | src/features/dashboard/DashboardHome.tsx | in progress |
| 1 | Library browsing | src/pages/Dashboard.tsx (split) | src/features/library/LibraryBrowser.tsx | in progress |
| 1 | PDF reader chrome | src/pages/Reader.tsx | chrome restyle, core untouched | pending |
| 2 | AI Tutor | src/pages/Tutor.tsx | src/features/tutor/… | pending |
| 2 | Notes | src/pages/Notes.tsx | src/features/notes/… | pending |
| 3 | Exam Prep hub | src/pages/ExamPrep.tsx | pending |
| 3 | Digital exam player | src/pages/DigitalExam.tsx | pending |
| 3 | Mock exam (legacy engine) | src/pages/MockExam.tsx | pending |
| 3 | MATRIC OS exam shell | src/pages/MatricExam.tsx | kept (flag-gated engine) |
| 3 | Aptitude/SAT hub | src/pages/AptitudeHub.tsx | pending |
| 3 | Flashcards | src/pages/Flashcards.tsx | pending |
| 3 | Study cards | src/pages/StudyCards.tsx | pending |
| 3 | Mistake lab | src/pages/Mistakes.tsx | pending |
| 3 | Mistake practice | src/pages/MistakePractice.tsx | pending |
| 3 | Study plans | src/pages/Plans.tsx | pending |
| 4 | Squads | src/pages/Groups.tsx | pending |
| 4 | Squad room (LiveKit) | src/pages/Room.tsx | pending |
| 4 | Todos | src/pages/Todos.tsx | pending |
| 4 | Focus (FlowState) | src/pages/Focus.tsx | pending |
| 4 | Calendar | src/pages/Calendar.tsx | pending |
| 4 | Notifications | src/pages/Notifications.tsx | pending |
| 4 | Achievements/XP | src/pages/Achievements.tsx | pending |
| 4 | Journey analytics | src/pages/Journey.tsx | pending |
| 4 | Upgrade / payments | src/pages/Upgrade.tsx | pending |
| 4 | Settings | src/pages/Settings.tsx | pending |
| 5 | Coverage | src/pages/Coverage.tsx | pending |
| 5 | Terms / Privacy | src/pages/TermsOfService.tsx, PrivacyPolicy.tsx | legal text unchanged, chrome restyle |
| 5 | 404 | src/pages/NotFound.tsx | pending |
| 5 | Pricing / For Schools / About / Contact / FAQ / Tools | src/pages/marketing/* | pending |
| 6 | Admin Command OS | src/pages/Admin.tsx | pending |
| 6 | School director console | src/pages/SchoolAdmin.tsx | pending |
| 6 | Partner stats | src/pages/PartnerStats.tsx | pending |

## Log

### Setup
- Dev-only rebuild harness: `rebuild-harness.html` + `src/dev/rebuild-harness/`
  (fixture-backed Convex stubs, `?page=` registry, `?theme=`/`?state=` params).
  Never imported by the production bundle; aliasing lives in
  `vite.config.rebuild-harness.ts`.
- Screenshot pipeline: `scripts/round2-screens.mjs` (Playwright, 4 modes per
  page, console-error + horizontal-overflow capture) →
  `docs/screenshots/<wave>/<page>-<mode>.png`.
