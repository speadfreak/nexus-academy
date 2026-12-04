// REBUILD HARNESS — agent fragment (wave 6-a: Admin Command OS).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// admin → src/features/admin/AdminConsole.tsx (rebuild of pages/Admin.tsx)
//         The console keeps every legacy ?tab= ID (?tab=users, ?tab=finance,
//         …) and the `admin:navigate-tab` CustomEvent protocol, so the
//         harness screenshot (default = ?tab=dashboard) plus any manual
//         deep link keeps working.

import type { PageEntry } from "./types";

export const wave6aPages: Record<string, PageEntry> = {
  admin: {
    path: "/admin",
    title: "Admin Command OS",
    load: () => import("@/features/admin/AdminConsole"),
  },
};
