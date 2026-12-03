// REBUILD HARNESS — wave 4b fixture fragment (Todos / Focus / Calendar / Notifications).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Only keys NOT already covered by other fragments are defined here:
//   todos.list, subjects.getAll, studySessions.getStreak → dashboard.ts
//   studyPlans.getActivePlan → wave3c.ts (MissionPicker skip-gates it anyway)
//
// Shapes mirror the real backend returns as consumed by TodosDesk,
// FocusStudio, CalendarBoard and NotificationsInbox (see docs/REBUILD_INVENTORY.md §2):
//
//   focusSessions.getActive       {} → { session: FocusSessionSnapshot, remainingMs, elapsedMs } | null
//   focusSessions.getOverview     { days, subjectDays? } → FocusOverview
//   studySessions.getHistory      {} → { subjectId, subjectName, subjectSlug, subjectStream, seconds, hours, count }[]
//   studySessions.getRecentSessions { limit? } → { _id, subjectId, subjectName, durationSeconds, startedAt, endedAt }[]
//   calendar.listEvents           { startAt?, endAt? } → (Doc<"calendarEvents"> & { subjectName: string | null })[]
//   notifications.getMyNotificationsExtended {} → { notifications, unreadCount, totalCount, byType }

import type { FixtureTable } from "./types";

const now = Date.now();
const DAY = 86_400_000;

/** Local "YYYY-MM-DD" for a date offset by whole days from today. */
function dayKey(offsetDays: number): string {
  const d = new Date(now - offsetDays * DAY);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Local midnight of a day offset from today. */
function dayStart(offsetDays: number): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime() + offsetDays * DAY;
}

// ── Focus intelligence overview (12-week heatmap + subject split) ────────

const DAILY_SECONDS: { date: string; seconds: number }[] = Array.from({ length: 84 }, (_, i) => {
  const offset = 83 - i; // oldest first
  const d = new Date(dayStart(-offset));
  const dow = d.getDay();
  // Rest on Sundays, lighter weekends, steadier weekdays — deterministic.
  const base = dow === 0 ? 0 : dow === 6 ? 1500 : 2700;
  const wobble = ((offset * 137) % 1500) - 450;
  return { date: dayKey(offset), seconds: Math.max(0, base + wobble) };
});

const FOCUS_OVERVIEW = {
  dailySeconds: DAILY_SECONDS,
  subjectDist: [
    { subjectId: "sub-math", subjectName: "Mathematics", seconds: 9_240, sessions: 11 },
    { subjectId: "sub-phys", subjectName: "Physics", seconds: 6_480, sessions: 8 },
    { subjectId: "sub-chem", subjectName: "Chemistry", seconds: 4_320, sessions: 6 },
    { subjectId: "sub-eng", subjectName: "English", seconds: 2_760, sessions: 4 },
  ],
  missions: {
    completed: 26,
    abandoned: 5,
    totalCompletedSeconds: 22_800,
    avgCompletedSeconds: 877,
    reflected: 14,
    avgDistractions: 1.2,
    byMode: { pomodoro: 18, deep_work: 6, sprint: 5, custom: 2 },
  },
  totals: { totalMinutes: 2_850, scannedSessions: 31 },
};

// ── Study history + recent sessions (FocusStudio rails) ─────────────────

const RECENT_SESSIONS = [
  { _id: "ss-1", subjectId: "sub-math", subjectName: "Mathematics", durationSeconds: 2_700, startedAt: now - 3 * 3600_000, endedAt: now - 3 * 3600_000 + 2_700_000 },
  { _id: "ss-2", subjectId: "sub-phys", subjectName: "Physics", durationSeconds: 1_500, startedAt: now - DAY - 5 * 3600_000, endedAt: now - DAY - 5 * 3600_000 + 1_500_000 },
  { _id: "ss-3", subjectId: "sub-chem", subjectName: "Chemistry", durationSeconds: 3_000, startedAt: now - 2 * DAY - 2 * 3600_000, endedAt: now - 2 * DAY - 2 * 3600_000 + 3_000_000 },
  { _id: "ss-4", subjectId: "sub-math", subjectName: "Mathematics", durationSeconds: 900, startedAt: now - 3 * DAY - 7 * 3600_000, endedAt: now - 3 * DAY - 7 * 3600_000 + 900_000 },
  { _id: "ss-5", subjectId: "sub-eng", subjectName: "English", durationSeconds: 1_800, startedAt: now - 4 * DAY - 4 * 3600_000, endedAt: now - 4 * DAY - 4 * 3600_000 + 1_800_000 },
];

