// REBUILD HARNESS — fixture aggregator.
// One fragment per rebuild agent; fragments never share files.
// getFixture() consults window.__REBUILD_STATE__ so the same page renders
// default / empty / loading states from the harness URL (?state=...).
// DEV-ONLY — never enters the production bundle.

import { dashboardFixtures } from "./dashboard";
import { wave1bFixtures } from "./wave1b";
import { wave2Fixtures } from "./wave2";
import { wave2bFixtures } from "./wave2b";
import { wave3aFixtures } from "./wave3a";
import { wave3bFixtures } from "./wave3b";
import { wave3cFixtures } from "./wave3c";
import { wave4aFixtures } from "./wave4a";
import { wave4bFixtures } from "./wave4b";
import { wave4cFixtures } from "./wave4c";
import { wave5Fixtures } from "./wave5";
import { wave6aFixtures } from "./wave6a";
import { wave6bFixtures } from "./wave6b";

import type { FixtureTable } from "./types";

const FIXTURE_MODULES: FixtureTable[] = [
  dashboardFixtures,
  wave1bFixtures,
  wave2Fixtures,
  wave2bFixtures,
  wave3aFixtures,
  wave3bFixtures,
  wave3cFixtures,
  wave4aFixtures,
  wave4bFixtures,
  wave4cFixtures,
  wave5Fixtures,
  wave6aFixtures,
  wave6bFixtures,
];

const MERGED: Record<string, unknown> = Object.assign(
  {},
  ...FIXTURE_MODULES.map((m) => ({ ...m.fixtures })),
);

export type HarnessState = "default" | "empty" | "loading";

function currentState(): HarnessState {
  if (typeof window === "undefined") return "default";
  const s = window.__REBUILD_STATE__;
  return s === "empty" || s === "loading" ? s : "default";
}

/** Null-ish value for the "empty" state, matched per query path. */
function emptyValueFor(path: string): unknown {
  const NULL_PATHS = new Set([
    "profile.getProfile",
    "learning.getNextAction",
    "flashcards.getMemoryStats",
    "quotes.getTodaysQuote",
    "subscriptions.getSubscriptionStatus",
    "subscriptions.getEntitlements",
    "reminders.getReminderBanner",
    "studySessions.getStreak",
    "admin.isCurrentUserAdmin",
    "tour.getTourStatus",
    "users.currentUser",
    "schools.studentGetMyClasses",
    "schools.studentGetSchoolSeatStatus",
    "content.getReaderContent",
    "scratchpads.getScratchpad",
  ]);
  return NULL_PATHS.has(path) ? null : [];
}

export function getFixture(path: string, _args?: unknown): unknown {
  const state = currentState();
  if (state === "loading") return undefined;
  if (state === "empty") {
    return path in MERGED ? emptyValueFor(path) : undefined;
  }
  return path in MERGED ? MERGED[path] : undefined;
}
