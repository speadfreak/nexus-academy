// REBUILD HARNESS — agent fragment (wave 2).
// Owned by exactly one rebuild agent — no shared-file conflicts.

import type { PageEntry } from "./types";

export const wave2Pages: Record<string, PageEntry> = {
  tutor: {
    path: "/tutor",
    title: "AI Tutor",
    load: () => import("@/features/tutor/TutorRoom"),
  },
};