const STUDY_HISTORY = [
  { subjectId: "sub-math", subjectName: "Mathematics", subjectSlug: "mathematics", subjectStream: "natural", seconds: 9_240, hours: 2.6, count: 11 },
  { subjectId: "sub-phys", subjectName: "Physics", subjectSlug: "physics", subjectStream: "natural", seconds: 6_480, hours: 1.8, count: 8 },
  { subjectId: "sub-chem", subjectName: "Chemistry", subjectSlug: "chemistry", subjectStream: "natural", seconds: 4_320, hours: 1.2, count: 6 },
  { subjectId: "sub-eng", subjectName: "English", subjectSlug: "english", subjectStream: "common", seconds: 2_760, hours: 0.8, count: 4 },
];

// ── Calendar events (anchored around today, inside the current month) ────

function at(dayOffset: number, hour: number, minute = 0): number {
  return dayStart(dayOffset) + hour * 3600_000 + minute * 60_000;
}

const CALENDAR_EVENTS = [
  // Past — gives the month grid depth behind today.
  { _id: "cal-0", userId: "user-1", title: "Physics worksheet — forces", subjectId: "sub-phys", startAt: at(-2, 10), endAt: at(-2, 11, 30), type: "study_block" as const, sourceStudyPlanId: undefined, subjectName: "Physics" },
  { _id: "cal-1", userId: "user-1", title: "Chemistry lab prep", subjectId: "sub-chem", startAt: at(-4, 14), endAt: at(-4, 15), type: "study_block" as const, sourceStudyPlanId: "plan-1", subjectName: "Chemistry" },
  // Today — Today's Mission panel.
  { _id: "cal-2", userId: "user-1", title: "Force & motion review", subjectId: "sub-phys", startAt: at(0, 9), endAt: at(0, 10, 30), type: "study_block" as const, sourceStudyPlanId: "plan-1", subjectName: "Physics" },
  { _id: "cal-3", userId: "user-1", title: "Submit lab report", subjectId: undefined, startAt: at(0, 15), endAt: undefined, type: "reminder" as const, sourceStudyPlanId: undefined, subjectName: null },
  { _id: "cal-4", userId: "user-1", title: "Study group — library", subjectId: undefined, startAt: at(0, 17), endAt: at(0, 18), type: "custom" as const, sourceStudyPlanId: undefined, subjectName: null },
  // Ahead — countdown, upcoming blocks, reminders.
  { _id: "cal-5", userId: "user-1", title: "Mathematics unit test", subjectId: "sub-math", startAt: at(3, 8, 30), endAt: at(3, 10), type: "exam" as const, sourceStudyPlanId: undefined, subjectName: "Mathematics" },
  { _id: "cal-6", userId: "user-1", title: "Integration practice set", subjectId: "sub-math", startAt: at(5, 16), endAt: at(5, 17, 30), type: "study_block" as const, sourceStudyPlanId: "plan-1", subjectName: "Mathematics" },
  { _id: "cal-7", userId: "user-1", title: "Register for mock exam", subjectId: undefined, startAt: at(8, 9), endAt: undefined, type: "reminder" as const, sourceStudyPlanId: undefined, subjectName: null },
  { _id: "cal-8", userId: "user-1", title: "2016 EUEE Math past paper", subjectId: "sub-math", startAt: at(11, 9), endAt: at(11, 11), type: "study_block" as const, sourceStudyPlanId: "plan-1", subjectName: "Mathematics" },
  { _id: "cal-9", userId: "user-1", title: "EUEE Mathematics examination", subjectId: "sub-math", startAt: at(20, 8, 30), endAt: at(20, 10, 30), type: "exam" as const, sourceStudyPlanId: undefined, subjectName: "Mathematics" },
];

