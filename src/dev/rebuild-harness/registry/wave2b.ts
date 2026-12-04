// REBUILD HARNESS — agent fragment (wave 2-b: Notes workspace).
// Owned by exactly one rebuild agent — no shared-file conflicts.

import type { PageEntry } from "./types";

export const wave2bPages: Record<string, PageEntry> = {
  notes: {
    path: "/notes",
    title: "Notes",
    load: () => import("@/features/notes/NotesWorkspace"),
  },
};
