// ═══════════════════════════════════════════════════════════════════════
// ExamPrepHub — /exam-prep (Wave 3a rebuild of pages/ExamPrep.tsx)
//
// One consolidated command center for national-exam preparation, rebuilt on
// the MERIDIAN design system (ds primitives, editorial PageHeader, filter
// CHIPS instead of select dropdowns, and explicit sections for the two
// paper families: Official past papers → Exam mode, Practice sets →
// Practice mode).
//
// BACKEND CONTRACT — identical to the old page (no new/renamed Convex fns):
//   examPrep.getExamPrepPapers                  (no args)   → papers
//   examPrep.getMyExamPrepResults               (no args)   → results
//   subjects.getAll                             (no args)   → subjects (shared)
//   journey.getJourney                          (no args)   → recommended-next
//   examPrepDigital.getDigitalPaperStatuses     ({contentIds}) → card chips
//   calendar.listEvents                         ({startAt})  → countdown
//   learning.getTopicMasteryForUser             ({limit:8})  → Exam Twin
//   learning.getMistakeStats                    (no args)    → Exam Twin
//   useAppBootstrap()                           → profile.stream (shared sub)
//
// PRESERVED behaviors:
//   • ?tab= deep links (overview|papers|practice|results) — other surfaces
//     link to /exam-prep?tab=papers etc., so the URL contract stays.
//   • Args-stability fixes: paperIds memo + floored `startAt` captured once
//     per mount (the Convex re-subscription crash the old page documented).
//   • durationMinutes sizing (~N min, default 120), answer-key indicator,
//     premium lock badge, digital conversion chips (Digital · N Qs /
//     Converting…), 60-card cap, no-download policy (share = link only).
//   • Practice tab reuses QuizFlow and routes to the EXISTING practice
//     systems (/mock-exam, /aptitude-hub, /flashcards).
//   • Engine entries: cards launch /exam-prep/digital/:id?mode=practice|exam
//     — the OCR scan runner + digital player live behind that route.
//
// REUSE: this hub launches the digital exam engine for both paper modes.
// It does NOT reimplement any exam, quiz or flashcard logic.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAppBootstrap } from "@/components/AppBootstrap";
import { useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Brain,
  CalendarDays,
  ClipboardCheck,
  Crown,
  FileText,
  GraduationCap,
  ListChecks,
  Loader2,
  Medal,
  ScanFace,
  Search,
  Share2,
  Sparkles,
  Swords,
  Target,
  Timer,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { QuizFlow } from "@/components/QuizFlow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ChipToggle,
  EmptyState,
  PageHeader,
  ProgressBar,
  SectionCard,
  SkeletonBlock,
  SkeletonLine,
  StatCard,
} from "@/components/ds/app";
import { Reveal, StatRing } from "@/components/ds";
import { cn } from "@/lib/utils";

// ─── Types (mirror of the examPrep query returns — unchanged) ───────────

interface PrepPaper {
  _id: string;
  title: string;
  examPrepSubtype: "national_past_paper" | "practice_set" | null;
  examYear: number | null;
  durationMinutes: number | null;
  pageCount: number | null;
  grade: number;
  isPremium: boolean;
  hasAnswerKey: boolean;
  subjectName: string;
  subjectSlug: string;
  subjectStream: string;
}

interface PrepResultRow {
  kind: "paper_exam" | "mock_exam" | "quiz";
  refId: string;
  title: string;
  subjectName: string | null;
  date: number;
  scorePct: number | null;
  timeSeconds: number | null;
  status: "completed" | "expired" | "in_progress" | "self_graded";
}

interface SubjectRow {
  _id: string;
  name: string;
  slug: string;
  stream: string;
}

type HubTab = "overview" | "papers" | "practice" | "results";

/** Digital conversion status for one paper (from getDigitalPaperStatuses). */
interface DigitalStatus {
  status: "processing" | "ready" | "failed";
  questionCount: number;
  reviewStatus: string | null;
}

interface TopicRow {
  topicId: string;
  topicName: string;
  subjectName: string;
  correct: number;
  attempts: number;
  evidenceScore: number;
  confidence: string;
}

// ─── Small helpers ──────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

function fmtDate(epoch: number): string {
  return new Date(epoch).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function fmtDuration(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return "—";
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function scoreTone(pct: number | null): string {
  if (pct === null) return "border-border bg-muted text-muted-foreground";
  if (pct >= 75) return "border-emerald-400/30 bg-emerald-400/10 text-emerald-300";
  if (pct >= 50) return "border-amber-400/30 bg-amber-400/10 text-amber-300";
  return "border-rose-400/30 bg-rose-400/10 text-rose-300";
}

/** Subtle per-subject accent (hue scales are remapped to the MERIDIAN palette). */
function subjectAccent(slug: string): string {
  const map: Record<string, string> = {
    physics: "bg-amber-400/10 text-amber-300",
    chemistry: "bg-emerald-400/10 text-emerald-300",
    biology: "bg-lime-400/10 text-lime-300",
    mathematics: "bg-violet-400/10 text-violet-300",
    english: "bg-rose-400/10 text-rose-300",
    history: "bg-amber-400/10 text-amber-300",
    geography: "bg-teal-400/10 text-teal-300",
    economics: "bg-indigo-400/10 text-indigo-300",
    "scholastic-aptitude-test": "bg-fuchsia-400/10 text-fuchsia-300",
  };
  return map[slug] ?? "bg-amber-400/10 text-amber-300";
}

/** In-app sharing of the resource link only — the hub has NO download
    affordance anywhere (deliberate policy, kept from the old page). */
function sharePaper(paper: PrepPaper, t: (k: string, o?: Record<string, unknown>) => string) {
  const url = `${window.location.origin}/read/${paper._id}`;
  const shareData = {
    title: paper.title,
    text: `${paper.title} — practice it on Learnyx Academy ET`,
    url,
  };
  void (async () => {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(t("examPrep.toastShareCopied", { defaultValue: "Resource link copied — share it with your class." }));
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        toast.error(t("examPrep.toastShareError", { defaultValue: "Couldn't share this paper." }));
      }
    }
  })();
}

function SubtypeBadge({ subtype }: { subtype: PrepPaper["examPrepSubtype"] }) {
  if (subtype === "national_past_paper") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 type-caption font-bold text-amber-300">
        <Medal className="size-3" aria-hidden /> Official paper
      </span>
    );
  }
  if (subtype === "practice_set") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-violet-400/30 bg-violet-400/10 px-1.5 py-0.5 type-caption font-bold text-violet-300">
        <Target className="size-3" aria-hidden /> Practice set
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-1.5 py-0.5 type-caption text-muted-foreground">
      Unclassified
    </span>
  );
}

// ═══ Main page ══════════════════════════════════════════════════════════

