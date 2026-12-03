// REBUILD HARNESS — agent fragment (wave 3-b).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Flashcards / Study Cards / Mistake Lab / Mistake Practice (Wave 3).

import type { PageEntry } from "./types";

export const wave3bPages: Record<string, PageEntry> = {
  flashcards: {
    path: "/flashcards",
    title: "Flashcards Lab",
    load: () => import("@/features/exams/FlashcardsLab"),
  },
  "study-cards": {
    path: "/study-cards",
    title: "Study Cards Desk",
    load: () => import("@/features/exams/StudyCardsDesk"),
  },
  mistakes: {
    path: "/mistakes",
    title: "Mistake Lab",
    load: () => import("@/features/exams/MistakeLab"),
  },
  "mistake-practice": {
    path: "/mistakes/practice/mistake-1",
    title: "Mistake Practice",
    load: () => import("@/features/exams/MistakePracticeRunner"),
  },
};
