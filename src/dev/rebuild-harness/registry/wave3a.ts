// REBUILD HARNESS — agent fragment (wave 3a).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// exam-prep   → src/features/exams/ExamPrepHub.tsx  (rebuild of pages/ExamPrep.tsx)
// digital-exam→ src/features/exams/DigitalExamPlayer.tsx (rebuild of pages/DigitalExam.tsx,
//               new chrome around the SAME engine in components/exam/DigitalExamPlayer)
//               Mounted at /exam-prep/digital/content-2 — content-2 is the
//               "2016 EUEE Mathematics Examination" past_exam from
//               fixtures/dashboard.ts (kept consistent across both fixtures).

import type { PageEntry } from "./types";

export const wave3aPages: Record<string, PageEntry> = {
  "exam-prep": {
    path: "/exam-prep",
    title: "Exam Prep hub",
    load: () => import("@/features/exams/ExamPrepHub"),
  },
  "digital-exam": {
    path: "/exam-prep/digital/content-2",
    title: "Digital exam player",
    load: () => import("@/features/exams/DigitalExamPlayer"),
  },
};
