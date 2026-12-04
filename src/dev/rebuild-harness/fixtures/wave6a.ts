// REBUILD HARNESS — agent fixture fragment (wave 6-a: Admin Command OS).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Fixes the admin identity AND the admin queries the console needs so the
// shell + key sections render loaded states. Merge order is
// [dashboard, wave1b, …, wave5, wave6a, wave6b] — later entries win in the
// Object.assign, so "admin.isCurrentUserAdmin" below intentionally
// OVERRIDES the dashboard.ts null (that file is owned by another agent and
// could not be edited).
//
// Shapes mirror convex/adminCenter.ts, convex/manualPayments.ts,
// convex/schools.ts, convex/configKeys.ts, convex/systemEvents.ts,
// convex/adminManagement.ts, convex/testimonials.ts — lean but sufficient
// for the default (?tab=dashboard) screenshot plus Users/Keys deep links.

import type { FixtureTable } from "./types";

const DAY = 86_400_000;
const now = Date.now();

const adminIdentity = {
  isAdmin: true,
  role: "super_admin",
  isCanonical: false,
  email: "owner@learnyx.et",
};

// adminCenter.listUsers — AdminUserRow shape (convex/adminCenter.ts).
const adminUsers = [
  "abebe", "hanna", "kebede", "selam", "dawit", "mekdes", "yonas",
  "liya", "samuel", "genet", "biruk", "meseret", "tariku", "alemu",
].map((name, i) => ({
  _id: `admin-user-${i + 1}`,
  name: name.charAt(0).toUpperCase() + name.slice(1) + " " + (i % 2 ? "Bekele" : "Haile"),
  email: `${name}@example.com`,
  isAnonymous: i === 13,
  role: i === 0 ? "admin" : null,
  createdAt: now - (30 + i * 9) * DAY,
  subscriptionStatus: i % 4 === 0 ? "trial" : i % 4 === 1 ? "active" : i % 4 === 2 ? "expired" : "none",
  trialActiveDays: i % 4 === 0 ? 3 : 0,
  freeTrialDays: 14,
  planTier: i % 4 === 1 ? "premium" : null,
  stream: i % 3 === 0 ? "natural" : i % 3 === 1 ? "social" : null,
  displayName: (name.charAt(0).toUpperCase() + name.slice(1)) + " " + (i % 2 ? "B." : "H."),
  usage: {
    studyHours: 40 - i,
    sessions: 26 - i,
    quizzes: 18 - (i % 9),
    xp: 4800 - i * 130,
    lastActiveAt: now - i * 5 * 3_600_000,
  },
}));

