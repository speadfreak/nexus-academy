// ═══════════════════════════════════════════════════════════════════════
// StudyPlansDesk — /plans (Wave 3 rebuild)
//
// The AI Study Commander, rebuilt in the MERIDIAN identity. Same backend
// contract as the old Plans page — nothing renamed, no new queries:
//
//   subjects.getAll                    (taxonomy — one subscription)
//   subscriptions.getEntitlements      (premium gating state)
//   studyPlans.getActivePlan           "skip"-gated on subjectId
//   studyPlans.generatePlan            action { subjectId, targetExamDate? }
//                                      → premium_plans ConvexError opens
//                                      the premium prompt (preserved)
//   studyPlans.markWeekComplete        mutation { planId, week }
//
// Preserved behaviors:
//   • 1s local countdown tick (client-side timer, NOT backend polling).
//   • "Am I On Track?" score: weekProgress / timeProgress, capped at 100.
//   • Rescue Mode banner when the score drops under 60%.
//   • Weekly roadmap with Foundations / Core / Exam-critical priority
//     (the old 🟢🟡🔴 indicators, restyled as MERIDIAN tone dots).
//   • Cross-platform "View on Calendar" links.
//   • Regenerate resets completed weeks (note kept verbatim).
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAction, useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Crown,
  Lock,
  Map,
  RotateCcw,
  Rocket,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFriendlyError, errorCode } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { EmptyState, PageHeader, ProgressBar, SectionCard, SkeletonLine } from "@/components/ds/app";
import { StatRing } from "@/components/ds";

// ── Plan shape (mirrors studyPlans.getActivePlan's return) ──────────────

interface PlanTopic {
  id: string;
  name: string;
}

interface ActivePlan {
  _id: string;
  subjectId: string;
  subjectName: string;
  generatedAt: number;
  targetExamDate: number | null;
  isActive: boolean;
  completedWeeks: number[];
  totalWeeks: number;
  weeks: Array<{ week: number; topics: PlanTopic[]; focusHours: number }>;
}

// ── Priority tiers for the roadmap ──────────────────────────────────────
// Same 3-band split as the original: first third Foundations (forest),
// middle third Core (gold), last third Exam-critical (terracotta).

function priorityFor(index: number, total: number): "forest" | "gold" | "terracotta" {
  return index < total / 3 ? "forest" : index < (total * 2) / 3 ? "gold" : "terracotta";
}

const PRIORITY_STYLES = {
  forest: { dot: "bg-emerald-400", label: "text-emerald-600 dark:text-emerald-300" },
  gold: { dot: "bg-amber-400", label: "text-amber-700 dark:text-amber-300" },
  terracotta: { dot: "bg-rose-400", label: "text-rose-600 dark:text-rose-300" },
} as const;

// ── Helper: relative time ───────────────────────────────────────────────

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// ═══════════════════════════════════════════════════════════════════════
// StudyPlansDesk
// ═══════════════════════════════════════════════════════════════════════

