// REBUILD HARNESS — agent fragment (wave 4c: Upgrade / Settings / Achievements / Journey).
// Owned by exactly one rebuild agent — no shared-file conflicts.

import type { PageEntry } from "./types";

export const wave4cPages: Record<string, PageEntry> = {
  upgrade: {
    path: "/upgrade",
    title: "Upgrade desk — TeleBirr payment",
    load: () => import("@/features/personal/UpgradeDesk"),
  },
  settings: {
    path: "/settings",
    title: "Settings control center",
    load: () => import("@/features/personal/SettingsDesk"),
  },
  achievements: {
    path: "/achievements",
    title: "Achievements wall",
    load: () => import("@/features/personal/AchievementsWall"),
  },
  journey: {
    path: "/journey",
    title: "Journey analytics",
    load: () => import("@/features/personal/JourneyAnalytics"),
  },
};
