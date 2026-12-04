// REBUILD HARNESS — wave 1 page fragment.
// One entry per rebuilt page: key → route path + lazy loader.

import type { PageEntry } from "./types";

export const wave1Pages: Record<string, PageEntry> = {
  dashboard: {
    path: "/dashboard",
    title: "Dashboard home",
    load: () => import("@/features/dashboard/DashboardHome"),
  },
  library: {
    path: "/library",
    title: "Library browser",
    load: () => import("@/features/library/LibraryBrowser"),
  },
  reader: {
    path: "/read/content-1",
    title: "PDF reader",
    load: () => import("@/pages/Reader"),
  },
};
