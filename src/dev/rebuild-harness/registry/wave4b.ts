// REBUILD HARNESS — wave 4b page fragment (Todos / Focus / Calendar / Notifications).
// Owned by exactly one rebuild agent — no shared-file conflicts.

import type { PageEntry } from "./types";

export const wave4bPages: Record<string, PageEntry> = {
  todos: {
    path: "/todos",
    title: "Todos desk",
    load: () => import("@/features/personal/TodosDesk"),
  },
  focus: {
    path: "/focus",
    title: "Focus studio (FlowState)",
    load: () => import("@/features/personal/FocusStudio"),
  },
  calendar: {
    path: "/calendar",
    title: "Calendar board",
    load: () => import("@/features/personal/CalendarBoard"),
  },
  notifications: {
    path: "/notifications",
    title: "Notifications inbox",
    load: () => import("@/features/personal/NotificationsInbox"),
  },
};