// ── Notifications inbox ─────────────────────────────────────────────────

const NOTIFICATIONS = [
  {
    _id: "notif-1",
    type: "achievement",
    title: "Achievement unlocked: Consistent Starter",
    body: "You studied 5 days in a row this week — the Consistent Starter badge is yours. Keep the rhythm going.",
    readAt: null,
    createdAt: now - 12 * 60_000,
    actionUrl: "/achievements",
  },
  {
    _id: "notif-2",
    type: "todo_due",
    title: "Todo due",
    body: "Finish Unit 5 problem set — due now. #todo:todo-1",
    readAt: null,
    createdAt: now - 2 * 3600_000,
    actionUrl: "/todos",
  },
  {
    _id: "notif-3",
    type: "plan_week",
    title: "Week 2 of your Mathematics plan is due",
    body: "Quadratic functions and simultaneous equations are scheduled this week. Open Plans to see the study blocks.",
    readAt: null,
    createdAt: now - 6 * 3600_000,
    actionUrl: "/plans",
  },
  {
    _id: "notif-4",
    type: "level_up",
    title: "Level 12 reached",
    body: "You crossed 4,800 XP. Level 13 unlocks the Momentum badge — 580 XP to go.",
    readAt: now - 5 * 3600_000,
    createdAt: now - 9 * 3600_000,
    actionUrl: null,
  },
  {
    _id: "notif-5",
    type: "group_join",
    title: "Meron joined your squad",
    body: "Meron Habte joined Grade 11 Natural Stream study group. Say hi and share your notes.",
    readAt: now - 8 * 3600_000,
    createdAt: now - DAY,
    actionUrl: "/groups",
  },
  {
    _id: "notif-6",
    type: "streak",
    title: "9-day streak going strong",
    body: "You logged focus time again yesterday. One more day this week ties your longest streak.",
    readAt: now - 30 * 3600_000,
    createdAt: now - DAY - 2 * 3600_000,
    actionUrl: null,
  },
  {
    _id: "notif-7",
    type: "milestone",
    title: "Milestone: 50 focus sessions",
    body: "Fifty completed FlowState sessions since you joined. That is 47 hours of deep work.",
    readAt: now - 3 * DAY,
    createdAt: now - 4 * DAY,
    actionUrl: null,
  },
  {
    _id: "notif-8",
    type: "update",
    title: "Mistake Lab got smarter",
    body: "Overdue mistakes now resurface with hints from your own notes. Check the lab for what is due today.",
    readAt: now - 6 * DAY,
    createdAt: now - 8 * DAY,
    actionUrl: "/mistakes",
  },
];

const BY_TYPE: Record<string, number> = {};
let UNREAD = 0;
for (const n of NOTIFICATIONS) {
  BY_TYPE[n.type] = (BY_TYPE[n.type] ?? 0) + 1;
  if (n.readAt === null) UNREAD += 1;
}

export const wave4bFixtures: FixtureTable = {
  fixtures: {
    // ── Focus (FlowState) ─────────────────────────────────────────────
    "focusSessions.getActive": null,
    "focusSessions.getOverview": FOCUS_OVERVIEW,
    "studySessions.getHistory": STUDY_HISTORY,
    "studySessions.getRecentSessions": RECENT_SESSIONS,

    // ── Calendar ──────────────────────────────────────────────────────
    "calendar.listEvents": CALENDAR_EVENTS,

    // ── Notifications ─────────────────────────────────────────────────
    "notifications.getMyNotificationsExtended": {
      notifications: NOTIFICATIONS,
      unreadCount: UNREAD,
      totalCount: NOTIFICATIONS.length,
      byType: BY_TYPE,
    },
  },
};
