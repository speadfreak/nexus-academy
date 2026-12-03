// REBUILD HARNESS — wave 4c fixtures (Upgrade / Settings / Achievements / Journey).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Shapes mirror the production backend return values as consumed by the
// rebuilt pages (see docs/REBUILD_INVENTORY.md §2). dashboard.ts already
// covers profile.getProfile, subscriptions.getSubscriptionStatus /
// getEntitlements, xp.getMyLevel, studySessions.getStreak / getWeekActivity,
// bookmarks.getMyBookmarkIds, reminders.getReminderBanner — NOT redefined here.
//
// NOTE: journey.getJourney is intentionally re-provided here as a superset
// of the wave3a fixture (adds subjectStream/sessions on hoursBySubject and
// populates topicCompletion + correlations) so the Journey analytics page
// can render its full chart set. Key compatibility is preserved.

import type { FixtureTable } from "./types";

const now = Date.now();
const DAY = 86_400_000;
const HOUR = 3_600_000;

export const wave4cFixtures: FixtureTable = {
  fixtures: {
    // ── Manual payments (TeleBirr) ─────────────────────────────────────
    "manualPayments.getPaymentConfig": {
      priceEtb: 500,
      slaHours: 24,
      goodwillBonusHours: 24,
      telebirrNumber: "0911 234 567",
      telebirrName: "Learnyx Academy ET",
    },
    "manualPayments.getPricingOptions": {
      monthlyPrice: 500,
      presets: [
        { months: 1, price: 500, savingsPercent: 0 },
        { months: 3, price: 1350, savingsPercent: 10 },
        { months: 6, price: 2400, savingsPercent: 20 },
        { months: 12, price: 4200, savingsPercent: 30 },
      ],
    },
    "manualPayments.getMySubmissions": [
      {
        _id: "mps-1",
        userId: "user-1",
        expectedAmount: 1350,
        currency: "ETB",
        durationMonths: 3,
        method: "telebirr_personal",
        transactionRef: "DHA1O2T6RN",
        proofStorageId: "storage-1",
        status: "approved",
        submittedAt: now - 6 * DAY,
        reviewedAt: now - 6 * DAY + 3 * HOUR,
        reviewedBy: "admin-1",
        slaBreached: false,
      },
      {
        _id: "mps-2",
        userId: "user-1",
        expectedAmount: 500,
        currency: "ETB",
        durationMonths: 1,
        method: "telebirr_personal",
        transactionRef: "K7B2M9QZ1P",
        proofStorageId: "storage-2",
        status: "pending",
        submittedAt: now - 5 * HOUR,
        slaBreached: false,
      },
      {
        _id: "mps-3",
        userId: "user-1",
        expectedAmount: 500,
        currency: "ETB",
        durationMonths: 1,
        method: "telebirr_personal",
        transactionRef: "WRONGREF01",
        proofStorageId: "storage-3",
        status: "rejected",
        submittedAt: now - 9 * DAY,
        reviewedAt: now - 9 * DAY + 2 * HOUR,
        reviewedBy: "admin-1",
        rejectionReason: "Reference number does not match a real TeleBirr transfer.",
        slaBreached: false,
      },
    ],
    "paymentsDb.getMyPayments": [
      {
        _id: "pay-1",
        userId: "user-1",
        provider: "telebirr",
        amount: 500,
        currency: "ETB",
        providerTransactionId: "tb-legacy-1",
        status: "completed",
        createdAt: now - 40 * DAY,
        completedAt: now - 40 * DAY + HOUR,
      },
    ],

    // ── Referrals + promoter perk ──────────────────────────────────────
    "marketing.getMyReferralCode": { code: "ABEL7X", enabled: true },
    "marketing.getMyReferralStats": {
      signedUp: 4,
      converted: 2,
      rewarded: 2,
      totalRewardDays: 14,
    },
    "marketing.validateDiscountCode": {
      valid: true,
      discountType: "percent",
      value: 10,
      adjustedAmount: 450,
    },
    "affiliates.getMyPromoterPerk": { perkCode: "MELODY10", promoterName: "Melody" },

    // ── Settings: Telegram digest link + reminder settings ─────────────
    "telegram.getMyTelegramLink": {
      _id: "tgl-1",
      telegramChatId: "834912220",
      linkedAt: now - 21 * DAY,
      lastDigestSentAt: now - 3 * DAY,
    },
    "reminders.getReminderSettings": {
      enabled: true,
      hour: 19,
      pendingReminder: false,
    },

    // ── Settings: data footprint inputs ────────────────────────────────
    "ai.listConversations": [
      {
        _id: "conv-1",
        title: "Kinematics — free fall",
        subjectId: "sub-phys",
        subjectName: "Physics",
        updatedAt: now - 2 * HOUR,
      },
      {
        _id: "conv-2",
        title: "Integration by parts",
        subjectId: "sub-math",
        subjectName: "Mathematics",
        updatedAt: now - DAY,
      },
    ],
    "studySessions.getRecentSessions": [
      {
        _id: "ss-1",
        subjectId: "sub-math",
        subjectName: "Mathematics",
        durationSeconds: 2700,
        startedAt: now - 5 * HOUR,
        endedAt: now - 5 * HOUR + 2700_000,
      },
    ],

    // ── Achievements (definitions + earned rows merged server-side) ────
    "achievements.getMyAchievements": [
      { id: "first_session", name: "First Step", description: "Log your first focus session.", icon: "Footprints", tier: "bronze", earnedAt: now - 30 * DAY },
      { id: "quiz_first", name: "First Check", description: "Complete your first quiz.", icon: "HelpCircle", tier: "bronze", earnedAt: now - 28 * DAY },
      { id: "daily_challenge_first", name: "Daily Driver", description: "Complete your first daily challenge.", icon: "CalendarCheck", tier: "bronze", earnedAt: now - 12 * DAY },
      { id: "group_first", name: "Study Squad", description: "Join your first study group.", icon: "Users", tier: "bronze", earnedAt: null },
      { id: "first_streak_7", name: "Week on Fire", description: "Keep a 7-day study streak.", icon: "Flame", tier: "silver", earnedAt: now - 9 * DAY },
      { id: "quiz_perfect", name: "Perfect Paper", description: "Score 100% on a quiz.", icon: "Target", tier: "silver", earnedAt: null },
      { id: "all_stream_subjects_week", name: "Full Coverage", description: "Study all three of your stream's subjects in one week.", icon: "Layers", tier: "silver", earnedAt: null },
      { id: "hours_10_subject", name: "Deep Dive", description: "Study 10 hours in a single subject.", icon: "Timer", tier: "silver", earnedAt: null },
      { id: "plan_complete", name: "Plan Executed", description: "Complete a full AI study plan.", icon: "Map", tier: "gold", earnedAt: null },
      { id: "first_streak_30", name: "Unstoppable Month", description: "Keep a 30-day study streak.", icon: "Zap", tier: "gold", earnedAt: null },
    ],

    // ── Journey analytics (superset of the wave3a fixture) ─────────────
    "journey.getJourney": {
      premiumAccess: true,
      hoursBySubject: [
        { subjectId: "sub-math", subjectName: "Mathematics", subjectStream: "natural", hours: 12.5, sessions: 14 },
        { subjectId: "sub-phys", subjectName: "Physics", subjectStream: "natural", hours: 8.2, sessions: 9 },
        { subjectId: "sub-chem", subjectName: "Chemistry", subjectStream: "natural", hours: 5.75, sessions: 7 },
        { subjectId: "sub-eng", subjectName: "English", subjectStream: "common", hours: 3.1, sessions: 4 },
      ],
      quizTrend: [
        { id: "jq-1", subjectName: "Mathematics", subjectId: "sub-math", score: 11, total: 20, pct: 55, completedAt: now - 8 * DAY },
        { id: "jq-2", subjectName: "Physics", subjectId: "sub-phys", score: 18, total: 20, pct: 90, completedAt: now - 7 * DAY },
        { id: "jq-3", subjectName: "Mathematics", subjectId: "sub-math", score: 9, total: 20, pct: 45, completedAt: now - 5 * DAY },
        { id: "jq-4", subjectName: "Chemistry", subjectId: "sub-chem", score: 14, total: 20, pct: 70, completedAt: now - 4 * DAY },
        { id: "jq-5", subjectName: "Mathematics", subjectId: "sub-math", score: 16, total: 20, pct: 80, completedAt: now - 2 * DAY },
        { id: "jq-6", subjectName: "Physics", subjectId: "sub-phys", score: 15, total: 20, pct: 75, completedAt: now - DAY },
      ],
      topicCompletion: [
        { subjectId: "sub-math", subjectName: "Mathematics", completed: 14, total: 20, pct: 70 },
        { subjectId: "sub-phys", subjectName: "Physics", completed: 6, total: 18, pct: 33 },
        { subjectId: "sub-chem", subjectName: "Chemistry", completed: 9, total: 16, pct: 56 },
      ],
      correlations: [
        {
          topicId: "topic-1",
          topicName: "Vectors and scalars",
          grade: 11,
          subjects: ["Physics", "Mathematics"],
          contentTitles: ["Physics Student Textbook — Grade 11", "Mathematics Student Textbook — Grade 11"],
        },
        {
          topicId: "topic-2",
          topicName: "Statistics and data reading",
          grade: 12,
          subjects: ["Mathematics", "Economics", "Geography"],
          contentTitles: ["2016 EUEE Mathematics Examination"],
        },
        {
          topicId: "topic-3",
          topicName: "Acid-base reactions",
          grade: 12,
          subjects: ["Chemistry", "Biology"],
          contentTitles: ["Chemistry Student Textbook — Grade 12", "Biology Student Guide — Grade 11 (Teacher's Companion)"],
        },
      ],
    },
  },
};