export default function ExamPrepHub() {
  const { t } = useTranslation("dashboard");
  const [searchParams, setSearchParams] = useSearchParams();

  // Tab state lives in the URL — same four values as the old page, so
  // deep links (/exam-prep?tab=papers …) keep working everywhere.
  const tabParam = searchParams.get("tab");
  const tab: HubTab =
    tabParam === "papers" || tabParam === "practice" || tabParam === "results"
      ? tabParam
      : "overview";

  const goToTab = (next: HubTab) => {
    const params = new URLSearchParams(searchParams);
    params.set("tab", next);
    setSearchParams(params, { replace: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ── Queries — exact same set as the old page ──
  const papers = useQuery(api.examPrep.getExamPrepPapers);
  const results = useQuery(api.examPrep.getMyExamPrepResults);
  const subjects = useQuery(api.subjects.getAll);
  const journey = useQuery(api.journey.getJourney);
  const twin = useQuery(api.learning.getTopicMasteryForUser, { limit: 8 });
  const mistakeStats = useQuery(api.learning.getMistakeStats);
  const { profile } = useAppBootstrap(); // shared subscription (AppBootstrap)

  // Digital conversion states for the paper cards (Digital · N Qs / Converting…).
  // The id array is memoized so the query args stay value-stable across
  // renders (same hard requirement as the calendar query below).
  const paperIds = useMemo(() => (papers ?? []).map((p) => p._id), [papers]);
  const digitalStatusRows = useQuery(
    api.examPrepDigital.getDigitalPaperStatuses,
    { contentIds: paperIds },
  );
  const digitalStatuses = useMemo(() => {
    const map = new Map<string, DigitalStatus>();
    for (const row of digitalStatusRows ?? []) {
      map.set(row.contentId, {
        status: row.status as DigitalStatus["status"],
        questionCount: row.questionCount,
        reviewStatus: row.reviewStatus ?? null,
      });
    }
    return map;
  }, [digitalStatusRows]);

  // Upcoming calendar events — the next type="exam" event drives the countdown.
  //
  // ⚠️ Args stability is a hard Convex useQuery requirement: the args object
  // must NOT change identity/value on every render, or the query re-subscribes
  // every render → React #185 "Maximum update depth exceeded". FIX kept from
  // the old page: capture the timestamp ONCE per mount, floored to the minute
  // so quick remounts hit the same query cache entry.
  const [upcomingFrom] = useState(() => Math.floor(Date.now() / 60_000) * 60_000);
  const upcomingEvents = useQuery(api.calendar.listEvents, { startAt: upcomingFrom });

  const loading = papers === undefined || results === undefined;

  // ── Real counts (headline + stat tiles) ──
  const counts = useMemo(() => {
    const list = papers ?? [];
    return {
      total: list.length,
      national: list.filter((p) => p.examPrepSubtype === "national_past_paper").length,
      practice: list.filter((p) => p.examPrepSubtype === "practice_set").length,
      years: new Set(list.map((p) => p.examYear).filter((y): y is number => y !== null)).size,
      mocks: (results ?? []).filter((r) => r.kind === "mock_exam" && r.status === "completed").length,
    };
  }, [papers, results]);

  const nextExam = useMemo(() => {
    const examEvents = (upcomingEvents ?? []).filter((e) => e.type === "exam");
    return examEvents.length > 0
      ? { title: examEvents[0]!.title, startAt: examEvents[0]!.startAt }
      : null;
  }, [upcomingEvents]);

  // Readiness signal — average across every scored result (papers, mocks,
  // quizzes combined). Same math as the old page.
  const readiness = useMemo(() => {
    const scored = (results ?? []).filter((r) => r.scorePct !== null);
    return {
      avg: scored.length > 0
        ? Math.round(scored.reduce((sum, r) => sum + (r.scorePct ?? 0), 0) / scored.length)
        : null,
      count: scored.length,
    };
  }, [results]);

  // Recommended next: weakest recent subject by quiz average (from the
  // Journey data the platform already computes), mapped to that subject's
  // most recent official paper. Same logic as the old page.
  const recommended = useMemo(() => {
    const quizTrend = journey?.quizTrend ?? [];
    if (quizTrend.length === 0 || !papers || papers.length === 0) return null;
    const bySubject = new Map<string, { sum: number; count: number }>();
    for (const tr of quizTrend) {
      if (!tr.subjectId) continue;
      const entry = bySubject.get(tr.subjectId) ?? { sum: 0, count: 0 };
      entry.sum += tr.pct;
      entry.count += 1;
      bySubject.set(tr.subjectId, entry);
    }
    let weakest: { subjectId: string; avgPct: number; count: number } | null = null;
    for (const [subjectId, { sum, count }] of bySubject) {
      if (count < 2) continue; // need a trend, not a fluke
      const avgPct = Math.round(sum / count);
      if (!weakest || avgPct < weakest.avgPct) weakest = { subjectId, avgPct, count };
    }
    if (!weakest) return null;
    const forSubject = papers.filter(
      (p) => p.subjectSlug && subjects?.some((s) => s._id === weakest?.subjectId && s.slug === p.subjectSlug),
    );
    if (forSubject.length === 0) return null;
    const paper =
      forSubject.find((p) => p.examPrepSubtype === "national_past_paper") ?? forSubject[0]!;
    return { paper, avgPct: weakest.avgPct, attempts: weakest.count };
  }, [journey, papers, subjects]);

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 sm:gap-7">
        {/* ─── Editorial header with REAL counts ─── */}
        <PageHeader
          eyebrow={t("examPrep.eyebrow", { defaultValue: "Exam prep · Grade 9–12" })}
          eyebrowIcon={GraduationCap}
          title={t("examPrep.title", { defaultValue: "Exam command center" })}
          lede={
            <>
              {t("examPrep.lede", {
                defaultValue:
                  "Every real past paper, the AI mock exam and your whole results story — pointed at exam day.",
              })}{" "}
              {papers !== undefined ? (
                <span className="font-semibold text-foreground/75">
                  {counts.total} {t("examPrep.papersWord", { defaultValue: "papers" })} ·{" "}
                  {counts.national} {t("examPrep.officialWord", { defaultValue: "official" })} ·{" "}
                  {counts.practice} {t("examPrep.practiceWord", { defaultValue: "practice sets" })} ·{" "}
                  {counts.years} {t("examPrep.yearsWord", { defaultValue: "years covered" })}.
                </span>
              ) : null}
            </>
          }
        />

        {/* ─── Countdown + readiness (editorial band) ─── */}
        <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
          <CountdownBand nextExam={nextExam} eventsLoaded={upcomingEvents !== undefined} />
          <ReadinessBand
            avg={readiness.avg}
            scoredCount={readiness.count}
            onSeeResults={() => goToTab("results")}
          />
        </div>

        {/* ─── Tab chips (same four views as the old page) ─── */}
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              { value: "overview", label: t("examPrep.tabOverview", { defaultValue: "Overview" }), icon: Sparkles },
              { value: "papers", label: t("examPrep.tabPapers", { defaultValue: "Papers" }), icon: FileText },
              { value: "practice", label: t("examPrep.tabPractice", { defaultValue: "Practice" }), icon: Swords },
              { value: "results", label: t("examPrep.tabResults", { defaultValue: "My Results" }), icon: ListChecks },
            ] as const
          ).map((tb) => (
            <ChipToggle
              key={tb.value}
              active={tab === tb.value}
              onClick={() => goToTab(tb.value)}
              ariaLabel={tb.label}
            >
              <tb.icon className="size-3.5" aria-hidden />
              {tb.label}
            </ChipToggle>
          ))}
        </div>

        {/* ─── Views ─── */}
        {loading ? (
          <HubSkeleton />
        ) : (
          <>
            {tab === "overview" && (
              <OverviewSection
                papers={papers ?? []}
                results={results ?? []}
                counts={counts}
                readiness={readiness}
                recommended={recommended}
                twin={twin ?? undefined}
                mistakeOpen={mistakeStats?.open ?? null}
                mistakeConfident={mistakeStats?.confidentOpen ?? null}
                onGoToTab={goToTab}
              />
            )}
            {tab === "papers" && (
              <PapersSection papers={papers ?? []} digitalStatuses={digitalStatuses} />
            )}
            {tab === "practice" && (
              <PracticeSection subjects={(subjects ?? []) as SubjectRow[]} subjectsLoaded={subjects !== undefined} profileStream={profile?.stream ?? null} />
            )}
            {tab === "results" && <ResultsSection results={results ?? []} />}
          </>
        )}
      </div>
    </DashboardShell>
  );
}

