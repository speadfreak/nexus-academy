// REBUILD HARNESS — agent fixture fragment (wave 5: public pages).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Covers the queries used by the wave-5 public pages:
//   • coverage.getCoverageMatrix  → /coverage (public library matrix)
//   • affiliates.getPartnerStats  → /partner/:secretToken (promoter stats)
//   • configKeys.getKeyValue      → /pricing (live premium prices; the
//     stub resolver is args-blind, so one value serves all four keys —
//     the page falls back per-slot anyway)
//
// Shapes mirror the production backend return values as consumed by the
// pages (convex/coverage.ts CoverageMatrix, convex/affiliates.ts
// PartnerStatsData).

import type { FixtureTable } from "./types";

// ── Coverage matrix fixture ─────────────────────────────────────────────
// Mirrors convex/coverage.ts: subjects (real Ethiopian streams), grades
// 9–12, the five CONTENT_TYPES, one cell per subject × grade × type, and
// marginal totals computed FROM the cells so the page's quick stats,
// matrix and totals cards are mutually consistent. Deliberately includes
// gap cells (count 0) — that's the page's whole honesty point.

const SUBJECTS = [
  { _id: "sub-eng", name: "English", slug: "english", stream: "common" },
  { _id: "sub-math", name: "Mathematics", slug: "mathematics", stream: "common" },
  { _id: "sub-sat", name: "SAT", slug: "sat", stream: "common" },
  { _id: "sub-amh", name: "Amharic", slug: "amharic", stream: "social" },
  { _id: "sub-hist", name: "History", slug: "history", stream: "social" },
  { _id: "sub-geo", name: "Geography", slug: "geography", stream: "social" },
  { _id: "sub-econ", name: "Economics", slug: "economics", stream: "social" },
  { _id: "sub-phys", name: "Physics", slug: "physics", stream: "natural" },
  { _id: "sub-chem", name: "Chemistry", slug: "chemistry", stream: "natural" },
  { _id: "sub-bio", name: "Biology", slug: "biology", stream: "natural" },
];

const GRADES = [9, 10, 11, 12];
const CONTENT_TYPES = ["textbook", "past_exam", "worksheet", "student_guide", "teacher_guide"] as const;

// Deterministic pseudo-random (no Math.random — screenshots must be stable).
function cellCount(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const r = (h % 100) / 100;
  // ~30% honest gaps, otherwise 1–12 resources.
  if (r < 0.3) return 0;
  return Math.max(1, Math.round((r - 0.3) * 17));
}

const cells: Array<{
  subjectId: string;
  subjectName: string;
  subjectSlug: string;
  subjectStream: string;
  grade: number;
  contentType: (typeof CONTENT_TYPES)[number];
  count: number;
}> = [];

const bySubject: Record<string, number> = {};
const byGrade: Record<number, number> = {};
const byContentType: Record<string, number> = {};
for (const s of SUBJECTS) bySubject[s._id] = 0;
for (const g of GRADES) byGrade[g] = 0;
for (const ct of CONTENT_TYPES) byContentType[ct] = 0;
let grandTotal = 0;

for (const s of SUBJECTS) {
  for (const g of GRADES) {
    for (const ct of CONTENT_TYPES) {
      const count = cellCount(`${s._id}:${g}:${ct}`);
      cells.push({
        subjectId: s._id,
        subjectName: s.name,
        subjectSlug: s.slug,
        subjectStream: s.stream,
        grade: g,
        contentType: ct,
        count,
      });
      if (count > 0) {
        grandTotal += count;
        bySubject[s._id] += count;
        byGrade[g] += count;
        byContentType[ct] += count;
      }
    }
  }
}

// ── Partner stats fixture ───────────────────────────────────────────────
// Mirrors convex/affiliates.ts PartnerStatsData — AGGREGATE ONLY (the
// real query returns no student identities and neither does this).

const DAY = 86_400_000;
const now = Date.now();
const days = Array.from({ length: 30 }, (_, i) => {
  const ts = now - (29 - i) * DAY;
  const d = new Date(ts);
  const weekend = d.getDay() === 0 || d.getDay() === 6;
  const base = weekend ? 6 : 18;
  return {
    date: d.toISOString().slice(0, 10),
    label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    visits: base + ((i * 7) % 11) + (i > 20 ? 12 : 0),
    signups: Math.max(0, Math.round((base + ((i * 7) % 11)) / 9) + (i % 5 === 0 ? 2 : 0)),
  };
});

export const wave5Fixtures: FixtureTable = {
  fixtures: {
    "coverage.getCoverageMatrix": {
      subjects: SUBJECTS,
      grades: [...GRADES],
      contentTypes: [...CONTENT_TYPES],
      cells,
      totals: {
        bySubject,
        byGrade,
        byContentType,
        grandTotal,
      },
    },

    "affiliates.getPartnerStats": {
      displayName: "Melody",
      code: "MELODY",
      status: "active",
      programEnabled: true,
      welcomeMessage: "Share the link with your study crew — every signup counts.",
      totals: {
        visits: 842,
        signups: 96,
        payingUsers: 31,
        conversion: 31 / 842,
        pendingEtb: 1240,
        payableEtb: 930,
        paidEtb: 2400,
        lifetimeEarnedEtb: 4570,
        paidOutEtb: 2400,
        balanceEtb: 2170,
      },
      days,
      campaigns: [
        { campaign: "(no campaign)", visits: 512, signups: 58 },
        { campaign: "telegram", visits: 204, signups: 24 },
        { campaign: "video3", visits: 126, signups: 14 },
      ],
      payouts: [
        { paidAt: now - 12 * DAY, amountEtb: 1400, method: "telebirr" },
        { paidAt: now - 40 * DAY, amountEtb: 1000, method: "telebirr" },
      ],
      howItWorks: { holdHours: 72, minPayoutEtb: 200 },
    },

    // args-blind: serves all four PREMIUM_PRICE_* keys on /pricing.
    "configKeys.getKeyValue": { value: "199" },
  },
};