export default function StudyPlansDesk() {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["plans", "common"]);
  const rawSubjects = useQuery(api.subjects.getAll);
  const subjects = Array.isArray(rawSubjects) ? rawSubjects : [];
  const rawEntitlements = useQuery(api.subscriptions.getEntitlements);
  const entitlements = Array.isArray(rawEntitlements) ? null : rawEntitlements;
  const [subjectId, setSubjectId] = useState("");
  const [targetExamDate, setTargetExamDate] = useState("");
  const [generating, setGenerating] = useState(false);
  const [planPromptOpen, setPlanPromptOpen] = useState(false);

  const generatePlan = useAction(api.studyPlans.generatePlan);
  const markWeekComplete = useMutation(api.studyPlans.markWeekComplete);

  const rawPlan = useQuery(
    api.studyPlans.getActivePlan,
    subjectId ? { subjectId: subjectId as never } : "skip",
  );
  // Defensive harness shape: single-object queries resolve to [] in the
  // harness "empty" state — the backend only ever returns a plan or null.
  const plan: ActivePlan | null | undefined = Array.isArray(rawPlan) ? null : rawPlan;

  // ── Exam countdown (1s local tick — client timer, not polling) ────
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const examTimestamp = plan?.targetExamDate ?? (targetExamDate ? new Date(targetExamDate).getTime() : null);
  const examCountdown = useMemo(() => {
    if (!examTimestamp) return null;
    const diff = Math.max(0, examTimestamp - now);
    return {
      days: Math.floor(diff / (24 * 60 * 60 * 1000)),
      hours: Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000)),
      minutes: Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000)),
      seconds: Math.floor((diff % (60 * 1000)) / 1000),
    };
  }, [examTimestamp, now]);

  // ── On Track score ────────────────────────────────────────────────
  // Preserved computation: if the student has completed X% of weeks in
  // Y% of the time elapsed since plan creation, they're on track.
  const onTrackScore = useMemo(() => {
    if (!plan || plan.totalWeeks === 0 || !plan.targetExamDate) return null;
    const totalDuration = plan.targetExamDate - plan.generatedAt;
    const elapsed = now - plan.generatedAt;
    const timeProgress = Math.min(1, Math.max(0, elapsed / totalDuration));
    const weekProgress = plan.completedWeeks.length / plan.totalWeeks;
    // If weekProgress >= timeProgress, student is ahead. Score = weekProgress / timeProgress * 100 (capped at 100)
    const score = timeProgress > 0 ? Math.min(100, Math.round((weekProgress / timeProgress) * 100)) : 100;
    return { score, timeProgress, weekProgress };
  }, [plan, now]);

  const selectedSubject = useMemo(
    () => subjects?.find((s: { _id: string }) => s._id === (subjectId as never)),
    [subjects, subjectId],
  );

  const handleGenerate = useCallback(async () => {
    if (!subjectId || generating) return;
    setGenerating(true);
    try {
      await generatePlan({
        subjectId: subjectId as never,
        targetExamDate: targetExamDate ? new Date(targetExamDate).getTime() : undefined,
      });
      toast.success(
        t("plans:generatedToast", {
          defaultValue: "Study plan generated for {{subject}}.",
          subject: selectedSubject?.name ?? "this subject",
        }),
      );
    } catch (error) {
      if (errorCode(error) === "premium_plans") {
        setPlanPromptOpen(true);
      } else {
        toast.error(friendlyError(error, t("plans:generateError", { defaultValue: "Could not generate the plan." })));
      }
    } finally {
      setGenerating(false);
    }
  }, [subjectId, generating, targetExamDate, selectedSubject, generatePlan, friendlyError, t]);

  const handleToggleWeek = useCallback(
    async (week: number) => {
      if (!plan) return;
      try {
        await markWeekComplete({ planId: plan._id as never, week });
      } catch (error) {
        toast.error(friendlyError(error, t("plans:weekUpdateError", { defaultValue: "Could not update the week." })));
      }
    },
    [plan, markWeekComplete, friendlyError, t],
  );

  const progress =
    plan && plan.totalWeeks > 0
      ? Math.round((plan.completedWeeks.length / plan.totalWeeks) * 100)
      : 0;

  const isPremium = entitlements && !entitlements.premiumAccess;

  // Rescue mode: if on-track score < 60%, show rescue banner
  const showRescue = onTrackScore && onTrackScore.score < 60 && plan;

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        {/* ── Header ──────────────────────────────────────────────────── */}
        <PageHeader
          eyebrow={t("plans:eyebrow", { defaultValue: "ai study plans" })}
          eyebrowIcon={Map}
          eyebrowTone="gold"
          title={
            <>
              {t("plans:commanderTitle", { defaultValue: "AI Study" })}{" "}
              <span className="text-gradient">
                {t("plans:commanderTitleGradient", { defaultValue: "Commander" })}
              </span>
            </>
          }
          lede={t("plans:lede", {
            defaultValue:
              "Tell Learnyx your goal. It builds your entire path to get there — and adapts when you fall behind.",
          })}
        />

        {/* ── Exam Countdown + On Track (only when plan exists) ──────── */}
        {plan && examCountdown && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="grid gap-4 sm:grid-cols-2"
          >
            {/* Exam Countdown */}
            <div className="glass-panel relative overflow-hidden rounded-2xl p-5">
              <div
                className="pointer-events-none absolute -top-10 -right-10 size-32 rounded-full bg-amber-400/10 blur-3xl"
                aria-hidden
              />
              <div className="relative">
                <div className="flex items-center gap-2">
                  <CalendarClock className="size-5 text-amber-600 dark:text-amber-300" aria-hidden />
                  <p className="type-caption font-bold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-300">
                    {t("plans:countdownTitle", {
                      defaultValue: "{{subject}} Countdown",
                      subject: selectedSubject?.name ?? "Exam",
                    })}
                  </p>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="type-h1 text-3xl font-extrabold tabular-nums text-foreground">
                    {examCountdown.days}
                  </span>
                  <span className="text-sm font-semibold text-muted-foreground">
                    {t("plans:days", { defaultValue: "days" })}
                  </span>
                  <span className="type-h2 text-2xl font-extrabold tabular-nums text-muted-foreground">
                    {examCountdown.hours}
                  </span>
                  <span className="text-sm font-semibold text-muted-foreground">
                    {t("plans:hrs", { defaultValue: "hrs" })}
                  </span>
                  <span className="type-h2 text-2xl font-extrabold tabular-nums text-muted-foreground">
                    {examCountdown.minutes}
                  </span>
                  <span className="text-sm font-semibold text-muted-foreground">
                    {t("plans:min", { defaultValue: "min" })}
                  </span>
                </div>
                {progress > 0 && (
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">
                        {t("plans:highPriorityTopics", { defaultValue: "High-priority topics" })}
                      </span>
                      <span className="font-bold text-amber-700 dark:text-amber-300">{progress}%</span>
                    </div>
                    <ProgressBar value={progress} tone="gold" className="mt-1.5" />
                  </div>
                )}
              </div>
            </div>

            {/* On Track Score */}
            {onTrackScore && (
              <div className="glass-panel relative overflow-hidden rounded-2xl p-5">
                <div
                  className={cn(
                    "pointer-events-none absolute -top-10 -right-10 size-32 rounded-full blur-3xl",
                    onTrackScore.score >= 80
                      ? "bg-emerald-400/10"
                      : onTrackScore.score >= 60
                        ? "bg-amber-400/10"
                        : "bg-rose-400/10",
                  )}
                  aria-hidden
                />
                <div className="relative">
                  <div className="flex items-center gap-2">
                    <Target
                      className={cn(
                        "size-5",
                        onTrackScore.score >= 80
                          ? "text-emerald-500 dark:text-emerald-300"
                          : onTrackScore.score >= 60
                            ? "text-amber-500 dark:text-amber-300"
                            : "text-rose-500 dark:text-rose-300",
                      )}
                      aria-hidden
                    />
                    <p className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t("plans:onTrackTitle", { defaultValue: "Am I On Track?" })}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center gap-4">
                    <StatRing
                      value={onTrackScore.score}
                      size={72}
                      stroke={7}
                      label={`${onTrackScore.score}%`}
                    />
                    <div>
                      <span
                        className={cn(
                          "type-h3 font-bold",
                          onTrackScore.score >= 80
                            ? "text-emerald-600 dark:text-emerald-300"
                            : onTrackScore.score >= 60
                              ? "text-amber-600 dark:text-amber-300"
                              : "text-rose-600 dark:text-rose-300",
                        )}
                      >
                        {onTrackScore.score >= 90
                          ? t("plans:ahead", { defaultValue: "Ahead of target!" })
                          : onTrackScore.score >= 80
                            ? t("plans:onTrack", { defaultValue: "On track!" })
                            : onTrackScore.score >= 60
                              ? t("plans:slightlyBehind", { defaultValue: "Slightly behind" })
                              : t("plans:fallingBehind", { defaultValue: "Falling behind" })}
                      </span>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        {onTrackScore.score >= 80
                          ? t("plans:aheadDetail", {
                              defaultValue:
                                "You're {{count}} session(s) ahead of schedule.",
                              count:
                                plan.completedWeeks.length -
                                Math.ceil(onTrackScore.timeProgress * plan.totalWeeks),
                            })
                          : onTrackScore.score >= 60
                            ? t("plans:slightlyBehindDetail", {
                                defaultValue:
                                  "Keep going — you're {{count}} week(s) behind target.",
                                count: Math.ceil(
                                  (1 -
                                    onTrackScore.weekProgress /
                                      Math.max(onTrackScore.timeProgress, 0.01)) *
                                    plan.totalWeeks,
                                ),
                              })
                            : t("plans:fallingBehindDetail", {
                                defaultValue:
                                  "You need to catch up — {{count}} weeks remaining.",
                                count: plan.totalWeeks - plan.completedWeeks.length,
                              })}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* ── Rescue Mode Banner ──────────────────────────────────────── */}
        {showRescue && onTrackScore && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl border border-rose-400/35 bg-rose-400/[0.06] p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-rose-400/15 text-rose-600 dark:text-rose-300">
                <AlertCircle className="size-6" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-rose-700 dark:text-rose-200">
                  {t("plans:rescueTitle", { defaultValue: "You're falling behind!" })}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("plans:rescueBody", {
                    defaultValue:
                      "Your on-track score is {{score}}%. Let Learnyx reorganize your remaining weeks to catch up without losing your exam deadline.",
                    score: onTrackScore.score,
                  })}
                </p>
              </div>
              <Button
                className="shrink-0 rounded-xl bg-rose-600 text-white hover:bg-rose-500 dark:bg-rose-500 dark:hover:bg-rose-400"
                onClick={handleGenerate}
                disabled={generating}
              >
                <Zap className="size-4" aria-hidden /> {t("plans:fixMyPlan", { defaultValue: "Fix My Plan" })}
              </Button>
            </div>
          </motion.div>
        )}

        {/* ── Subject picker + generate ───────────────────────────────── */}
        <SectionCard bodyClassName="p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-56 flex-1 flex-col gap-1.5">
              <span className="type-caption font-semibold text-muted-foreground">
                {t("plans:subjectLabel", { defaultValue: "Subject" })}
              </span>
              <Select value={subjectId} onValueChange={setSubjectId}>
                <SelectTrigger className="type-body h-10 rounded-xl">
                  <SelectValue placeholder={t("plans:subjectPlaceholder", { defaultValue: "Pick a subject..." })} />
                </SelectTrigger>
                <SelectContent>
                  {subjects?.map((subject: { _id: string; name: string }) => (
                    <SelectItem key={subject._id} value={subject._id as string}>
                      {subject.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex min-w-40 flex-col gap-1.5">
              <span className="type-caption font-semibold text-muted-foreground">
                {t("plans:examDateLabel", { defaultValue: "Target exam date" })}{" "}
                <span className="text-muted-foreground/60">
                  ({t("plans:optional", { defaultValue: "optional" })})
                </span>
              </span>
              <Input
                type="date"
                value={targetExamDate}
                onChange={(e) => setTargetExamDate(e.target.value)}
                className="type-caption h-10 rounded-xl"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Button
                className={cn(
                  "h-10 rounded-xl interactive-press",
                  isPremium
                    ? "border-premium/30 bg-premium/10 text-premium hover:bg-premium/15"
                    : "",
                )}
                onClick={handleGenerate}
                disabled={!subjectId || generating}
              >
                {generating ? (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className={cn(
                      "size-4 rounded-full border-2",
                      isPremium
                        ? "border-premium/30 border-t-premium"
                        : "border-primary-foreground/30 border-t-primary-foreground",
                    )}
                  />
                ) : isPremium ? (
                  <Lock className="size-4" aria-hidden />
                ) : (
                  <Sparkles className="size-4" aria-hidden />
                )}
                {plan
                  ? t("plans:regenerate", { defaultValue: "Regenerate plan" })
                  : t("plans:generate", { defaultValue: "Generate plan" })}
              </Button>
              {isPremium && (
                <span className="type-mono self-end rounded-md border border-premium/30 bg-premium/[0.08] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.15em] text-premium">
                  premium
                </span>
              )}
            </div>
          </div>
        </SectionCard>

        {/* ── Plan view ───────────────────────────────────────────────── */}
        {!subjectId ? (
          <EmptyState
            icon={Rocket}
            title={t("plans:pickSubjectTitle", { defaultValue: "Pick a subject to begin" })}
            body={t("plans:pickSubjectBody", {
              defaultValue:
                "Plans are generated from the topics in your subject's syllabus and are available during your trial and premium access.",
            })}
            className="glass-soft rounded-2xl"
          />
        ) : plan === undefined ? (
          <div className="glass-soft rounded-2xl p-6">
            <SkeletonLine className="h-5 w-2/5" />
            <div className="mt-4 space-y-2">
              {Array.from({ length: 3 }).map((_, index) => (
                <SkeletonLine key={index} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          </div>
        ) : plan === null ? (
          <EmptyState
            icon={CalendarClock}
            title={t("plans:noPlanTitle", {
              defaultValue: "No plan for {{subject}} yet",
              subject: selectedSubject?.name ?? "",
            })}
            body={t("plans:noPlanBody", {
              defaultValue:
                'Hit "Generate plan" and the AI will map the syllabus into 4-8 focused weeks, with the highest-yield topics scheduled first.',
            })}
            className="glass-soft rounded-2xl"
          />
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-4"
          >
            {/* ── Roadmap header with progress ───────────────────────── */}
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-amber-400/12 text-amber-700 dark:text-amber-300">
                    <Map className="size-4" aria-hidden />
                  </div>
                  <div>
                    <p className="type-body font-semibold">
                      {plan.subjectName} — {plan.totalWeeks}{" "}
                      {t("plans:weeksUnit", { defaultValue: "weeks" })}
                    </p>
                    <p className="type-caption text-muted-foreground">
                      {plan.isActive
                        ? t("plans:activePlan", { defaultValue: "active plan" })
                        : t("plans:archived", { defaultValue: "archived" })}{" "}
                      · {t("plans:generatedAgo", {
                        defaultValue: "generated {{when}}",
                        when: relativeTime(plan.generatedAt),
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <Target className="size-3 text-premium" aria-hidden />
                    <span className="type-mono text-sm font-bold tabular-nums text-premium">
                      {progress}%
                    </span>
                  </div>
                  <span className="type-caption text-muted-foreground">
                    {plan.completedWeeks.length}/{plan.totalWeeks}{" "}
                    {t("plans:weeksUnit", { defaultValue: "weeks" })}
                  </span>
                </div>
              </div>
              <ProgressBar value={progress} tone="gold" className="mt-3 h-2.5" />
            </div>

            {/* ── Weekly roadmap with priority tiers ─────────────────── */}
            <div className="relative">
              <div
                className="absolute left-[18px] top-3 bottom-3 w-px bg-gradient-to-b from-primary/20 via-primary/10 to-transparent"
                aria-hidden="true"
              />

              <div className="flex flex-col gap-3">
                {plan.weeks.map(
                  (week: { week: number; topics: PlanTopic[]; focusHours: number }, index: number) => {
                    const done = plan.completedWeeks.includes(week.week);
                    const priority = priorityFor(index, plan.weeks.length);
                    const priorityLabel =
                      priority === "forest"
                        ? t("plans:priorityFoundations", { defaultValue: "Foundations" })
                        : priority === "gold"
                          ? t("plans:priorityCore", { defaultValue: "Core" })
                          : t("plans:priorityExamCritical", { defaultValue: "Exam-critical" });

                    return (
                      <motion.div
                        key={week.week}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.35, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
                        className={cn(
                          "glass-panel hover-lift relative flex items-start gap-4 rounded-2xl p-4 transition-all duration-200",
                          done && "opacity-65",
                        )}
                      >
                        {/* Timeline node */}
                        <div className="relative z-10">
                          <button
                            type="button"
                            onClick={() => handleToggleWeek(week.week)}
                            aria-label={t("plans:toggleWeekAria", {
                              defaultValue: "Toggle week {{week}}",
                              week: week.week,
                            })}
                            className={cn(
                              "interactive-press mt-0.5 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 transition-all duration-200",
                              done
                                ? "border-primary/50 bg-primary/15 text-primary"
                                : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-primary",
                            )}
                          >
                            {done ? (
                              <motion.div
                                initial={{ scale: 0, rotate: -90 }}
                                animate={{ scale: 1, rotate: 0 }}
                                transition={{ duration: 0.25 }}
                              >
                                <Check className="size-4" aria-hidden />
                              </motion.div>
                            ) : (
                              <span className="type-mono text-[11px] font-bold">{week.week}</span>
                            )}
                          </button>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="type-mono text-[11px] font-bold uppercase tracking-[0.15em] text-amber-700 dark:text-amber-300">
                              {t("plans:weekLabel", { defaultValue: "week {{number}}", number: week.week })}
                            </span>
                            <span className="glass-chip rounded-md px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {week.focusHours}
                              {t("plans:focusHoursUnit", { defaultValue: "h focus" })}
                            </span>
                            <span className={cn("inline-flex items-center gap-1.5 text-[10px] font-bold", PRIORITY_STYLES[priority].label)}>
                              <span
                                className={cn("size-1.5 rounded-full", PRIORITY_STYLES[priority].dot)}
                                aria-hidden
                              />
                              {priorityLabel}
                            </span>
                            {done && (
                              <motion.span
                                initial={{ opacity: 0, scale: 0.8 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300"
                              >
                                <CheckCircle2 className="size-3" aria-hidden />{" "}
                                {t("plans:done", { defaultValue: "done" })}
                              </motion.span>
                            )}
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {week.topics.length === 0 ? (
                              <span className="type-mono text-[11px] text-muted-foreground">
                                {t("plans:topicsPending", {
                                  defaultValue: "topics pending syllabus mapping",
                                })}
                              </span>
                            ) : (
                              week.topics.map((topic: PlanTopic) => (
                                <span
                                  key={topic.id}
                                  className={cn(
                                    "glass-chip rounded-md px-2 py-0.5 text-[11px] transition-colors",
                                    done ? "text-muted-foreground/50" : "text-muted-foreground",
                                  )}
                                >
                                  {topic.name}
                                </span>
                              ))
                            )}
                          </div>
                          {/* Cross-platform link to Calendar */}
                          {!done && week.topics.length > 0 && (
                            <a
                              href="/calendar"
                              className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700/80 transition-colors hover:text-amber-700 dark:text-amber-300/70 dark:hover:text-amber-300"
                            >
                              <CalendarClock className="size-3" aria-hidden />{" "}
                              {t("plans:viewOnCalendar", { defaultValue: "View on Calendar" })}
                            </a>
                          )}
                        </div>
                      </motion.div>
                    );
                  },
                )}
              </div>
            </div>
          </motion.div>
        )}

        {plan && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl interactive-press"
              onClick={handleGenerate}
              disabled={generating}
            >
              {generating ? (
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  className="size-3.5 rounded-full border-2 border-primary/30 border-t-primary"
                />
              ) : (
                <RotateCcw className="size-3.5" aria-hidden />
              )}
              {t("plans:regenerate", { defaultValue: "Regenerate plan" })}
            </Button>
            <p className="type-caption text-muted-foreground">
              {t("plans:regenerateNote", {
                defaultValue: "Regenerating resets completed weeks.",
              })}
            </p>
          </div>
        )}
      </div>

      {/* Premium prompt — opened by the premium_plans ConvexError gate */}
      {planPromptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setPlanPromptOpen(false)}
          role="presentation"
        >
          <div
            className="glass-panel max-w-sm rounded-2xl p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-premium/12 text-premium">
              <Crown className="size-7" aria-hidden />
            </div>
            <h3 className="type-h3 mt-3 font-bold">
              {t("plans:premiumTitle", { defaultValue: "Premium Feature" })}
            </h3>
            <p className="type-body mt-1 text-muted-foreground">
              {t("plans:premiumBody", {
                defaultValue:
                  "Study plans are a premium feature. Start your free trial to unlock them.",
              })}
            </p>
            <Button className="mt-4" onClick={() => setPlanPromptOpen(false)}>
              {t("plans:premiumDismiss", { defaultValue: "Got it" })}
            </Button>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
