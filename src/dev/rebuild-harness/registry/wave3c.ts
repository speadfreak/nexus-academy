// REBUILD HARNESS — wave 3c page fragment (Aptitude hub / Plans / legacy Mock exam).
// Owned by exactly one rebuild agent — no shared-file conflicts.

import type { PageEntry } from "./types";

export const wave3cPages: Record<string, PageEntry> = {
  "aptitude-hub": {
    path: "/aptitude-hub",
    title: "Aptitude hub — brain map",
    load: () => import("@/features/exams/AptitudeHubMap"),
  },
  plans: {
    path: "/plans",
    title: "AI Study Commander",
    load: () => import("@/features/exams/StudyPlansDesk"),
  },
  "mock-exam": {
    path: "/mock-exam",
    title: "Mock exam room (legacy AI engine)",
    load: () => import("@/features/exams/MockExamRoom"),
  },
};