// adminCenter.getAdminDashboard — AdminDashboard shape.
const monthLabels = ["Feb ’26", "Mar ’26", "Apr ’26", "May ’26", "Jun ’26", "Jul ’26"];
const adminDashboard = {
  totals: {
    users: 1284,
    activeThisWeek: 412,
    activeToday: 138,
    contentItems: 356,
    payingUsers: 194,
    revenueTotal: 96800,
    revenueThisMonth: 12450,
    paymentsCompleted: 236,
    pendingRevenue: 3500,
    pendingManualSubmissions: 4,
    slaBreachedSubmissions: 1,
    paymentSuccessRate: 0.93,
    arpu: 62,
    estimatedLtv: 744,
    revenueChangePercent30d: 12,
    currency: "ETB",
    financeHealth: "green",
  },
  revenueByMonth: monthLabels.map((label, i) => ({
    label,
    revenue: 4200 + i * 1600,
    payments: 12 + i * 4,
  })),
  revenueByProvider: [
    { provider: "telebirr", total: 54200, count: 131 },
    { provider: "manual", total: 31800, count: 84 },
    { provider: "mpesa", total: 10800, count: 21 },
  ],
  revenueByDay: Array.from({ length: 30 }).map((_, i) => ({
    date: `2026-07-${String(i + 1).padStart(2, "0")}`,
    label: `07/${String(i + 1).padStart(2, "0")}`,
    revenue: 180 + Math.round(320 * Math.abs(Math.sin(i / 4))),
    payments: 1 + (i % 5),
  })),
  newUsersByMonth: monthLabels.map((label, i) => ({
    label,
    count: 60 + i * 22,
  })),
  contentByType: [
    { contentType: "textbook", count: 142 },
    { contentType: "past_exam", count: 96 },
    { contentType: "worksheet", count: 61 },
    { contentType: "student_guide", count: 34 },
    { contentType: "teacher_guide", count: 23 },
  ],
  usersByStream: [
    { stream: "natural", count: 712 },
    { stream: "social", count: 489 },
    { stream: "onboarding", count: 83 },
  ],
  subscriptionBreakdown: [
    { status: "active", count: 121 },
    { status: "trial", count: 73 },
    { status: "expired", count: 96 },
    { status: "none", count: 994 },
  ],
  powerUsers: [
    { userId: "admin-user-1", name: "Abebe Haile", xp: 4820, hours: 41, sessions: 26, quizzes: 18, streak: 22 },
    { userId: "admin-user-2", name: "Hanna Bekele", xp: 4310, hours: 38, sessions: 24, quizzes: 15, streak: 17 },
    { userId: "admin-user-3", name: "Kebede Haile", xp: 3955, hours: 33, sessions: 21, quizzes: 12, streak: 9 },
    { userId: "admin-user-4", name: "Selam Bekele", xp: 3410, hours: 29, sessions: 19, quizzes: 11, streak: 6 },
    { userId: "admin-user-5", name: "Dawit Haile", xp: 2980, hours: 24, sessions: 15, quizzes: 9, streak: 4 },
  ],
  recentSignups: adminUsers.slice(0, 6).map((u) => ({
    userId: u._id,
    name: u.name,
    email: u.email,
    createdAt: u.createdAt,
    isAnonymous: false,
  })),
};