// ─── Loading skeleton (honest — mirrors the real layout) ────────────────

function HubSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading your exam prep">
      <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
        <SkeletonBlock className="h-40" />
        <SkeletonBlock className="h-40" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonBlock key={i} className="h-28" />
        ))}
      </div>
      <SkeletonLine className="h-10 w-full max-w-md" />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonBlock key={i} className="h-56" />
        ))}
      </div>
    </div>
  );
}

// ─── Countdown band ─────────────────────────────────────────────────────

function CountdownBand({
  nextExam,
  eventsLoaded,
}: {
  nextExam: { title: string; startAt: number } | null;
  eventsLoaded: boolean;
}) {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();
  const daysLeft = nextExam ? Math.max(0, Math.ceil((nextExam.startAt - Date.now()) / DAY_MS)) : null;
  const imminent = daysLeft !== null && daysLeft <= 30;

  return (
    <Reveal
      className={cn(
        "relative overflow-hidden rounded-2xl p-5 glass-panel sm:p-6",
        imminent && "border-amber-400/30 bg-amber-400/[0.06]",
      )}
    >
      <span
        className={cn(
          "inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em]",
          imminent ? "text-amber-300" : "text-teal-300",
        )}
      >
        <CalendarDays className="size-3.5" aria-hidden />
        {t("examPrep.countdownLabel", { defaultValue: "Exam countdown" })}
      </span>

      {!eventsLoaded ? (
        <div className="mt-4 flex flex-col gap-2">
          <SkeletonLine className="h-10 w-44" />
          <SkeletonLine className="h-4 w-64" />
        </div>
      ) : nextExam && daysLeft !== null ? (
        <>
          <p className="hero-display mt-3 text-4xl">
            {daysLeft === 0
              ? t("examPrep.countdownToday", { defaultValue: "Today" })
              : t("examPrep.countdownDays", {
                  defaultValue: "{{days}} day{{plural}}",
                  days: daysLeft,
                  plural: daysLeft === 1 ? "" : "s",
                  interpolation: { escapeValue: false },
                })}
          </p>
          <p className="type-body mt-1 font-semibold">{nextExam.title}</p>
          <p className="type-caption mt-0.5 text-muted-foreground">
            {fmtDate(nextExam.startAt)} · {t("examPrep.countdownSetInCalendar", { defaultValue: "set in your Calendar" })}
          </p>
          {imminent && (
            <ProgressBar
              value={Math.max(4, 100 - (daysLeft / 30) * 100)}
              tone="gold"
              className="mt-4 max-w-xs"
            />
          )}
        </>
      ) : (
        <>
          <p className="type-h3 mt-3">{t("examPrep.noExamDate", { defaultValue: "No exam date set" })}</p>
          <p className="type-body mt-1 max-w-md text-muted-foreground">
            {t("examPrep.noExamDateBody", {
              defaultValue:
                "Add an exam event in your Calendar and your countdown will appear here — the whole hub rallies around that date.",
            })}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/calendar")}
            className="interactive-press mt-4 gap-1.5"
          >
            <CalendarDays className="size-3.5" aria-hidden /> {t("examPrep.setExamDate", { defaultValue: "Set your exam date" })}
          </Button>
        </>
      )}
    </Reveal>
  );
}

// ─── Readiness band ─────────────────────────────────────────────────────

function ReadinessBand({
  avg,
  scoredCount,
  onSeeResults,
}: {
  avg: number | null;
  scoredCount: number;
  onSeeResults: () => void;
}) {
  const { t } = useTranslation("dashboard");

  return (
    <Reveal
      delay={80}
      className="glass-panel relative overflow-hidden rounded-2xl border-primary/20 bg-primary/[0.05] p-5 sm:p-6"
    >
      <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-primary/80">
        <TrendingUp className="size-3.5" aria-hidden />
        {t("examPrep.readinessLabel", { defaultValue: "Readiness signal" })}
      </span>
      {avg !== null ? (
        <div className="mt-4 flex items-center gap-4">
          <StatRing value={avg} size={76} />
          <div className="min-w-0">
            <p className="type-caption text-muted-foreground">
              {t("examPrep.readinessBody", {
                defaultValue:
                  "Average across your last {{count}} scored result{{plural}} — papers, mocks and quizzes combined.",
                count: scoredCount,
                plural: scoredCount === 1 ? "" : "s",
                interpolation: { escapeValue: false },
              })}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={onSeeResults}
              className="interactive-press mt-3 gap-1.5"
            >
              <ListChecks className="size-3.5" aria-hidden /> {t("examPrep.seeAllResults", { defaultValue: "See all results" })}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="type-h3 mt-3">{t("examPrep.noReadiness", { defaultValue: "Nothing scored yet" })}</p>
          <p className="type-body mt-1 text-muted-foreground">
            {t("examPrep.noReadinessBody", {
              defaultValue:
                "Run an Exam Mode session, a mock exam or a quiz — your readiness signal builds itself from real results.",
            })}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={onSeeResults}
            className="interactive-press mt-4 gap-1.5"
          >
            <ListChecks className="size-3.5" aria-hidden /> {t("examPrep.seeAllResults", { defaultValue: "See all results" })}
          </Button>
        </>
      )}
    </Reveal>
  );
}

// ═══ Overview tab ═══════════════════════════════════════════════════════

