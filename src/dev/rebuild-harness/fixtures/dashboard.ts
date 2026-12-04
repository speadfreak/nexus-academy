// REBUILD HARNESS — dashboard + library fixtures.
//
// Shapes mirror the production backend return values as consumed by
// Dashboard.tsx, AppBootstrap.tsx, DashboardShell.tsx, QuizFlow.tsx,
// StudentSchoolCard.tsx (see docs/REBUILD_INVENTORY.md §2).

import type { FixtureTable } from "./types";

const now = Date.now();
const DAY = 86_400_000;

function dayKey(offsetDays: number): string {
  const d = new Date(now - offsetDays * DAY);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const dashboardFixtures: FixtureTable = {
  fixtures: {
    // ── AppBootstrap (single-subscription shell) ──────────────────────
    "profile.getProfile": {
      _id: "user-1",
      userId: "user-1",
      displayName: "Abel Tesfaye",
      username: "abel",
      email: "abel@example.com",
      gradeLevel: 11,
      stream: "natural",
      avatarUrl: null,
      createdAt: now - 90 * DAY,
    },
    "admin.isCurrentUserAdmin": null,
    "configKeys.getMultiLanguageEnabled": true,
    "configKeys.getSchoolFeatureEnabled": true,
    "configKeys.getMatricOsEnabled": true,
    "tour.getTourStatus": null,

    // ── use-auth (imperative currentUser) ─────────────────────────────
    "users.currentUser": {
      _id: "user-1",
      name: "Abel Tesfaye",
      email: "abel@example.com",
      role: "user",
    },

    // ── Subjects taxonomy ─────────────────────────────────────────────
    "subjects.getAll": [
      { _id: "sub-math", name: "Mathematics", slug: "mathematics", stream: "natural" },
      { _id: "sub-phys", name: "Physics", slug: "physics", stream: "natural" },
      { _id: "sub-chem", name: "Chemistry", slug: "chemistry", stream: "natural" },
      { _id: "sub-bio", name: "Biology", slug: "biology", stream: "natural" },
      { _id: "sub-eng", name: "English", slug: "english", stream: "common" },
      { _id: "sub-hist", name: "History", slug: "history", stream: "social" },
      { _id: "sub-geo", name: "Geography", slug: "geography", stream: "social" },
      { _id: "sub-econ", name: "Economics", slug: "economics", stream: "social" },
      { _id: "sub-sat", name: "Scholastic Aptitude Test", slug: "scholastic-aptitude-test", stream: "common" },
    ],

    // ── Bookmarks ─────────────────────────────────────────────────────
    "bookmarks.getMyBookmarkIds": ["content-1", "content-4"],

    // ── Subscription / entitlements ───────────────────────────────────
    "subscriptions.getEntitlements": {
      premiumAccess: true,
      status: "active",
      planTier: "premium",
      trialActiveDays: 0,
      trialDaysRemaining: 0,
      trialStartedAt: null,
      expiresAt: now + 120 * DAY,
      paymentId: null,
      source: "manual_telebirr",
    },
    "subscriptions.getSubscriptionStatus": {
      status: "active",
      planTier: "premium",
      trialActiveDays: 0,
      trialDaysRemaining: 0,
      trialStartedAt: null,
      expiresAt: now + 120 * DAY,
    },

    // ── Daily quote ───────────────────────────────────────────────────
    "quotes.getTodaysQuote": {
      text: "Education is the most powerful weapon which you can use to change the world.",
      author: "Nelson Mandela",
      dateAssigned: dayKey(0),
      generated: false,
    },

    // ── Learning loop ─────────────────────────────────────────────────
    "learning.getNextAction": {
      type: "review_mistakes",
      title: "Review 3 overdue mistakes",
      reason: "3 mistakes from past papers are due for spaced review today — clearing them now is the highest-value 15 minutes of your day.",
      href: "/mistakes",
      cta: "Open Mistake Lab",
      etaMinutes: 15,
      subjectId: null,
    },
    "learning.getMistakeStats": {
      open: 7,
      dueNow: 3,
      mastered: 21,
      confidentOpen: 4,
    },

    // ── Memory engine ─────────────────────────────────────────────────
    "flashcards.getMemoryStats": {
      totalCards: 148,
      dueCards: 12,
      matureCards: 61,
      learningCards: 87,
      retentionRate: 0.86,
    },

    // ── Daily challenge ───────────────────────────────────────────────
    "dailyChallenge.getTodaysChallenges": [
      {
        subjectId: "sub-math",
        subjectName: "Mathematics",
        stream: "natural",
        question: "What is the derivative of f(x) = 3x² + 5x − 2?",
        options: ["f′(x) = 6x + 5", "f′(x) = 3x + 5", "f′(x) = 6x² + 5x", "f′(x) = 9x + 5"],
        answered: false,
        answeredCorrectly: null,
        explanation: null,
      },
      {
        subjectId: "sub-phys",
        subjectName: "Physics",
        stream: "natural",
        question: "A body in free fall near Earth's surface accelerates at roughly…",
        options: ["9.8 m/s²", "3.0 m/s²", "12.4 m/s²", "0 m/s²"],
        answered: true,
        answeredCorrectly: true,
        explanation: "Near Earth's surface, g ≈ 9.8 m/s² downward regardless of mass.",
      },
    ],

    // ── XP / level ────────────────────────────────────────────────────
    "xp.getMyLevel": {
      totalXp: 4820,
      currentLevel: 12,
      xpForNext: 5400,
      xpToNext: 580,
      progressToNext: 0.84,
      recentXp: [
        { _id: "xp-1", amount: 25, reason: "Daily challenge", createdAt: now - 2 * 3600_000 },
        { _id: "xp-2", amount: 120, reason: "Mock exam completed", createdAt: now - DAY },
        { _id: "xp-3", amount: 40, reason: "Flashcards reviewed", createdAt: now - 2 * DAY },
      ],
    },

    // ── Reminders ─────────────────────────────────────────────────────
    "reminders.getReminderBanner": {
      show: false,
      hour: 19,
      studiedToday: true,
    },

    // ── Library content (capped list, saved-first) ────────────────────
    "content.getContent": [
      {
        _id: "content-1",
        title: "Mathematics Student Textbook — Grade 11",
        contentType: "textbook",
        grade: 11,
        subjectId: "sub-math",
        subjectName: "Mathematics",
        subjectSlug: "mathematics",
        subjectStream: "natural",
        fileUrl: "https://example.com/math-11.pdf",
        fileSizeBytes: 8_450_000,
        pageCount: 320,
        isPremium: false,
        createdAt: now - 40 * DAY,
        bookmarked: true,
        bookmarkedAt: now - 2 * DAY,
      },
      {
        _id: "content-2",
        title: "2016 EUEE Mathematics Examination",
        contentType: "past_exam",
        grade: 12,
        subjectId: "sub-math",
        subjectName: "Mathematics",
        subjectSlug: "mathematics",
        subjectStream: "natural",
        examYear: 2016,
        examPrepSubtype: "national_past_paper",
        durationMinutes: 120,
        fileUrl: "https://example.com/euee-2016-math.pdf",
        fileSizeBytes: 2_100_000,
        pageCount: 12,
        isPremium: true,
        createdAt: now - 30 * DAY,
        bookmarked: false,
      },
      {
        _id: "content-3",
        title: "Physics Unit 4: Electromagnetism — Worksheet",
        contentType: "worksheet",
        grade: 11,
        subjectId: "sub-phys",
        subjectName: "Physics",
        subjectSlug: "physics",
        subjectStream: "natural",
        fileUrl: "https://example.com/phys-u4-ws.pdf",
        fileSizeBytes: 640_000,
        pageCount: 6,
        isPremium: false,
        createdAt: now - 12 * DAY,
        bookmarked: false,
      },
      {
        _id: "content-4",
        title: "Chemistry Student Textbook — Grade 12",
        contentType: "textbook",
        grade: 12,
        subjectId: "sub-chem",
        subjectName: "Chemistry",
        subjectSlug: "chemistry",
        subjectStream: "natural",
        fileUrl: "https://example.com/chem-12.pdf",
        fileSizeBytes: 9_320_000,
        pageCount: 356,
        isPremium: false,
        createdAt: now - 8 * DAY,
        bookmarked: true,
        bookmarkedAt: now - DAY,
      },
      {
        _id: "content-5",
        title: "English Student Textbook — Grade 9",
        contentType: "textbook",
        grade: 9,
        subjectId: "sub-eng",
        subjectName: "English",
        subjectSlug: "english",
        subjectStream: "common",
        fileUrl: "https://example.com/eng-9.pdf",
        fileSizeBytes: 7_110_000,
        pageCount: 264,
        isPremium: false,
        createdAt: now - 3 * DAY,
        bookmarked: false,
      },
      {
        _id: "content-6",
        title: "2015 EUEE Physics Examination",
        contentType: "past_exam",
        grade: 12,
        subjectId: "sub-phys",
        subjectName: "Physics",
        subjectSlug: "physics",
        subjectStream: "natural",
        examYear: 2015,
        examPrepSubtype: "national_past_paper",
        durationMinutes: 120,
        fileUrl: "https://example.com/euee-2015-phys.pdf",
        fileSizeBytes: 1_900_000,
        pageCount: 14,
        isPremium: false,
        createdAt: now - 2 * DAY,
        bookmarked: false,
      },
      {
        _id: "content-7",
        title: "History Student Textbook — Grade 10",
        contentType: "textbook",
        grade: 10,
        subjectId: "sub-hist",
        subjectName: "History",
        subjectSlug: "history",
        subjectStream: "social",
        fileUrl: "https://example.com/hist-10.pdf",
        fileSizeBytes: 6_880_000,
        pageCount: 288,
        isPremium: false,
        createdAt: now - DAY,
        bookmarked: false,
      },
      {
        _id: "content-8",
        title: "Biology Student Guide — Grade 11 (Teacher's Companion)",
        contentType: "teacher_guide",
        grade: 11,
        subjectId: "sub-bio",
        subjectName: "Biology",
        subjectSlug: "biology",
        subjectStream: "natural",
        fileUrl: "https://example.com/bio-11-guide.pdf",
        fileSizeBytes: 3_400_000,
        pageCount: 96,
        isPremium: true,
        createdAt: now - 6 * 3600_000,
        bookmarked: false,
      },
    ],

    // ── Library stats (scans ALL items) ───────────────────────────────
    "content.getLibraryStats": {
      total: 214,
      byContentType: {
        textbook: 38,
        past_exam: 74,
        worksheet: 52,
        student_guide: 28,
        teacher_guide: 22,
      },
      byGrade: { 9: 51, 10: 54, 11: 57, 12: 52 },
      bySubject: [
        { subjectId: "sub-math", slug: "mathematics", name: "Mathematics", count: 34 },
        { subjectId: "sub-phys", slug: "physics", name: "Physics", count: 31 },
        { subjectId: "sub-chem", slug: "chemistry", name: "Chemistry", count: 29 },
        { subjectId: "sub-bio", slug: "biology", name: "Biology", count: 27 },
        { subjectId: "sub-eng", slug: "english", name: "English", count: 26 },
        { subjectId: "sub-hist", slug: "history", name: "History", count: 24 },
        { subjectId: "sub-geo", slug: "geography", name: "Geography", count: 21 },
        { subjectId: "sub-econ", slug: "economics", name: "Economics", count: 20 },
        { subjectId: "sub-sat", slug: "scholastic-aptitude-test", name: "Scholastic Aptitude Test", count: 2 },
      ],
    },

    // ── Study sessions ────────────────────────────────────────────────
    "studySessions.getStreak": {
      currentStreak: 9,
      longestStreak: 21,
      lastStudyDate: dayKey(0),
      totalHoursStudied: 47.5,
    },
    "studySessions.getWeekActivity": [
      { date: dayKey(6), startMs: now - 6 * DAY, endMs: now - 5 * DAY, seconds: 2100, hours: 0.58 },
      { date: dayKey(5), startMs: now - 5 * DAY, endMs: now - 4 * DAY, seconds: 3600, hours: 1.0 },
      { date: dayKey(4), startMs: now - 4 * DAY, endMs: now - 3 * DAY, seconds: 1500, hours: 0.42 },
      { date: dayKey(3), startMs: now - 3 * DAY, endMs: now - 2 * DAY, seconds: 5400, hours: 1.5 },
      { date: dayKey(2), startMs: now - 2 * DAY, endMs: now - DAY, seconds: 4200, hours: 1.17 },
      { date: dayKey(1), startMs: now - DAY, endMs: now, seconds: 6300, hours: 1.75 },
      { date: dayKey(0), startMs: now, endMs: now + DAY, seconds: 2400, hours: 0.67 },
    ],

    // ── Todos ─────────────────────────────────────────────────────────
    "todos.list": [
      { _id: "todo-1", userId: "user-1", text: "Finish Unit 5 problem set", isDone: false, createdAt: now - DAY, dueDate: null, priority: "high" },
      { _id: "todo-2", userId: "user-1", text: "Review Adwa timeline flashcards", isDone: false, createdAt: now - 2 * DAY, dueDate: null, priority: "normal" },
      { _id: "todo-3", userId: "user-1", text: "Submit TeleBirr payment screenshot", isDone: false, createdAt: now - 3 * DAY, dueDate: null, priority: "normal" },
      { _id: "todo-4", userId: "user-1", text: "Read Chemistry chapter 8", isDone: true, createdAt: now - 4 * DAY, dueDate: null, priority: "normal" },
    ],

    // ── Schools (student card) ────────────────────────────────────────
    "schools.studentGetMyClasses": [],
    "schools.studentGetSchoolSeatStatus": null,

    // ── Quizzes (QuizFlow) ────────────────────────────────────────────
    "quizzes.generateQuiz": null,
  },
};
