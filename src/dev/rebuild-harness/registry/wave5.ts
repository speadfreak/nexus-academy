// REBUILD HARNESS — agent fragment (wave 5: public pages).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
//   coverage      → /coverage (public library coverage matrix)
//   not-found     → the designed 404 (path string registered as-is —
//                   the page is the catch-all, any missing path shows it)
//   partner-stats → /partner/:secretToken (token-gated promoter stats;
//                   fixture token value is irrelevant to the stub)
//   pricing       → /pricing (honest free/premium breakdown)
//   about         → /about (founder story + JJ credit)

import type { PageEntry } from "./types";

export const wave5Pages: Record<string, PageEntry> = {
  coverage: {
    path: "/coverage",
    title: "Public coverage matrix",
    load: () => import("@/pages/Coverage"),
  },
  "not-found": {
    path: "/some-missing-page",
    title: "404 — page not found",
    load: () => import("@/pages/NotFound"),
  },
  "partner-stats": {
    path: "/partner/token-1",
    title: "Partner stats (token-gated)",
    load: () => import("@/pages/PartnerStats"),
  },
  pricing: {
    path: "/pricing",
    title: "Pricing — free forever tier",
    load: () => import("@/pages/marketing/Pricing"),
  },
  about: {
    path: "/about",
    title: "About — founder story",
    load: () => import("@/pages/marketing/About"),
  },
};