export const wave6aFixtures: FixtureTable = {
  fixtures: {
    // ── Admin identity (overrides dashboard.ts null — later merge wins) ──
    "admin.isCurrentUserAdmin": { isAdmin: true, role: "super_admin" },
    "admin.getCurrentAdminInfo": adminIdentity,

    // ── Shell queues (notifications) ────────────────────────────────────
    "manualPayments.getPendingCount": { count: 3, latestId: "mps-1", latestSubmittedAt: now - 2 * 3_600_000 },
    "manualPayments.getPendingSubmissions": [
      {
        _id: "mps-1",
        userId: "admin-user-3",
        expectedAmount: 500,
        currency: "ETB",
        durationMonths: 1,
        method: "telebirr_personal",
        transactionRef: "TB-90231",
        proofStorageId: "storage-proof-1",
        status: "pending",
        submittedAt: now - 2 * 3_600_000,
        slaBreached: false,
        studentName: "Kebede Haile",
        studentEmail: "kebede@example.com",
      },
      {
        _id: "mps-2",
        userId: "admin-user-7",
        expectedAmount: 1200,
        currency: "ETB",
        durationMonths: 3,
        method: "telebirr_personal",
        transactionRef: "TB-90188",
        proofStorageId: "storage-proof-2",
        status: "pending",
        submittedAt: now - 30 * 3_600_000,
        slaBreached: true,
        studentName: "Yonas Bekele",
        studentEmail: "yonas@example.com",
      },
    ],
    "manualPayments.getPaymentConfig": {
      priceEtb: 500,
      slaHours: 24,
      goodwillBonusHours: 24,
      telebirrNumber: "0900123456",
      telebirrName: "Learnyx Academy ET",
    },
    "manualPayments.getUnmatchedIncomingPayments": [],
    "schools.adminListSeatSubmissions": [],
    "manualPayments.getProofUrl": { url: null },

    // ── Command Center ──────────────────────────────────────────────────
    "adminCenter.getAdminDashboard": adminDashboard,
    "systemEvents.getSystemHealthSummary": {
      last24hCount: 418,
      byType: [
        { eventType: "api_call", count: 296, errors: 7 },
        { eventType: "payment_event", count: 61, errors: 1 },
        { eventType: "room_event", count: 41, errors: 0 },
        { eventType: "content_event", count: 20, errors: 2 },
      ],
      errorRate: 0.024,
      avgAiLatencyMs: 812,
      aiCallsLast24h: 311,
      activeUsersRightNow: 19,
      lastEventAt: now - 4 * 60_000,
    },

    // ── People · Users (rebuilt AdminTable workspace) ───────────────────
    "adminCenter.listUsers": adminUsers,

    // ── Revenue · Finance ───────────────────────────────────────────────
    "adminCenter.getFinanceOverview": {
      totalEarned: 96800,
      thisMonth: 12450,
      last30Days: 11820,
      avgPayment: 410,
      completedCount: 236,
      pendingCount: 6,
      failedCount: 17,
      payingUsers: 194,
      conversionRate: 0.151,
      revenueByMonth: adminDashboard.revenueByMonth,
      revenueByProvider: adminDashboard.revenueByProvider,
      recentTransactions: [
        {
          _id: "pay-1",
          provider: "telebirr",
          amount: 500,
          currency: "ETB",
          status: "completed",
          createdAt: now - 3 * 3_600_000,
          completedAt: now - 3 * 3_600_000,
          providerTransactionId: "TB-90001",
          userEmail: "hanna@example.com",
          userName: "Hanna Bekele",
        },
        {
          _id: "pay-2",
          provider: "manual",
          amount: 1200,
          currency: "ETB",
          status: "pending",
          createdAt: now - 9 * 3_600_000,
          completedAt: null,
          providerTransactionId: null,
          userEmail: "yonas@example.com",
          userName: "Yonas Bekele",
        },
        {
          _id: "pay-3",
          provider: "mpesa",
          amount: 350,
          currency: "ETB",
          status: "failed",
          createdAt: now - 26 * 3_600_000,
          completedAt: null,
          providerTransactionId: "MP-77120",
          userEmail: "selam@example.com",
          userName: "Selam Bekele",
        },
        {
          _id: "pay-4",
          provider: "telebirr",
          amount: 500,
          currency: "ETB",
          status: "completed",
          createdAt: now - 31 * 3_600_000,
          completedAt: now - 30 * 3_600_000,
          providerTransactionId: "TB-89940",
          userEmail: "dawit@example.com",
          userName: "Dawit Haile",
        },
      ],
      pendingRevenue: 3500,
      pendingManualSubmissions: 4,
      approvedManualSubmissions: 81,
      rejectedManualSubmissions: 12,
      slaBreachedSubmissions: 1,
      revenueByDay: adminDashboard.revenueByDay,
      revenueChangePercent30d: 12,
      revenueChangePercent7d: 4,
      paymentSuccessRate: 0.93,
      arpu: 62,
      affiliateCommissionsAccrued: 4840,
      affiliateCommissionsPaid: 3960,
      netRevenueAfterCommissions: 91960,
      estimatedLtv: 744,
      currency: "ETB",
      health: "green",
    },
    "telegram.getContactGroupConfig": { chatId: "-1001998877665", inviteLink: "https://t.me/+learnyx-team" },

    // ── Keys & integrations (+ language master toggle) ──────────────────
    "configKeys.getKeyStatusesByCategory": [
      {
        id: "ai",
        label: "AI",
        icon: "bot",
        keys: [
          {
            key: "GROQ_API_KEY",
            label: "Groq AI (Primary AI)",
            category: "ai",
            description: "AI tutor, quizzes, plans, flashcards, content classification, recaps, quotes.",
            helpUrl: "https://console.groq.com/keys",
            helpLabel: "console.groq.com",
            configured: true,
            source: "database",
            updatedAt: now - 6 * DAY,
          },
          {
            key: "GEMINI_API_KEY",
            label: "Gemini AI (Mock Exams)",
            category: "ai",
            description: "Primary provider for mock exam generation.",
            helpUrl: "https://aistudio.google.com/apikey",
            helpLabel: "aistudio.google.com/apikey",
            configured: true,
            source: "database",
            updatedAt: now - 8 * DAY,
          },
        ],
      },
      {
        id: "payments",
        label: "Payments",
        icon: "wallet",
        keys: [
          {
            key: "TELEBIRR_APP_ID",
            label: "TeleBirr App ID",
            category: "payments",
            description: "Merchant application ID",
            configured: true,
            source: "database",
            updatedAt: now - 21 * DAY,
          },
          {
            key: "TELEBIRR_APP_KEY",
            label: "TeleBirr App Key",
            category: "payments",
            description: "Merchant application secret",
            configured: false,
            source: "env",
            updatedAt: null,
          },
        ],
      },
      {
        id: "comms",
        label: "Communications",
        icon: "send",
        keys: [
          {
            key: "TELEGRAM_BOT_TOKEN",
            label: "Telegram Bot Token",
            category: "comms",
            description: "Broadcast to channels + contact-form delivery",
            helpUrl: "https://t.me/BotFather",
            helpLabel: "@BotFather",
            configured: true,
            source: "database",
            updatedAt: now - 4 * DAY,
          },
        ],
      },
      {
        id: "system",
        label: "System",
        icon: "settings",
        keys: [
          {
            key: "MULTI_LANGUAGE_ENABLED",
            label: "Multi-Language UI Enabled",
            category: "system",
            description: "Master toggle — shows the language switcher to students.",
            configured: true,
            source: "database",
            updatedAt: now - 2 * DAY,
          },
        ],
      },
      {
        id: "auth",
        label: "Auth (env-only)",
        icon: "shield",
        keys: [
          {
            key: "GOOGLE_CLIENT_ID",
            label: "Google OAuth Client ID",
            category: "auth",
            description: "Google sign-in (requires Convex env var — see notice)",
            helpUrl: "https://console.cloud.google.com/apis/credentials",
            helpLabel: "Google Cloud Console",
            isEnvOnly: true,
            configured: true,
            source: "env",
            updatedAt: null,
          },
          {
            key: "GOOGLE_CLIENT_SECRET",
            label: "Google OAuth Client Secret",
            category: "auth",
            description: "Google sign-in (requires Convex env var — see notice)",
            helpUrl: "https://console.cloud.google.com/apis/credentials",
            helpLabel: "Google Cloud Console",
            isEnvOnly: true,
            configured: false,
            source: "env",
            updatedAt: null,
          },
        ],
      },
    ],
    "configKeys.listCustomKeys": [
      { key: "custom:EXAM_SMS_GATEWAY", label: "EXAM_SMS_GATEWAY", configured: true, source: "database", updatedAt: now - 11 * DAY },
    ],
    "configKeys.getBackendVersion": { version: 4, features: ["db_key_resolution"] },

    // ── Terminal ────────────────────────────────────────────────────────
    "systemEvents.getSystemEvents": {
      events: Array.from({ length: 14 }).map((_, i) => ({
        _id: `evt-${i + 1}`,
        eventType: ["api_call", "payment_event", "room_event", "content_event"][i % 4],
        source: i % 4 === 0 ? "ai.tutorMessage" : i % 4 === 1 ? "manualPayments.approveSubmission" : i % 4 === 2 ? "rooms.joinRoom" : "content.upload",
        status: i === 5 ? "error" : "success",
        userId: i % 3 === 0 ? `admin-user-${(i % 5) + 1}` : null,
        metadata: { provider: i % 4 === 0 ? "groq" : undefined, ms: 240 + i * 13 },
        durationMs: 240 + i * 13,
        createdAt: now - i * 7 * 60_000,
      })),
      nextCursor: null,
    },
    "adminCenter.getIntegrationStatus": [
      { id: "groq", label: "Groq AI", configured: true, calls24h: 311, errorRate: 0.02, lastUsedAt: now - 3 * 60_000 },
      { id: "telegram", label: "Telegram", configured: true, calls24h: 12, errorRate: 0, lastUsedAt: now - 2 * 3_600_000 },
      { id: "telebirr", label: "TeleBirr", configured: true, calls24h: 41, errorRate: 0.05, lastUsedAt: now - 11 * 60_000 },
      { id: "livekit", label: "LiveKit", configured: false, calls24h: 0, errorRate: 0, lastUsedAt: null },
      { id: "github", label: "GitHub", configured: true, calls24h: 3, errorRate: 0, lastUsedAt: now - 5 * 3_600_000 },
    ],
    "adminCenter.getSystemStatus": {
      keys: [
        { key: "GROQ_API_KEY", configured: true },
        { key: "GEMINI_API_KEY", configured: true },
        { key: "TELEBIRR_APP_KEY", configured: false },
        { key: "TELEGRAM_BOT_TOKEN", configured: true },
        { key: "LIVEKIT_URL", configured: false },
        { key: "GITHUB_TOKEN", configured: true },
      ],
      convexUrl: "https://learnyx-convex.convex.cloud",
    },

    // ── Safety reports ──────────────────────────────────────────────────
    "safety.listReports": [
      {
        _id: "report-1",
        status: "open",
        reason: "inappropriate_content",
        details: "Someone posted a fake exam leak link in the study group.",
        createdAt: now - 5 * 3_600_000,
        reporter: { name: "Selam Bekele", email: "selam@example.com" },
        reported: { name: "Tariku Haile", email: "tariku@example.com" },
        room: { name: "Grade 12 Natural Science", status: "active" },
        group: null,
        reportedGroupMemberships: [{ groupId: "group-1", name: "EUEE 2026 Prep" }],
      },
      {
        _id: "report-2",
        status: "reviewed",
        reason: "harassment",
        details: null,
        createdAt: now - 2 * DAY,
        reporter: { name: "Liya Bekele", email: "liya@example.com" },
        reported: { name: "Alemu Haile", email: "alemu@example.com" },
        room: null,
        group: { name: "Chemistry Crew" },
        reportedGroupMemberships: [],
      },
    ],

    // ── Testimonials (reused section) ───────────────────────────────────
    "testimonials.listAllAdmin": [
      {
        _id: "testi-1",
        userId: "admin-user-2",
        submitterName: "Hanna Bekele",
        roleLabel: "Grade 12 student",
        messageText: "The digital past papers finally made EUEE prep feel manageable. I went from 43% to 78% in two months.",
        starRating: 5,
        status: "pending",
        featured: false,
        displayOrder: 0,
        submittedAt: now - 1 * DAY,
        reviewedAt: null,
        isVerifiedStudent: true,
        submitterEmail: "hanna@example.com",
      },
      {
        _id: "testi-2",
        userId: "admin-user-1",
        submitterName: "Abebe Haile",
        roleLabel: "Freshman, AAU",
        messageText: "The AI tutor explains textbook concepts in Amharic better than my cram school did.",
        starRating: 5,
        status: "approved",
        featured: true,
        displayOrder: 1,
        submittedAt: now - 9 * DAY,
        reviewedAt: now - 8 * DAY,
        isVerifiedStudent: true,
        submitterEmail: "abebe@example.com",
      },
      {
        _id: "testi-3",
        userId: null,
        submitterName: "Mekdes Bekele",
        roleLabel: "Parent",
        messageText: "Weekly progress digests helped me actually follow my daughter's preparation.",
        starRating: 4,
        status: "approved",
        featured: false,
        displayOrder: 2,
        submittedAt: now - 15 * DAY,
        reviewedAt: now - 14 * DAY,
        isVerifiedStudent: false,
        submitterEmail: null,
      },
    ],

    // ── Admins team (reused section) — listAdmins is an ACTION fetched
    // imperatively (the harness stub returns { success: true } for all
    // actions, so that section renders its empty state gracefully);
    // listAuditLog is a query and IS fixture-driven.
    "adminManagement.listAuditLog": [
      {
        _id: "audit-1",
        actorUserId: "admin-user-1",
        action: "payment.approved",
        targetType: "payment",
        targetId: "mps-1",
        details: "Approved manual submission TB-90231 (500 ETB)",
        createdAt: now - 4 * 3_600_000,
        actorName: "Owner Abel",
        actorEmail: "owner@learnyx.et",
      },
      {
        _id: "audit-2",
        actorUserId: "admin-user-1",
        action: "user.setPremium",
        targetType: "user",
        targetId: "admin-user-2",
        details: "Activated premium for hanna@example.com (30 days)",
        createdAt: now - 26 * 3_600_000,
        actorName: "Owner Abel",
        actorEmail: "owner@learnyx.et",
      },
    ],
  },
};
