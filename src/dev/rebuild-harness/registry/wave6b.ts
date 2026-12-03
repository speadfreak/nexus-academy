// REBUILD HARNESS — agent fragment (wave 6).
// Owned by exactly one rebuild agent — no shared-file conflicts.

import type { PageEntry } from "./types";

export const wave6bPages: Record<string, PageEntry> = {
  "school-admin": {
    path: "/school-admin",
    title: "School director console",
    load: () => import("@/features/admin/SchoolDirectorConsole"),
  },
};
