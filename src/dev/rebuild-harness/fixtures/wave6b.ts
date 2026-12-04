// REBUILD HARNESS — agent fixture fragment (wave 6).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Fixtures for the school DIRECTOR console (Agent 6-b, /school-admin).
// Shapes mirror the real backend exactly (src/convex/schools.ts +
// configKeys.ts + manualPayments.ts) as consumed by the old page
// src/pages/SchoolAdmin.tsx:
//
//   schools.directorGetMySchool        → school + classes + member COUNTS
//                                        (aggregate only — never individual
//                                        student rows at this level)
//   schools.directorListClassMembers   → { totalMembers, optedInCount,
//                                        optedIn[] } — names ONLY for
//                                        students who opted in to progress
//                                        sharing (privacy model preserved)
//   schools.directorListMySubmissions  → seat purchase history (newest first)
//   configKeys.getSchoolSeatPricing    → 4 tier rates (ETB/seat/month)
//   manualPayments.getPaymentConfig    → TeleBirr receiving details
//
// The harness "empty" state resolves every registered path to [] (the
// shared NULL_PATHS list has no director paths), so the console's school
// guard treats a non-object fixture value exactly like `null` → the
// "not a school director" gate renders. "loading" resolves undefined →
// full-page skeleton. No polling anywhere — single subscription per query.

import type { FixtureTable } from "./types";

const NOW = Date.now();
const DAY = 86_400_000;

export const wave6bFixtures: FixtureTable = {
  fixtures: {
    "schools.directorGetMySchool": {
      _id: "school_fix_1",
      name: "Menelik II Secondary School",
      seatsPurchased: 120,
      seatsExpireAt: NOW + 87 * DAY,
      contactEmail: "director@menelik2.edu.et",
      contactPhone: "+251911000000",
      location: "Addis Ababa",
      classes: [
        {
          _id: "class_fix_12a",
          name: "Grade 12 Natural — Section A",
          gradeLevel: 12,
          stream: "natural",
          classCode: "MK7QX2",
          memberCount: 34,
          createdAt: NOW - 120 * DAY,
        },
        {
          _id: "class_fix_12b",
          name: "Grade 12 Social — Section B",
          gradeLevel: 12,
          stream: "social",
          classCode: "TP3BN9",
          memberCount: 28,
          createdAt: NOW - 96 * DAY,
        },
        {
          _id: "class_fix_11a",
          name: "Grade 11 Natural",
          gradeLevel: 11,
          stream: "natural",
          classCode: "RD8WK4",
          memberCount: 19,
          createdAt: NOW - 40 * DAY,
        },
      ],
    },

    "schools.directorListClassMembers": {
      totalMembers: 28,
      optedInCount: 3,
      optedIn: [
        {
          _id: "member_fix_1",
          studentName: "Hanna Girma",
          studentEmail: "hanna.girma@example.et",
          joinedAt: NOW - 90 * DAY,
        },
        {
          _id: "member_fix_2",
          studentName: "Dawit Alemu",
          studentEmail: "dawit.alemu@example.et",
          joinedAt: NOW - 62 * DAY,
        },
        {
          _id: "member_fix_3",
          studentName: "Selam Bekele",
          studentEmail: null,
          joinedAt: NOW - 11 * DAY,
        },
      ],
    },

    "schools.directorListMySubmissions": [
      {
        _id: "submission_fix_pending",
        seatCount: 40,
        durationMonths: 3,
        tierRate: 32,
        totalAmount: 3840,
        tierUsed: 2,
        method: "telebirr_personal",
        transactionRef: "TB-5QP93X",
        status: "pending",
        submittedAt: NOW - 2 * DAY,
        reviewedAt: null,
        rejectionReason: null,
      },
      {
        _id: "submission_fix_approved",
        seatCount: 120,
        durationMonths: 6,
        tierRate: 25,
        totalAmount: 18000,
        tierUsed: 4,
        method: "telebirr_personal",
        transactionRef: "TB-8H2K11",
        status: "approved",
        submittedAt: NOW - 80 * DAY,
        reviewedAt: NOW - 78 * DAY,
        rejectionReason: null,
      },
      {
        _id: "submission_fix_rejected",
        seatCount: 25,
        durationMonths: 1,
        tierRate: 38,
        totalAmount: 950,
        tierUsed: 2,
        method: "telebirr_personal",
        transactionRef: "TB-2LM77C",
        status: "rejected",
        submittedAt: NOW - 45 * DAY,
        reviewedAt: NOW - 44 * DAY,
        rejectionReason:
          "Transaction reference not found in TeleBirr records — please re-check and resubmit.",
      },
    ],

    "configKeys.getSchoolSeatPricing": {
      tier1: 45,
      tier2: 38,
      tier3: 32,
      tier4: 25,
    },

    "manualPayments.getPaymentConfig": {
      priceEtb: 500,
      slaHours: 24,
      goodwillBonusHours: 24,
      telebirrNumber: "0911234567",
      telebirrName: "Learnyx Academy PLC",
    },
  },
};