function OverviewSection({
  papers,
  results,
  counts,
  readiness,
  recommended,
  twin,
  mistakeOpen,
  mistakeConfident,
  onGoToTab,
}: {
  papers: PrepPaper[];
  results: PrepResultRow[];
  counts: { total: number; national: number; practice: number; years: number; mocks: number };
  readiness: { avg: number | null; count: number };
  recommended: { paper: PrepPaper; avgPct: number; attempts: number } | null;
  twin?: { topics: TopicRow[]; assessedCount: number; curriculumTopicCount: number };
  mistakeOpen: number | null;
  mistakeConfident: number | null;
  onGoToTab: (tab: HubTab) => void;
}) {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();

  const stats = [
    {
      label: t("examPrep.statOfficial", { defaultValue: "Official papers" }),
      value: counts.national,
      icon: Medal,
      tone: "gold" as const,
    },
    {
      label: t("examPrep.statPractice", { defaultValue: "Practice sets" }),
      value: counts.practice,
      icon: Target,
      tone: "plum" as const,
    },
    {
      label: t("examPrep.statYears", { defaultValue: "Years covered" }),
      value: counts.years,
      icon: CalendarDays,
      tone: "teal" as const,
    },
    {
      label: t("examPrep.statMocks", { defaultValue: "Mock exams taken" }),
      value: counts.mocks,
      icon: GraduationCap,
      tone: "forest" as const,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Real-count stat tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <StatCard key={s.label} icon={s.icon} label={s.label} value={s.value} tone={s.tone} />
        ))}
      </div>

      {/* Recommended next — weakest recent subject (Journey quiz data) */}
      <Reveal delay={60}>
        <SectionCard
          title={t("examPrep.recommendedLabel", { defaultValue: "Recommended next" })}
          icon={Sparkles}
          actions={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onGoToTab("papers")}
              className="interactive-press gap-1 text-muted-foreground"
            >
              {t("examPrep.allPapers", { defaultValue: "All papers" })} <ArrowRight className="size-3.5" aria-hidden />
            </Button>
          }
        >
          {recommended ? (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <p className="type-h3">
                  {t("examPrep.recommendedFocus", { defaultValue: "Focus on" })}{" "}
                  <span className="text-primary">{recommended.paper.subjectName}</span>
                </p>
                <p className="type-body mt-1 max-w-xl text-muted-foreground">
                  {t("examPrep.recommendedBody", {
                    defaultValue:
                      "Your recent quizzes there average {{avg}}% — the lowest of your exam subjects ({{attempts}} recent attempts). Start with the paper below, in relaxed Practice mode or full Exam conditions.",
                    avg: recommended.avgPct,
                    attempts: recommended.attempts,
                    interpolation: { escapeValue: false },
                  })}
                </p>
                <p className="mt-2 truncate type-caption font-semibold text-foreground/80">
                  <FileText className="mr-1 inline size-3.5 text-violet-300" aria-hidden />
                  {recommended.paper.title}
                  {recommended.paper.examYear ? ` · ${recommended.paper.examYear}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  onClick={() => navigate(`/exam-prep/digital/${recommended.paper._id}?mode=practice`)}
                  className="interactive-press gap-2"
                >
                  <BookOpen className="size-4" aria-hidden /> {t("examPrep.modePractice", { defaultValue: "Practice" })}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate(`/exam-prep/digital/${recommended.paper._id}?mode=exam`)}
                  className="interactive-press gap-2"
                >
                  <Timer className="size-4" aria-hidden /> {t("examPrep.modeExam", { defaultValue: "Exam mode" })}
                </Button>
              </div>
            </div>
          ) : (
            <p className="type-body max-w-xl text-muted-foreground">
              {t("examPrep.recommendedEmpty", {
                defaultValue:
                  "Take a few topic quizzes in the Practice tab and your weakest subject will show up here — with the exact paper to train on.",
              })}
            </p>
          )}
        </SectionCard>
      </Reveal>

      {/* ═══ Exam Twin — evidence-based topic readiness (kept from 2.0) ═══ */}
      <ExamTwinPanel
        twin={twin}
        mistakeOpen={mistakeOpen}
        mistakeConfident={mistakeConfident}
        onGoToTab={onGoToTab}
      />
    </div>
  );
}

// ─── Exam Twin (same evidence rules as the old page, token chrome) ──────

const CONFIDENCE_STYLE: Record<string, string> = {
  low: "border-border bg-muted text-muted-foreground",
  fair: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  solid: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
};

function ExamTwinPanel({
  twin,
  mistakeOpen,
  mistakeConfident,
  onGoToTab,
}: {
  twin?: { topics: TopicRow[]; assessedCount: number; curriculumTopicCount: number };
  mistakeOpen: number | null;
  mistakeConfident: number | null;
  onGoToTab: (tab: HubTab) => void;
}) {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();

  if (twin === undefined) {
    return <SkeletonBlock className="h-44" />;
  }

  // Defensive destructure: a malformed/empty payload must degrade to the
  // honest "waiting for evidence" panel, never crash the hub.
  const topics = Array.isArray(twin.topics) ? twin.topics : [];
  const assessedCount = twin.assessedCount ?? 0;
  const curriculumTopicCount = twin.curriculumTopicCount ?? 0;
  const evidencePoints = topics.reduce((sum, tr) => sum + tr.attempts, 0);

  if (topics.length === 0) {
    return (
      <Reveal delay={120}>
        <SectionCard
          title={t("examPrep.twinLabel", { defaultValue: "Exam Twin" })}
          icon={ScanFace}
        >
          <EmptyState
            icon={ScanFace}
            title={t("examPrep.twinEmptyTitle", { defaultValue: "Your twin is waiting for its first evidence" })}
            body={t("examPrep.twinEmptyBody", {
              defaultValue:
                "Answer questions in Practice or a past paper and your twin starts mapping exactly which topics are solid and which need work — built only from what you actually answered, never guessed.",
            })}
            className="py-6"
          />
        </SectionCard>
      </Reveal>
    );
  }

  return (
    <Reveal delay={120}>
      <SectionCard
        title={t("examPrep.twinLabelFull", { defaultValue: "Exam Twin — topic evidence" })}
        icon={ScanFace}
        actions={
          <span className="type-caption rounded-full border border-border px-3 py-1 text-muted-foreground">
            {t("examPrep.twinCoverage", {
              defaultValue: "assessed {{done}} of {{total}} curriculum topics",
              done: assessedCount,
              total: curriculumTopicCount,
              interpolation: { escapeValue: false },
            })}
          </span>
        }
      >
        <p className="type-body max-w-xl text-muted-foreground">
          {t("examPrep.twinBody", {
            defaultValue: "Weakest topics first, from {{points}} scored question{{plural}}",
            points: evidencePoints,
            plural: evidencePoints === 1 ? "" : "s",
            interpolation: { escapeValue: false },
          })}
          {mistakeOpen !== null && mistakeOpen > 0
            ? t("examPrep.twinMistakes", {
                defaultValue: " · {{count}} mistake{{plural}} waiting for review",
                count: mistakeOpen,
                plural: mistakeOpen === 1 ? "" : "s",
                interpolation: { escapeValue: false },
              })
            : ""}
          {mistakeConfident !== null && mistakeConfident > 0
            ? t("examPrep.twinDangerGaps", {
                defaultValue: " · {{count}} you'd marked \"sure\" (danger gaps)",
                count: mistakeConfident,
                interpolation: { escapeValue: false },
              })
            : ""}
          .
        </p>

        <div className="mt-4 grid gap-2.5 md:grid-cols-2">
          {topics.map((tr) => (
            <div key={tr.topicId} className="rounded-2xl border border-border bg-card/60 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate type-body text-sm font-bold">{tr.topicName}</p>
                  <p className="type-caption mt-0.5 truncate text-muted-foreground">
                    {tr.subjectName} · {tr.correct}/{tr.attempts}{" "}
                    {t("examPrep.twinScoredCorrect", { defaultValue: "scored correct" })}
                  </p>
                </div>
                <span
                  className={cn(
                    "type-caption shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider",
                    CONFIDENCE_STYLE[tr.confidence] ?? CONFIDENCE_STYLE.low,
                  )}
                >
                  {tr.confidence === "low"
                    ? t("examPrep.twinLowEvidence", { defaultValue: "low evidence" })
                    : tr.confidence}
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-2.5">
                <ProgressBar
                  value={Math.max(3, tr.evidenceScore)}
                  tone={tr.evidenceScore >= 70 ? "forest" : tr.evidenceScore >= 45 ? "gold" : "teal"}
                  className="flex-1"
                />
                <span className="type-mono w-9 text-right text-xs font-bold tabular-nums text-foreground/85">
                  {tr.evidenceScore}%
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="interactive-press gap-2"
            onClick={() => navigate("/mistakes")}
          >
            <AlertTriangle className="size-4" aria-hidden /> {t("examPrep.reviewMistakes", { defaultValue: "Review mistakes" })}
          </Button>
          <Button
            variant="ghost"
            className="interactive-press gap-1 text-muted-foreground"
            onClick={() => onGoToTab("practice")}
          >
            {t("examPrep.trainWeakTopics", { defaultValue: "Train weak topics" })}{" "}
            <ArrowRight className="size-3.5" aria-hidden />
          </Button>
          <p className="type-caption ml-auto max-w-[240px] text-right text-muted-foreground/50">
            {t("examPrep.twinDisclaimer", {
              defaultValue: "A signal from your own answers — not a prediction of your exam result.",
            })}
          </p>
        </div>
      </SectionCard>
    </Reveal>
  );
}

// ═══ Papers tab ═════════════════════════════════════════════════════════

type TypeFilter = "all" | "national_past_paper" | "practice_set" | "unclassified";

function PapersSection({
  papers,
  digitalStatuses,
}: {
  papers: PrepPaper[];
  digitalStatuses: Map<string, DigitalStatus>;
}) {
  const { t } = useTranslation("dashboard");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [gradeFilter, setGradeFilter] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [search, setSearch] = useState<string>("");

  // Real facet counts from the actual library rows (same math as the old page).
  const typeCounts = useMemo(
    () => ({
      all: papers.length,
      national_past_paper: papers.filter((p) => p.examPrepSubtype === "national_past_paper").length,
      practice_set: papers.filter((p) => p.examPrepSubtype === "practice_set").length,
      unclassified: papers.filter((p) => p.examPrepSubtype === null).length,
    }),
    [papers],
  );

  const subjectFacets = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>();
    for (const p of papers) {
      const entry = map.get(p.subjectSlug) ?? { name: p.subjectName, count: 0 };
      entry.count += 1;
      map.set(p.subjectSlug, entry);
    }
    return [...map.entries()]
      .map(([slug, v]) => ({ slug, name: v.name, count: v.count }))
      .sort((a, b) => b.count - a.count);
  }, [papers]);

  const gradeFacets = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of papers) {
      map.set(p.grade, (map.get(p.grade) ?? 0) + 1);
    }
    return [...map.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([grade, count]) => ({ grade, count }));
  }, [papers]);

  const yearFacets = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of papers) {
      if (p.examYear === null) continue;
      map.set(p.examYear, (map.get(p.examYear) ?? 0) + 1);
    }
    return [...map.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([year, count]) => ({ year, count }));
  }, [papers]);

  const filtered = useMemo(() => {
    return papers.filter((p) => {
      if (typeFilter === "national_past_paper" && p.examPrepSubtype !== "national_past_paper") return false;
      if (typeFilter === "practice_set" && p.examPrepSubtype !== "practice_set") return false;
      if (typeFilter === "unclassified" && p.examPrepSubtype !== null) return false;
      if (subjectFilter !== "all" && p.subjectSlug !== subjectFilter) return false;
      if (gradeFilter !== "all" && String(p.grade) !== gradeFilter) return false;
      if (yearFilter !== "all" && String(p.examYear ?? "") !== yearFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!p.title.toLowerCase().includes(q) && !p.subjectName.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [papers, typeFilter, subjectFilter, gradeFilter, yearFilter, search]);

  // 60-card cap — same as the old page.
  const capped = filtered.slice(0, 60);

  // Sections for the two paper families — Official papers lean Exam mode,
  // Practice sets lean Practice mode. Every card still launches BOTH modes.
  const officialRows = capped.filter((p) => p.examPrepSubtype === "national_past_paper");
  const practiceRows = capped.filter((p) => p.examPrepSubtype === "practice_set");
  const unclassifiedRows = capped.filter((p) => p.examPrepSubtype === null);

  const hasFilters =
    typeFilter !== "all" ||
    subjectFilter !== "all" ||
    gradeFilter !== "all" ||
    yearFilter !== "all" ||
    search.trim() !== "";

  const resetFilters = () => {
    setTypeFilter("all");
    setSubjectFilter("all");
    setGradeFilter("all");
    setYearFilter("all");
    setSearch("");
  };

  const showOfficial = typeFilter === "all" || typeFilter === "national_past_paper";
  const showPractice = typeFilter === "all" || typeFilter === "practice_set";
  const showUnclassified = typeFilter === "all" || typeFilter === "unclassified";

  return (
    <div className="flex flex-col gap-4">
      {/* ── Filter chips — type / subject / grade / year + search ── */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4">
        <FilterChipRow label={t("examPrep.filterType", { defaultValue: "Type" })}>
          <ChipToggle active={typeFilter === "all"} count={typeCounts.all} onClick={() => setTypeFilter("all")}>
            {t("examPrep.filterTypeAll", { defaultValue: "All papers" })}
          </ChipToggle>
          <ChipToggle
            active={typeFilter === "national_past_paper"}
            count={typeCounts.national_past_paper}
            onClick={() => setTypeFilter("national_past_paper")}
          >
            <Medal className="size-3.5" aria-hidden /> {t("examPrep.filterTypeOfficial", { defaultValue: "Official papers" })}
          </ChipToggle>
          <ChipToggle
            active={typeFilter === "practice_set"}
            count={typeCounts.practice_set}
            onClick={() => setTypeFilter("practice_set")}
          >
            <Target className="size-3.5" aria-hidden /> {t("examPrep.filterTypePractice", { defaultValue: "Practice sets" })}
          </ChipToggle>
          <ChipToggle
            active={typeFilter === "unclassified"}
            count={typeCounts.unclassified}
            onClick={() => setTypeFilter("unclassified")}
          >
            {t("examPrep.filterTypeUnclassified", { defaultValue: "Unclassified" })}
          </ChipToggle>
        </FilterChipRow>

        <FilterChipRow label={t("examPrep.filterSubject", { defaultValue: "Subject" })}>
          <ChipToggle active={subjectFilter === "all"} onClick={() => setSubjectFilter("all")}>
            {t("examPrep.filterSubjectAll", { defaultValue: "All subjects" })}
          </ChipToggle>
          {subjectFacets.map((s) => (
            <ChipToggle
              key={s.slug}
              active={subjectFilter === s.slug}
              count={s.count}
              onClick={() => setSubjectFilter(subjectFilter === s.slug ? "all" : s.slug)}
            >
              {s.name}
            </ChipToggle>
          ))}
        </FilterChipRow>

        <FilterChipRow label={t("examPrep.filterGrade", { defaultValue: "Grade" })}>
          <ChipToggle active={gradeFilter === "all"} onClick={() => setGradeFilter("all")}>
            {t("examPrep.filterGradeAll", { defaultValue: "All grades" })}
          </ChipToggle>
          {gradeFacets.map((g) => (
            <ChipToggle
              key={g.grade}
              active={gradeFilter === String(g.grade)}
              count={g.count}
              onClick={() => setGradeFilter(gradeFilter === String(g.grade) ? "all" : String(g.grade))}
            >
              {t("examPrep.gradeN", { defaultValue: "Grade {{n}}", n: g.grade, interpolation: { escapeValue: false } })}
            </ChipToggle>
          ))}
        </FilterChipRow>

        <FilterChipRow label={t("examPrep.filterYear", { defaultValue: "Year" })}>
          <ChipToggle active={yearFilter === "all"} onClick={() => setYearFilter("all")}>
            {t("examPrep.filterYearAll", { defaultValue: "All years" })}
          </ChipToggle>
          {yearFacets.map((y) => (
            <ChipToggle
              key={y.year}
              active={yearFilter === String(y.year)}
              count={y.count}
              onClick={() => setYearFilter(yearFilter === String(y.year) ? "all" : String(y.year))}
            >
              {y.year}
            </ChipToggle>
          ))}
        </FilterChipRow>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("examPrep.searchPlaceholder", { defaultValue: "Title or subject…" })}
              aria-label={t("examPrep.searchPlaceholder", { defaultValue: "Title or subject…" })}
              className="h-9 rounded-xl bg-card pl-9"
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="interactive-press inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-400/10 px-3.5 py-1.5 text-xs font-semibold text-rose-300"
            >
              <XCircle className="size-3.5" aria-hidden />
              {t("examPrep.clearFilters", { defaultValue: "Clear filters" })}
            </button>
          )}
          <span className="type-caption ml-auto text-muted-foreground">
            {t("examPrep.showingCount", {
              defaultValue: "Showing {{shown}} of {{total}} papers — counts update from the live library.",
              shown: filtered.length,
              total: papers.length,
              interpolation: { escapeValue: false },
            })}
          </span>
        </div>
      </div>

      {/* ── Paper sections ── */}
      {capped.length === 0 ? (
        <div className="glass-panel rounded-2xl">
          <EmptyState
            icon={hasFilters ? Search : BookOpen}
            title={
              hasFilters
                ? t("examPrep.emptyFilteredTitle", { defaultValue: "No papers match these filters" })
                : t("examPrep.emptyTitle", { defaultValue: "The paper archive is being stocked" })
            }
            body={
              hasFilters
                ? t("examPrep.emptyFilteredBody", {
                    defaultValue: "Try widening the type, grade, subject or year filter.",
                  })
                : t("examPrep.emptyBody", {
                    defaultValue:
                      "Official past papers and curated practice sets appear here the moment they're uploaded. Check back soon.",
                  })
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={resetFilters} className="interactive-press gap-2">
                  <XCircle className="size-4" aria-hidden /> {t("examPrep.clearFilters", { defaultValue: "Clear filters" })}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          {showOfficial && officialRows.length > 0 && (
            <PaperSection
              label={t("examPrep.sectionOfficial", { defaultValue: "Official past papers" })}
              icon={Medal}
              hint={t("examPrep.sectionOfficialHint", {
                defaultValue: "Real national sittings — run them in Exam mode for honest timing.",
              })}
              tone="text-amber-300"
              rows={officialRows}
              digitalStatuses={digitalStatuses}
            />
          )}
          {showPractice && practiceRows.length > 0 && (
            <PaperSection
              label={t("examPrep.sectionPractice", { defaultValue: "Practice sets" })}
              icon={Target}
              hint={t("examPrep.sectionPracticeHint", {
                defaultValue: "Curated drills — relaxed Practice mode with instant check-answer feedback.",
              })}
              tone="text-violet-300"
              rows={practiceRows}
              digitalStatuses={digitalStatuses}
            />
          )}
          {showUnclassified && unclassifiedRows.length > 0 && (
            <PaperSection
              label={t("examPrep.sectionUnclassified", { defaultValue: "Unclassified" })}
              icon={FileText}
              hint={t("examPrep.sectionUnclassifiedHint", {
                defaultValue: "Papers still being sorted — both modes work.",
              })}
              tone="text-muted-foreground"
              rows={unclassifiedRows}
              digitalStatuses={digitalStatuses}
            />
          )}
        </>
      )}
      {filtered.length > 60 && (
        <p className="type-caption text-muted-foreground/60">
          {t("examPrep.capNote", {
            defaultValue: "Showing the first 60 — refine your filters to see more.",
          })}
        </p>
      )}
    </div>
  );
}

function FilterChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="type-caption font-semibold text-muted-foreground">{label}</label>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
    </div>
  );
}

function PaperSection({
  label,
  icon: Icon,
  hint,
  tone,
  rows,
  digitalStatuses,
}: {
  label: string;
  icon: typeof Medal;
  hint: string;
  tone: string;
  rows: PrepPaper[];
  digitalStatuses: Map<string, DigitalStatus>;
}) {
  return (
    <section aria-label={label}>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className={cn("type-h3 flex items-center gap-2", tone)}>
          <Icon className="size-4" aria-hidden /> {label}
          <span className="type-mono text-xs font-bold text-muted-foreground">{rows.length}</span>
        </h2>
        <p className="type-caption text-muted-foreground">{hint}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((paper, i) => (
          <PaperCard key={paper._id} paper={paper} index={i} digital={digitalStatuses.get(paper._id)} />
        ))}
      </div>
    </section>
  );
}

function PaperCard({
  paper,
  index,
  digital,
}: {
  paper: PrepPaper;
  index: number;
  digital?: DigitalStatus;
}) {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(0.3, index * 0.04) }}
      className="glass-panel group flex flex-col rounded-2xl p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <SubtypeBadge subtype={paper.examPrepSubtype} />
        {paper.isPremium && (
          <span className="inline-flex items-center gap-1 rounded-md border border-premium/30 bg-premium/10 px-1.5 py-0.5 type-caption font-bold text-premium">
            <Crown className="size-3" aria-hidden /> {t("examPrep.premiumBadge", { defaultValue: "Premium" })}
          </span>
        )}
      </div>

      <p className="mt-2.5 line-clamp-2 type-body font-bold leading-snug">{paper.title}</p>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className={cn("rounded-md px-2 py-0.5 type-caption font-semibold", subjectAccent(paper.subjectSlug))}>
          {paper.subjectName}
        </span>
        <span className="rounded-md bg-muted px-2 py-0.5 type-caption text-muted-foreground">
          {t("examPrep.gradeN", { defaultValue: "Grade {{n}}", n: paper.grade, interpolation: { escapeValue: false } })}
        </span>
        {paper.examYear !== null && (
          <span className="rounded-md bg-muted px-2 py-0.5 type-caption text-muted-foreground">
            {paper.examYear}
          </span>
        )}
      </div>

      {/* Digital availability chip — real state from the engine. Deliberately
          NO trust/AI badges here: students see a clean card, and QC happens
          silently in the background (admin review + in-player reports). */}
      {digital?.status === "ready" &&
      digital.reviewStatus !== "needs_review" &&
      digital.reviewStatus !== "pdf_only" ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 type-caption font-bold text-amber-300">
            <Sparkles className="size-3" aria-hidden />{" "}
            {t("examPrep.digitalReady", {
              defaultValue: "Digital · {{count}} Qs",
              count: digital.questionCount,
              interpolation: { escapeValue: false },
            })}
          </span>
        </div>
      ) : digital?.status === "processing" ? (
        <div className="mt-2">
          <span className="inline-flex items-center gap-1 rounded-md border border-teal-400/30 bg-teal-400/10 px-1.5 py-0.5 type-caption font-bold text-teal-300">
            <Loader2 className="size-3 animate-spin" aria-hidden />{" "}
            {t("examPrep.digitalConverting", { defaultValue: "Converting…" })}
          </span>
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 type-caption text-muted-foreground/70">
        <span className="inline-flex items-center gap-1">
          <FileText className="size-3" aria-hidden />
          {paper.pageCount !== null
            ? t("examPrep.pages", { defaultValue: "{{count}} pages", count: paper.pageCount, interpolation: { escapeValue: false } })
            : "PDF"}
        </span>
        <span className="inline-flex items-center gap-1">
          <Timer className="size-3" aria-hidden />
          {t("examPrep.duration", {
            defaultValue: "~{{minutes}} min",
            minutes: paper.durationMinutes ?? 120,
            interpolation: { escapeValue: false },
          })}
        </span>
        {paper.hasAnswerKey && (
          <span className="inline-flex items-center gap-1 text-emerald-300/80">
            <ClipboardCheck className="size-3" aria-hidden /> {t("examPrep.answerKey", { defaultValue: "Answer key" })}
          </span>
        )}
      </div>

      {/* Practice / Exam mode / Share — both launch the fully digital
          engine; NO download affordance by design: the no-download policy
          applies everywhere in this hub. */}
      <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3">
        <Button
          size="sm"
          onClick={() => navigate(`/exam-prep/digital/${paper._id}?mode=practice`)}
          className="interactive-press flex-1 gap-1.5"
          title={t("examPrep.practiceTooltip", {
            defaultValue: "Fully digital Practice — untimed, with instant check-answer feedback",
          })}
        >
          <BookOpen className="size-3.5" aria-hidden /> {t("examPrep.modePractice", { defaultValue: "Practice" })}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => navigate(`/exam-prep/digital/${paper._id}?mode=exam`)}
          className="interactive-press flex-1 gap-1.5 border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-200 hover:bg-emerald-400/20 hover:text-emerald-100"
          title={t("examPrep.examTooltip", {
            defaultValue: "Fully digital Exam — real countdown, no pausing, auto-submit",
          })}
        >
          <Timer className="size-3.5" aria-hidden /> {t("examPrep.modeExam", { defaultValue: "Exam mode" })}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => sharePaper(paper, t)}
          aria-label={t("examPrep.shareAria", { defaultValue: "Share {{title}}", title: paper.title, interpolation: { escapeValue: false } })}
          className="size-8 shrink-0 rounded-xl p-0 text-muted-foreground hover:text-foreground"
        >
          <Share2 className="size-4" aria-hidden />
        </Button>
      </div>
    </motion.article>
  );
}

// ═══ Practice tab — front door into the EXISTING practice systems ═══════

function PracticeSection({
  subjects,
  subjectsLoaded,
  profileStream,
}: {
  subjects: SubjectRow[];
  subjectsLoaded: boolean;
  profileStream: string | null;
}) {
  const { t } = useTranslation("dashboard");
  const [quizSubjectId, setQuizSubjectId] = useState<string | null>(null);
  const [quizOpen, setQuizOpen] = useState(false);

  // Exam-relevant subjects: common (every student) + the student's own
  // stream. Grade 12 is who this tab serves first — copy reflects that.
  const common = subjects.filter((s) => s.stream === "common");
  const streamKey = profileStream === "social" ? "social" : "natural";
  const streamSpecific = subjects.filter((s) => s.stream === streamKey);

  const startQuiz = (subjectId: string) => {
    setQuizSubjectId(subjectId);
    setQuizOpen(true);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Big three launchers — existing systems, one tap away */}
      <div className="grid gap-3 md:grid-cols-3">
        <LauncherCard
          to="/mock-exam"
          icon={GraduationCap}
          kicker={t("examPrep.launcherMockKicker", { defaultValue: "AI Mock Exam" })}
          title={t("examPrep.launcherMockTitle", { defaultValue: "Full exam simulation" })}
          detail={t("examPrep.launcherMockDetail", {
            defaultValue: "~340 original questions across 6 sections, timed like the real sitting.",
          })}
          tone="border-emerald-400/25 bg-emerald-400/[0.05]"
          accent="bg-emerald-400/10 text-emerald-300"
        />
        <LauncherCard
          to="/aptitude-hub"
          icon={Brain}
          kicker={t("examPrep.launcherAptitudeKicker", { defaultValue: "Aptitude Hub" })}
          title={t("examPrep.launcherAptitudeTitle", { defaultValue: "Sharpen the SAT section" })}
          detail={t("examPrep.launcherAptitudeDetail", {
            defaultValue: "Targeted aptitude drills — the section most students leave to chance.",
          })}
          tone="border-violet-400/25 bg-violet-400/[0.05]"
          accent="bg-violet-400/10 text-violet-300"
        />
        <LauncherCard
          to="/flashcards"
          icon={Swords}
          kicker={t("examPrep.launcherFlashcardsKicker", { defaultValue: "Flashcards" })}
          title={t("examPrep.launcherFlashcardsTitle", { defaultValue: "Exam Attack mode" })}
          detail={t("examPrep.launcherFlashcardsDetail", {
            defaultValue: "Open the Exam Attack tab — timed, no hints, your hardest cards only.",
          })}
          tone="border-amber-400/25 bg-amber-400/[0.05]"
          accent="bg-amber-400/10 text-amber-300"
        />
      </div>

      {/* Quiz launchers per exam subject */}
      <Reveal delay={60}>
        <SectionCard
          title={t("examPrep.quickQuizLabel", { defaultValue: "Quick quiz by subject" })}
          icon={Target}
        >
          <p className="type-caption text-muted-foreground">
            {t("examPrep.quickQuizBody", {
              defaultValue:
                "Generates a fresh quiz from the curriculum for that subject — the fastest way to surface weak topics before you hit the papers.",
            })}
          </p>

          {!subjectsLoaded ? (
            <div className="mt-4 flex flex-col gap-2">
              <SkeletonLine className="h-4 w-40" />
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <SkeletonLine key={i} className="h-11" />
                ))}
              </div>
            </div>
          ) : (
            <>
              <p className="mt-4 type-caption font-bold uppercase tracking-wider text-muted-foreground/70">
                {t("examPrep.coreSubjects", { defaultValue: "Core subjects · every stream" })}
              </p>
              {common.length > 0 ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {common.map((s) => (
                    <SubjectQuizButton key={s._id} subject={s} onClick={() => startQuiz(s._id)} />
                  ))}
                </div>
              ) : (
                <p className="mt-2 type-caption text-muted-foreground">
                  {t("examPrep.subjectsEmpty", {
                    defaultValue: "Subjects appear here as soon as the library is ready.",
                  })}
                </p>
              )}

              <p className="mt-4 type-caption font-bold uppercase tracking-wider text-muted-foreground/70">
                {streamKey === "social"
                  ? t("examPrep.socialStream", { defaultValue: "Social stream · your stream" })
                  : t("examPrep.naturalStream", { defaultValue: "Natural stream · your stream" })}
              </p>
              {streamSpecific.length > 0 ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {streamSpecific.map((s) => (
                    <SubjectQuizButton key={s._id} subject={s} onClick={() => startQuiz(s._id)} />
                  ))}
                </div>
              ) : (
                <p className="mt-2 type-caption text-muted-foreground">
                  {t("examPrep.subjectsEmpty", {
                    defaultValue: "Subjects appear here as soon as the library is ready.",
                  })}
                </p>
              )}
            </>
          )}
        </SectionCard>
      </Reveal>

      {/* Reuses the platform's QuizFlow exactly — no new generation logic */}
      <QuizFlow
        open={quizOpen}
        onOpenChange={setQuizOpen}
        initialSubjectId={quizSubjectId ?? undefined}
        title={t("examPrep.quizFlowTitle", { defaultValue: "Exam practice quiz" })}
      />
    </div>
  );
}

function SubjectQuizButton({ subject, onClick }: { subject: SubjectRow; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-card/60 px-3 py-2.5 text-left transition hover:border-amber-400/40"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", subjectAccent(subject.slug))}>
          <BookOpen className="size-3.5" aria-hidden />
        </span>
        <span className="truncate text-sm font-semibold">{subject.name}</span>
      </span>
      <span className="type-caption font-bold text-amber-300/70 transition group-hover:text-amber-300">
        Quiz →
      </span>
    </button>
  );
}

function LauncherCard({
  to,
  icon: Icon,
  kicker,
  title,
  detail,
  tone,
  accent,
}: {
  to: string;
  icon: typeof Brain;
  kicker: string;
  title: string;
  detail: string;
  tone: string;
  accent: string;
}) {
  const navigate = useNavigate();
  return (
    <motion.button
      type="button"
      onClick={() => navigate(to)}
      whileHover={{ y: -3 }}
      className={cn("glass-panel interactive-press rounded-2xl border p-5 text-left", tone)}
    >
      <span className={cn("flex size-10 items-center justify-center rounded-xl", accent)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="mt-3 type-caption font-bold uppercase tracking-wider text-muted-foreground/70">{kicker}</p>
      <p className="mt-0.5 type-h3">{title}</p>
      <p className="mt-1 type-caption text-muted-foreground">{detail}</p>
      <span className="mt-3 inline-flex items-center gap-1 type-caption font-bold text-amber-300/80">
        Open <ArrowRight className="size-3" aria-hidden />
      </span>
    </motion.button>
  );
}

// ═══ My Results tab — one readiness picture, three real sources ═════════

function ResultsSection({ results }: { results: PrepResultRow[] }) {
  const { t } = useTranslation("dashboard");
  const paperRows = results.filter((r) => r.kind === "paper_exam");
  const mockRows = results.filter((r) => r.kind === "mock_exam");
  const quizRows = results.filter((r) => r.kind === "quiz");

  const gradedPapers = paperRows.filter((r) => r.scorePct !== null);
  const completedMocks = mockRows.filter((r) => r.status === "completed" && r.scorePct !== null);
  const quizAvg =
    quizRows.length > 0
      ? Math.round(
          quizRows.reduce((sum, r) => sum + (r.scorePct ?? 0), 0) /
            Math.max(1, quizRows.filter((r) => r.scorePct !== null).length),
        )
      : null;

  const summary = [
    {
      label: t("examPrep.resultPapers", { defaultValue: "Paper exams" }),
      headline:
        gradedPapers.length > 0
          ? `${Math.round(gradedPapers.reduce((s, r) => s + (r.scorePct ?? 0), 0) / gradedPapers.length)}%`
          : "—",
      detail: t("examPrep.resultPapersDetail", {
        defaultValue: "{{attempts}} attempt{{plural}} · {{graded}} self-graded",
        attempts: paperRows.length,
        plural: paperRows.length === 1 ? "" : "s",
        graded: gradedPapers.length,
        interpolation: { escapeValue: false },
      }),
      icon: FileText,
      tone: "gold" as const,
    },
    {
      label: t("examPrep.resultMocks", { defaultValue: "AI mock exams" }),
      headline:
        completedMocks.length > 0
          ? `${Math.round(completedMocks.reduce((s, r) => s + (r.scorePct ?? 0), 0) / completedMocks.length)}%`
          : "—",
      detail: t("examPrep.resultMocksDetail", {
        defaultValue: "{{done}} completed · {{progress}} in progress",
        done: completedMocks.length,
        progress: mockRows.filter((r) => r.status === "in_progress").length,
        interpolation: { escapeValue: false },
      }),
      icon: GraduationCap,
      tone: "forest" as const,
    },
    {
      label: t("examPrep.resultQuizzes", { defaultValue: "Recent quizzes" }),
      headline: quizAvg !== null ? `${quizAvg}%` : "—",
      detail: t("examPrep.resultQuizzesDetail", {
        defaultValue: "{{count}} attempt{{plural}} in exam subjects",
        count: quizRows.length,
        plural: quizRows.length === 1 ? "" : "s",
        interpolation: { escapeValue: false },
      }),
      icon: ListChecks,
      tone: "teal" as const,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Summary strip — shared visual language across all three sources */}
      <div className="grid gap-3 md:grid-cols-3">
        {summary.map((s) => (
          <StatCard key={s.label} icon={s.icon} label={s.label} value={s.headline} sub={s.detail} tone={s.tone} />
        ))}
      </div>

      {/* Unified timeline — one list, kind icons, tone-coded scores */}
      <Reveal delay={60}>
        <SectionCard
          title={t("examPrep.timelineLabel", { defaultValue: "Activity timeline" })}
          icon={ListChecks}
        >
          <p className="type-caption text-muted-foreground">
            {t("examPrep.timelineBody", {
              defaultValue: "Papers, mocks and quizzes in one sequence — most recent first.",
            })}
          </p>

          {results.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title={t("examPrep.resultsEmptyTitle", { defaultValue: "No results yet" })}
              body={t("examPrep.resultsEmptyBody", {
                defaultValue:
                  "Your Exam Mode sessions, mock exams and quizzes will appear here as one readiness story.",
              })}
              className="py-6"
            />
          ) : (
            <div className="mt-4 flex flex-col gap-1.5">
              {results.slice(0, 40).map((row) => (
                <div
                  key={`${row.kind}-${row.refId}`}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card/50 px-3 py-2.5"
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg",
                      row.kind === "paper_exam"
                        ? "bg-amber-400/10 text-amber-300"
                        : row.kind === "mock_exam"
                          ? "bg-emerald-400/10 text-emerald-300"
                          : "bg-teal-400/10 text-teal-300",
                    )}
                    title={
                      row.kind === "paper_exam"
                        ? t("examPrep.kindPaper", { defaultValue: "Paper exam" })
                        : row.kind === "mock_exam"
                          ? t("examPrep.kindMock", { defaultValue: "AI mock exam" })
                          : t("examPrep.kindQuiz", { defaultValue: "Quiz" })
                    }
                  >
                    {row.kind === "paper_exam" ? (
                      <FileText className="size-4" aria-hidden />
                    ) : row.kind === "mock_exam" ? (
                      <GraduationCap className="size-4" aria-hidden />
                    ) : (
                      <ListChecks className="size-4" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{row.title}</p>
                    <p className="truncate type-caption text-muted-foreground">
                      {[row.subjectName, fmtDate(row.date), fmtDuration(row.timeSeconds), statusLabel(row, t)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {row.status === "in_progress" ? (
                    <span className="shrink-0 rounded-md border border-teal-400/30 bg-teal-400/10 px-2 py-0.5 type-caption font-bold text-teal-300">
                      {t("examPrep.statusInProgress", { defaultValue: "In progress" })}
                    </span>
                  ) : row.scorePct !== null ? (
                    <span
                      className={cn(
                        "shrink-0 rounded-md border px-2 py-0.5 type-caption font-bold tabular-nums",
                        scoreTone(row.scorePct),
                      )}
                    >
                      {row.scorePct}%
                    </span>
                  ) : row.kind === "paper_exam" ? (
                    <span className="shrink-0 rounded-md border border-border bg-muted px-2 py-0.5 type-caption text-muted-foreground">
                      {t("examPrep.statusNotGraded", { defaultValue: "Not graded" })}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </Reveal>
    </div>
  );
}

function statusLabel(
  row: PrepResultRow,
  t: (k: string, o?: Record<string, unknown>) => string,
): string | null {
  if (row.kind === "paper_exam") {
    if (row.status === "expired") return t("examPrep.statusTimeExpired", { defaultValue: "time expired" });
    return null;
  }
  if (row.kind === "quiz") return t("examPrep.statusQuiz", { defaultValue: "quiz" });
  return null;
}
