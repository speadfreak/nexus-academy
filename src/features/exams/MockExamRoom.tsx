// ═══════════════════════════════════════════════════════════════════════
// MockExamRoom — /mock-exam (Wave 3 rebuild, LEGACY AI mock engine)
//
// National exam simulation: the AI-generated full mock — 6 sections,
// ~340 original questions, ~5 hours, mirroring the real EHEEE/ESSLCE
// structure. All questions are ORIGINAL — written fresh by the model,
// never extracted from a real past paper.
//
// ⚠ MATRIC OS FLAG CONTRACT — READ BEFORE TOUCHING ⚠
// /mock-exam is a fragile flag-gated route: main.tsx's
// MatricExamRouteSwitch serves the Matric OS shell when
// MATRIC_OS_ENABLED (default ON) and THIS component when the admin
// flips the key off. THIS FILE IS THE LEGACY ENGINE — its component
// contract is a plain default export with zero route/flag awareness so
// the main.tsx swap stays a one-line lazy-import change:
//
//   const MockExam = lazy(() => import("@/features/exams/MockExamRoom"));
//
// The ENGINE FLOW IS PRESERVED EXACTLY (only the chrome restyled):
//   phases        start → generating → taking → results
//   generation    sequential per-section generateSection calls with
//                 GEMINI_DELAY_MS=1500 / GROQ_DELAY_MS=60000 fallback
//                 pacing, per-section success/retry/provider reporting
//   timer         real per-section countdown; auto-submits at zero
//   autosave      submitSectionAnswers every 30s (5s min gap)
//   exam clock    per-question dwell capture (timeMsRef / qEnterRef /
//                 qPrevIdxRef), flushed on navigation + on submit,
//                 shipped via completeSection { timeMs }
//   results       per-subject breakdown, getMockInsights cross-sitting
//                 intelligence, getMistakesForSource ladder badges,
//                 pace stats (computePaceStats / paceBudgetMs), review
//                 rows with answer-key comparison
//   gating        premium_mock_exams ConvexError → PremiumGateOverlay;
//                 ai_not_configured → Gemini key banner; anonymous
//                 users → AuthRequiredPrompt
//
// BACKEND CONTRACT (preserved exactly):
//   mockExam.startMockExam        action { stream } → { mockExamId,
//                                 sections[] }
//   mockExam.generateSection      action { mockExamId, sectionIndex }
//                                 → { success, reason?, retryable?,
//                                 providerUsed?, generationMs? }
//   mockExam.getMyMockExam        query { mockExamId } ("skip"-gated)
//   mockExam.getMyMockExams       query {}
//   mockExam.submitSectionAnswers mutation { sectionId, answers,
//                                 flagged, timeSpentSeconds }
//   mockExam.completeSection      mutation { sectionId, answers,
//                                 flagged, timeSpentSeconds, timeMs? }
//   mockExam.completeMockExam     mutation { mockExamId }
//   mockExam.getMockInsights      query { mockExamId }
//   learning.getMistakesForSource query { source: "mock_exam",
//                                 sourceRefId }
//   subjects.getAll               (section names — one subscription)
//   profile                       via useAppBootstrap() — no duplicate
//                                 profile subscription
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAppBootstrap } from "@/components/AppBootstrap";
import { useAction, useMutation, useQuery } from "convex/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Flag,
  FlagOff,
  FlaskConical,
  GraduationCap,
  Hourglass,
  ListChecks,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { AuthRequiredPrompt } from "@/components/AuthRequiredPrompt";
import { cn } from "@/lib/utils";
import { AiText } from "@/components/math";
import { computePaceStats, formatDurationMs, paceBudgetMs } from "@/lib/examClock";
import type { MockInsights } from "@/lib/mockInsights";
import type { Id } from "@/convex/_generated/dataModel";
import { Link } from "react-router";
import { SectionCard, ProgressBar, SkeletonLine } from "@/components/ds/app";
import { SignatureBackdrop } from "@/components/ds";

// ---------------------------------------------------------------------------
// Types (mirror the backend's return shapes)
// ---------------------------------------------------------------------------

type SectionStatus = "in_progress" | "completed";
type VisibleQuestion = {
  question: string;
  options: string[]; // length 4
  // correctIndex/explanation hidden until section is completed
  correctIndex: number;
  explanation: string;
};

type ExamSection = {
  _id: Id<"mockExamSections">;
  sectionIndex: number;
  subjectId: Id<"subjects">;
  questions: VisibleQuestion[];
  answers: number[];
  flagged: boolean[];
  timeAllottedSeconds: number;
  timeSpentSeconds: number;
  // Personal exam clock — per-question ms captured by the player while the
  // section was taken. null for sections completed before 3.0.
  timeMs: number[] | null;
  status: SectionStatus;
  score?: number;
  correctCount?: number;
  totalQuestions?: number;
};

type FullExam = {
  _id: Id<"mockExams">;
  stream: string;
  status: "in_progress" | "completed" | "abandoned";
  startedAt: number;
  completedAt?: number;
  totalScore?: number;
  sections: ExamSection[];
};

type MockExamHistoryItem = {
  _id: Id<"mockExams">;
  stream: string;
  status: "in_progress" | "completed" | "abandoned";
  startedAt: number;
  completedAt?: number;
  totalScore?: number;
};

// ---------------------------------------------------------------------------
// Phase type
// ---------------------------------------------------------------------------

type Phase = "start" | "generating" | "taking" | "results";

// ---------------------------------------------------------------------------
// Subject name lookup helper
// ---------------------------------------------------------------------------

function useSubjectNames() {
  const subjects = useQuery(api.subjects.getAll);
  return useMemo(() => {
    const map = new Map<Id<"subjects">, string>();
    if (Array.isArray(subjects)) {
      for (const s of subjects) map.set(s._id as Id<"subjects">, s.name);
    }
    return map;
  }, [subjects]);
}

// ---------------------------------------------------------------------------
// Main page component
// ---------------------------------------------------------------------------

export default function MockExamRoom() {
  const { t } = useTranslation(["mockExam", "common"]);
  const navigate = useNavigate();
  const startMockExam = useAction(api.mockExam.startMockExam);
  const generateSection = useAction(api.mockExam.generateSection);
  const [phase, setPhase] = useState<Phase>("start");
  const [activeExamId, setActiveExamId] = useState<Id<"mockExams"> | null>(null);
  const [genProgress, setGenProgress] = useState<{
    sectionIndex: number;
    subjectName: string;
    success: boolean;
    reason?: string;
    retryable?: boolean;
    providerUsed?: "gemini" | "openrouter" | "cerebras" | "groq";
    generationMs?: number;
  }[]>([]);
  const [genCurrent, setGenCurrent] = useState<string>("");
  const [genError, setGenError] = useState<string | null>(null);
  const [activeSectionPlan, setActiveSectionPlan] = useState<{
    sectionIndex: number;
    subjectId: Id<"subjects">;
    subjectName: string;
    questionCount: number;
  }[] | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);

  const subjectNames = useSubjectNames();

  // User profile — for auto-detecting the stream
  const { profile } = useAppBootstrap(); // shared subscription (AppBootstrap)
  const userStream: "natural" | "social" | undefined =
    profile?.stream === "natural" || profile?.stream === "social" ? profile.stream : undefined;

  // Active exam data — "skip"-gated until an exam is opened; defensively
  // null the harness's []-for-empty fixture shape.
  const rawExam = useQuery(
    api.mockExam.getMyMockExam,
    activeExamId ? ({ mockExamId: activeExamId } as never) : "skip",
  );
  const exam = Array.isArray(rawExam) ? null : rawExam;

  // Previous attempts
  const rawHistory = useQuery(api.mockExam.getMyMockExams, {});
  const history: MockExamHistoryItem[] = Array.isArray(rawHistory) ? rawHistory : [];

  // Auto-transition to "taking" once ALL sections have generated
  useEffect(() => {
    if (phase === "generating" && activeExamId && exam && genProgress.length > 0) {
      const totalExpected = activeSectionPlan?.length ?? 6;
      const allDone = genProgress.length >= totalExpected;
      const failedSections = genProgress.filter((p) => !p.success);
      const successfulSections = genProgress.length - failedSections.length;
      if (allDone && failedSections.length === 0 && successfulSections > 0 && exam.sections.length > 0) {
        const t = setTimeout(() => setPhase("taking"), 800);
        return () => clearTimeout(t);
      }
    }
  }, [phase, activeExamId, exam, genProgress, activeSectionPlan]);

  // Auto-transition to "results" once the exam status becomes "completed".
  useEffect(() => {
    if (phase === "taking" && exam && exam.status === "completed") {
      setPhase("results");
    }
  }, [phase, exam]);

  const handleBegin = async (stream: "natural" | "social") => {
    // Guest gate — anonymous users can see the mock exam intro but can't
    // generate one without a real account.
    if (profile?.isAnonymous) {
      setShowAuthPrompt(true);
      return;
    }
    setPhase("generating");
    setGenError(null);
    setGenProgress([]);
    setGenCurrent("");
    setRetrying(false);
    try {
      const start = (await startMockExam({ stream })) as {
        mockExamId: Id<"mockExams">;
        sections: { sectionIndex: number; subjectId: Id<"subjects">; subjectName: string; questionCount: number }[];
      };
      setActiveExamId(start.mockExamId);
      setActiveSectionPlan(start.sections);

      const GEMINI_DELAY_MS = 1500;
      const GROQ_DELAY_MS = 60000;
      const progress: typeof genProgress = [];
      let lastProvider: "gemini" | "openrouter" | "cerebras" | "groq" | undefined = undefined;
      for (let i = 0; i < start.sections.length; i++) {
        const section = start.sections[i];
        setGenCurrent(section.subjectName);
        try {
          const result = (await generateSection({
            mockExamId: start.mockExamId,
            sectionIndex: section.sectionIndex,
          })) as {
            success: boolean;
            reason?: string;
            retryable?: boolean;
            providerUsed?: "gemini" | "openrouter" | "cerebras" | "groq";
            generationMs?: number;
          };
          lastProvider = result.providerUsed ?? "gemini";
          progress.push({
            sectionIndex: section.sectionIndex,
            subjectName: section.subjectName,
            success: result.success,
            reason: result.reason,
            retryable: result.retryable,
            providerUsed: result.providerUsed,
            generationMs: result.generationMs,
          });
          setGenProgress([...progress]);
          if (!result.success) {
            toast.warning(`${section.subjectName} section failed: ${result.reason ?? "unknown"}`, {
              duration: 6000,
            });
          }
        } catch (err) {
          progress.push({
            sectionIndex: section.sectionIndex,
            subjectName: section.subjectName,
            success: false,
            reason: err instanceof Error ? err.message : "unknown",
          });
          setGenProgress([...progress]);
        }
        if (i < start.sections.length - 1) {
          const delay = lastProvider === "groq" ? GROQ_DELAY_MS : GEMINI_DELAY_MS;
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }

      const successful = progress.filter((p) => p.success).length;
      const failed = progress.length - successful;
      if (successful === 0) {
        toast.error(t("mockExam:allSectionsFailed", {
          defaultValue: "All sections failed to generate. Try again in a moment.",
        }));
        setPhase("start");
        setActiveExamId(null);
        return;
      }
      if (failed > 0) {
        toast.warning(
          t("mockExam:partialFailToast", {
            defaultValue:
              "{{failed}} section(s) failed to generate. You can take the remaining {{successful}}, or retry the failed section(s) below.",
            failed,
            successful,
          }),
          { duration: 6000 },
        );
      } else {
        toast.success(
          t("mockExam:readyToast", {
            defaultValue: "Mock exam ready — all {{count}} sections generated.",
            count: successful,
          }),
        );
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Generation failed.";
      const data = (error as { data?: { code?: string } })?.data;
      if (data?.code === "premium_mock_exams" || msg.toLowerCase().includes("premium")) {
        setGenError("premium");
      } else if (data?.code === "ai_not_configured" || msg.toLowerCase().includes("gemini")) {
        setGenError("gemini_not_configured");
      } else {
        setGenError(msg);
      }
      setPhase("start");
    }
  };

  const handleRetrySection = async (sectionIndex: number) => {
    if (!activeExamId || !activeSectionPlan) return;
    const section = activeSectionPlan.find((s) => s.sectionIndex === sectionIndex);
    if (!section) return;
    setRetrying(true);
    setGenCurrent(section.subjectName);
    try {
      const result = (await generateSection({
        mockExamId: activeExamId,
        sectionIndex,
      })) as {
        success: boolean;
        reason?: string;
        retryable?: boolean;
        providerUsed?: "gemini" | "openrouter" | "cerebras" | "groq";
        generationMs?: number;
      };
      setGenProgress((prev) =>
        prev.map((p) =>
          p.sectionIndex === sectionIndex
            ? {
                sectionIndex,
                subjectName: section.subjectName,
                success: result.success,
                reason: result.reason,
                retryable: result.retryable,
                providerUsed: result.providerUsed,
                generationMs: result.generationMs,
              }
            : p,
        ),
      );
      if (result.success) {
        toast.success(`${section.subjectName} section is now ready.`);
      } else {
        toast.error(`${section.subjectName} section failed again: ${result.reason ?? "unknown"}`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not retry this section.",
      );
    } finally {
      setRetrying(false);
      setGenCurrent("");
    }
  };

  return (
    <DashboardShell>
      <div className="mx-auto w-full max-w-6xl px-1 py-4 sm:px-4">
        <AnimatePresence mode="wait">
          {phase === "start" && (
            <motion.div
              key="start"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            >
              <StartScreen
                userStream={userStream}
                history={history}
                onBegin={handleBegin}
                onOpenHistory={(id) => {
                  setActiveExamId(id);
                  setPhase("results");
                }}
              />
            </motion.div>
          )}
          {phase === "generating" && (
            <motion.div
              key="generating"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            >
              <GeneratingScreen
                progress={genProgress}
                current={genCurrent}
                onRetry={handleRetrySection}
                retrying={retrying}
                onProceed={() => setPhase("taking")}
                canProceed={
                  !!activeExamId &&
                  genProgress.filter((p) => p.success).length > 0
                }
              />
            </motion.div>
          )}
          {phase === "taking" && exam && (
            <TakingScreen
              key="taking"
              exam={exam as FullExam}
              subjectNames={subjectNames}
              onAbandon={() => {
                setActiveExamId(null);
                setGenProgress([]);
                setPhase("start");
                navigate("/mock-exam");
              }}
            />
          )}
          {phase === "results" && exam && (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            >
              <ResultsScreen
                exam={exam as FullExam}
                subjectNames={subjectNames}
                history={history}
                onRetake={() => {
                  setActiveExamId(null);
                  setGenProgress([]);
                  setPhase("start");
                }}
                onExit={() => navigate("/dashboard")}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {phase === "start" && genError === "premium" && (
          <PremiumGateOverlay onClose={() => setGenError(null)} />
        )}
        {phase === "start" && genError === "gemini_not_configured" && (
          <div className="glass-panel mt-6 rounded-2xl border-amber-400/30 p-6 text-center">
            <p className="type-mono text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
              {t("mockExam:geminiEyebrow", { defaultValue: "// gemini key not configured" })}
            </p>
            <h3 className="type-h3 mt-2 font-extrabold tracking-tight">
              {t("mockExam:geminiTitle", { defaultValue: "Mock exams need a Gemini API key" })}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              {t("mockExam:geminiBody", {
                defaultValue:
                  "Mock exam generation uses Google's Gemini API because of its higher token-per-minute ceiling. Ask the admin to add a Gemini API key in the Keys tab — get one free at",
              })}{" "}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-amber-700 underline underline-offset-2 dark:text-amber-300"
              >
                aistudio.google.com/apikey
              </a>
              .
            </p>
            <Button className="mt-4" variant="outline" onClick={() => setGenError(null)}>
              {t("mockExam:gotIt", { defaultValue: "Got it" })}
            </Button>
          </div>
        )}
        {phase === "start" && genError && genError !== "premium" && genError !== "gemini_not_configured" && (
          <div className="glass-panel mt-6 rounded-2xl border-rose-400/30 p-6 text-center">
            <p className="type-mono text-[11px] font-bold uppercase tracking-[0.18em] text-rose-600 dark:text-rose-300">
              {t("mockExam:genFailedEyebrow", { defaultValue: "// generation failed" })}
            </p>
            <p className="mt-2 text-sm text-foreground">{genError}</p>
            <Button className="mt-4" variant="outline" onClick={() => setGenError(null)}>
              {t("mockExam:tryAgain", { defaultValue: "Try again" })}
            </Button>
          </div>
        )}
      </div>

      {/* Guest auth prompt — shown when an anonymous user tries to begin a mock exam */}
      {showAuthPrompt && (
        <AuthRequiredPrompt
          title={t("mockExam:authTitle", { defaultValue: "Mock exams need a real account" })}
          description={t("mockExam:authBody", {
            defaultValue:
              "Create a free account to generate full mock exams — sign in with email or Google, no cost, starts your free trial instantly.",
          })}
          returnTo="/mock-exam"
        />
      )}
    </DashboardShell>
  );
}

// ---------------------------------------------------------------------------
// Start screen — MERIDIAN editorial opener. Stream/commitment/history
// behavior preserved verbatim.
// ---------------------------------------------------------------------------

function StartScreen({
  userStream,
  history,
  onBegin,
  onOpenHistory,
}: {
  userStream: "natural" | "social" | undefined;
  history: MockExamHistoryItem[];
  onBegin: (stream: "natural" | "social") => void;
  onOpenHistory: (id: Id<"mockExams">) => void;
}) {
  const { t } = useTranslation(["mockExam", "common"]);
  const [stream, setStream] = useState<"natural" | "social">(userStream ?? "natural");
  const [confirmed, setConfirmed] = useState(false);

  const completedAttempts = history.filter((h) => h.status === "completed" && h.totalScore !== undefined);
  const lastAttempt = completedAttempts[0];
  const bestAttempt = completedAttempts.length > 0
    ? completedAttempts.reduce((best, h) => (h.totalScore! > best.totalScore! ? h : best))
    : null;

  return (
    <div className="flex flex-col gap-8">
      {/* HERO HEADER — editorial, Meskel lattice, gold thread energy */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-3xl border border-amber-400/15 p-8 sm:p-12"
      >
        <SignatureBackdrop variant="hero" />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.06] px-3 py-1">
            <Sparkles className="size-3.5 text-amber-700 dark:text-amber-300" aria-hidden />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
              {t("mockExam:heroEyebrow", { defaultValue: "National Exam Simulation" })}
            </span>
          </span>
          <h1 className="hero-display mt-5 text-4xl sm:text-5xl">
            {t("mockExam:title", { defaultValue: "Mock" })}{" "}
            <span className="text-gradient">
              {t("mockExam:titleGradient", { defaultValue: "Exam" })}
            </span>
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t("mockExam:heroLede", {
              defaultValue:
                "A complete simulated EHEEE sitting — six sections, around 340 original AI-generated questions, roughly five hours of focused time. Every question is written fresh by our model from the real Ethiopian curriculum, never copied from a past paper. Built for serious readiness.",
            })}
          </p>
          {lastAttempt && (
            <div className="mt-6 flex flex-wrap gap-3">
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] px-3 py-2">
                <Trophy className="size-4 text-emerald-600 dark:text-emerald-300" aria-hidden />
                <div>
                  <p className="text-[10px] uppercase tracking-[0.15em] text-emerald-700/80 dark:text-emerald-300/80">
                    {t("mockExam:lastAttempt", { defaultValue: "Last attempt" })}
                  </p>
                  <p className="text-sm font-bold text-emerald-800 dark:text-emerald-100">
                    {lastAttempt.totalScore}% {t("mockExam:overall", { defaultValue: "overall" })}
                  </p>
                </div>
              </div>
              {bestAttempt && bestAttempt._id !== lastAttempt._id && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2">
                  <Award className="size-4 text-amber-700 dark:text-amber-300" aria-hidden />
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.15em] text-amber-700/80 dark:text-amber-300/80">
                      {t("mockExam:personalBest", { defaultValue: "Personal best" })}
                    </p>
                    <p className="text-sm font-bold text-amber-800 dark:text-amber-100">
                      {bestAttempt.totalScore}% {t("mockExam:overall", { defaultValue: "overall" })}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>

      {/* REAL EXAM FORMAT — honest format stats */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-2 gap-4 sm:grid-cols-4"
      >
        <FormatStat
          icon={<ListChecks className="size-5 text-amber-700 dark:text-amber-300" aria-hidden />}
          label={t("mockExam:formatSections", { defaultValue: "Sections" })}
          value="6"
          hint={t("mockExam:formatSectionsHint", {
            defaultValue: "English · Math · Aptitude · 3 stream subjects",
          })}
        />
        <FormatStat
          icon={<Brain className="size-5 text-teal-700 dark:text-teal-300" aria-hidden />}
          label={t("mockExam:formatQuestions", { defaultValue: "Questions" })}
          value="~340"
          hint={t("mockExam:formatQuestionsHint", {
            defaultValue: "50 per section (Aptitude: 40)",
          })}
        />
        <FormatStat
          icon={<Hourglass className="size-5 text-emerald-700 dark:text-emerald-300" aria-hidden />}
          label={t("mockExam:formatDuration", { defaultValue: "Duration" })}
          value="~5h"
          hint={t("mockExam:formatDurationHint", {
            defaultValue: "50 min per section, no pausing",
          })}
        />
        <FormatStat
          icon={<Target className="size-5 text-violet-700 dark:text-violet-300" aria-hidden />}
          label={t("mockExam:formatFormat", { defaultValue: "Format" })}
          value="CBT"
          hint={t("mockExam:formatFormatHint", {
            defaultValue: "Computer-based, like the real exam",
          })}
        />
      </motion.div>

      {/* STREAM PICKER */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-border bg-card/40 p-6 sm:p-8"
      >
        <p className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">
          {t("mockExam:step1", { defaultValue: "Step 1 · Pick your stream" })}
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <StreamOption
            active={stream === "natural"}
            onClick={() => setStream("natural")}
            title={t("mockExam:streamNatural", { defaultValue: "Natural Science" })}
            subjects={t("mockExam:streamNaturalSubjects", {
              defaultValue: "Physics · Chemistry · Biology",
            })}
            tone="forest"
            icon={<Brain className="size-5" aria-hidden />}
          />
          <StreamOption
            active={stream === "social"}
            onClick={() => setStream("social")}
            title={t("mockExam:streamSocial", { defaultValue: "Social Science" })}
            subjects={t("mockExam:streamSocialSubjects", {
              defaultValue: "History · Geography · Economics",
            })}
            tone="gold"
            icon={<GraduationCap className="size-5" aria-hidden />}
          />
        </div>
        {userStream && (
          <p className="mt-4 text-xs text-muted-foreground">
            {t("mockExam:streamAutoDetect", {
              defaultValue:
                "Auto-detected from your profile ({{stream}} stream) — change if you want to practice the other track.",
              stream: userStream === "natural"
                ? t("mockExam:naturalWord", { defaultValue: "Natural" })
                : t("mockExam:socialWord", { defaultValue: "Social" }),
            })}
          </p>
        )}
      </motion.div>

      {/* COMMITMENT STEP — serious but clear */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-6 sm:p-8"
      >
        <p className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">
          {t("mockExam:step2", { defaultValue: "Step 2 · Commit" })}
        </p>
        <div className="mt-4 flex items-start gap-4 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] p-5">
          <AlertTriangle className="size-6 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden />
          <div className="flex-1">
            <p className="text-base font-semibold text-foreground">
              {t("mockExam:commitTitle", {
                defaultValue: "Once you begin, the timer cannot be paused.",
              })}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t("mockExam:commitBody", {
                defaultValue:
                  "You'll have 50 minutes per section. When a section's timer expires, it auto-submits and you can't go back. Make sure you have roughly 5 hours of uninterrupted focus before starting.",
              })}
            </p>
            <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="size-4 cursor-pointer rounded border-border bg-card accent-amber-400"
              />
              {t("mockExam:commitCheckbox", {
                defaultValue: "I understand — I'm ready to begin the full mock exam.",
              })}
            </label>
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <Button
            onClick={() => onBegin(stream)}
            disabled={!confirmed}
            className="cta-signature cursor-pointer gap-2 rounded-full disabled:opacity-40"
            size="lg"
          >
            <Play className="size-4" aria-hidden />{" "}
            {t("mockExam:beginMock", { defaultValue: "Begin mock exam" })}
          </Button>
        </div>
      </motion.div>

      {/* PREVIOUS ATTEMPTS — chronological history */}
      {completedAttempts.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl border border-border bg-card/40 p-6 sm:p-8"
        >
          <div className="flex items-center justify-between">
            <p className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {t("mockExam:previousAttempts", { defaultValue: "Your previous attempts" })}
            </p>
            <span className="glass-chip rounded-full px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {t("mockExam:totalAttempts", {
                defaultValue: "{{count}} total",
                count: completedAttempts.length,
              })}
            </span>
          </div>
          <div className="mt-4 flex flex-col gap-2.5">
            {completedAttempts.slice(0, 5).map((h) => (
              <button
                key={h._id}
                onClick={() => onOpenHistory(h._id)}
                className="group flex cursor-pointer items-center justify-between rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-amber-400/35 hover:bg-amber-400/[0.05]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-amber-400/12 text-amber-700 dark:text-amber-300">
                    <Trophy className="size-5" aria-hidden />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {new Date(h.startedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}{" "}
                      ·{" "}
                      {h.stream === "natural"
                        ? t("mockExam:naturalWord", { defaultValue: "Natural" })
                        : t("mockExam:socialWord", { defaultValue: "Social" })}{" "}
                      {t("mockExam:streamWord", { defaultValue: "stream" })}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t("mockExam:viewBreakdown", { defaultValue: "Click to view full breakdown" })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xl font-bold text-gradient">{h.totalScore}%</span>
                  <ArrowRight
                    className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-amber-600 dark:group-hover:text-amber-300"
                    aria-hidden
                  />
                </div>
              </button>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
}

function FormatStat({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border bg-card/40 p-4 transition-colors hover:border-amber-400/25 hover:bg-amber-400/[0.04]">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          {label}
        </p>
        {icon}
      </div>
      <p className="type-h2 text-3xl font-extrabold tracking-tight text-foreground">{value}</p>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function StreamOption({
  active,
  onClick,
  title,
  subjects,
  tone,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  subjects: string;
  tone: "forest" | "gold";
  icon: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "group flex cursor-pointer flex-col gap-3 rounded-2xl border p-5 text-left transition-all",
        active
          ? tone === "forest"
            ? "border-emerald-400/45 bg-emerald-400/[0.08]"
            : "border-amber-400/45 bg-amber-400/[0.08]"
          : "border-border bg-card hover:border-border/80 hover:bg-accent/40",
      )}
    >
      <div className="flex items-center justify-between">
        <div
          className={cn(
            "flex size-10 items-center justify-center rounded-xl",
            active
              ? tone === "forest"
                ? "bg-emerald-400/15 text-emerald-700 dark:text-emerald-300"
                : "bg-amber-400/15 text-amber-700 dark:text-amber-300"
              : "bg-muted text-muted-foreground",
          )}
        >
          {icon}
        </div>
        {active && (
          <CheckCircle2
            className={cn(
              "size-5",
              tone === "forest"
                ? "text-emerald-600 dark:text-emerald-300"
                : "text-amber-600 dark:text-amber-300",
            )}
            aria-hidden
          />
        )}
      </div>
      <div>
        <p className="text-base font-bold text-foreground">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{subjects}</p>
      </div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Generating screen — same sequential progress reporting, MERIDIAN shell.
// ---------------------------------------------------------------------------

function GeneratingScreen({
  progress,
  current,
  onRetry,
  retrying,
  onProceed,
  canProceed,
}: {
  progress: { sectionIndex: number; subjectName: string; success: boolean; reason?: string; retryable?: boolean; providerUsed?: "gemini" | "openrouter" | "cerebras" | "groq"; generationMs?: number }[];
  current: string;
  onRetry: (sectionIndex: number) => void;
  retrying: boolean;
  onProceed: () => void;
  canProceed: boolean;
}) {
  const { t } = useTranslation(["mockExam", "common"]);
  const total = 6;
  const done = progress.length;
  const failedCount = progress.filter((p) => !p.success).length;
  const allDone = done >= total;
  const groqFallbackActive = progress.some((p) => p.providerUsed === "groq");
  const remainingSections = Math.max(0, total - done);
  const estimatedRemainingMs = groqFallbackActive
    ? remainingSections * 65_000
    : remainingSections * 15_000;

  return (
    <div className="flex flex-col items-center justify-center gap-8 py-16">
      <div className="relative flex size-24 items-center justify-center">
        <div className="absolute inset-0 rounded-full bg-amber-400/20 blur-3xl animate-pulse" aria-hidden />
        {allDone ? (
          <CheckCircle2 className="size-12 text-emerald-500 dark:text-emerald-300" aria-hidden />
        ) : (
          <Loader2 className="size-12 animate-spin text-amber-600 dark:text-amber-300" aria-hidden />
        )}
      </div>
      <div className="text-center">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-300">
          {allDone
            ? t("mockExam:genReadyEyebrow", { defaultValue: "// your mock exam is ready" })
            : t("mockExam:genWorkingEyebrow", { defaultValue: "// generating your mock exam" })}
        </p>
        <h2 className="hero-display mt-3 text-3xl">
          {allDone
            ? failedCount > 0
              ? t("mockExam:genRetryTitle", {
                  defaultValue:
                    "{{count}} section{{plural}} need{{verb}} a retry",
                  count: failedCount,
                  plural: failedCount > 1 ? "s" : "",
                  verb: failedCount === 1 ? "s" : "",
                })
              : t("mockExam:genAllReady", { defaultValue: "All sections ready" })
            : current
              ? t("mockExam:genBuilding", { defaultValue: "Building {{subject}}…", subject: current })
              : t("mockExam:genBuildingDefault", {
                  defaultValue: "Building 6 sections of original questions",
                })}
        </h2>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
          {allDone ? (
            t("mockExam:genDoneBody", {
              defaultValue:
                "All requested sections have been processed. Review any failures above, or proceed to take the exam.",
            })
          ) : groqFallbackActive ? (
            <>
              {t("mockExam:genGroqBody", {
                defaultValue:
                  "Gemini isn't available from your region, so the AI is using the Groq fallback path — each section needs a ~60s cooldown between calls to respect Groq's free-tier rate limit. Estimated time remaining:",
              })}{" "}
              <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                ~{Math.ceil(estimatedRemainingMs / 60_000)} min
              </span>
              .{" "}
              {t("mockExam:keepTabOpen", { defaultValue: "Please keep this tab open." })}
            </>
          ) : (
            <>
              {t("mockExam:genBody", {
                defaultValue:
                  "The AI writes ~340 fresh multiple-choice questions grounded in the Ethiopian curriculum — one section at a time. Each section takes ~10–20s. Estimated time remaining:",
              })}{" "}
              <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                ~{Math.max(1, Math.round(estimatedRemainingMs / 1000))}s
              </span>
              .{" "}
              {t("mockExam:keepTabOpen", { defaultValue: "Please keep this tab open." })}
            </>
          )}
        </p>
      </div>

      {/* Progress list */}
      <div className="w-full max-w-md">
        <div className="mb-3 flex items-center justify-between text-sm text-muted-foreground">
          <span>{t("mockExam:progressLabel", { defaultValue: "Progress" })}</span>
          <span className="font-mono font-semibold">
            {done} / {total}
          </span>
        </div>
        {/* Overall progress bar */}
        <ProgressBar
          value={(done / total) * 100}
          tone="gold"
          className="mb-4"
        />
        <div className="flex flex-col gap-2">
          {Array.from({ length: total }, (_, i) => {
            const item = progress[i];
            if (!item) {
              return (
                <div
                  key={i}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card/40 px-4 py-3 text-sm text-muted-foreground"
                >
                  <Loader2
                    className={cn(
                      "size-4",
                      i === done
                        ? "animate-spin text-amber-600 dark:text-amber-300"
                        : "opacity-30",
                    )}
                    aria-hidden
                  />
                  <span>
                    {t("mockExam:sectionN", { defaultValue: "Section {{n}}", n: i + 1 })} —{" "}
                    {i === done
                      ? current || t("mockExam:pending", { defaultValue: "pending…" })
                      : t("mockExam:pendingWord", { defaultValue: "pending" })}
                  </span>
                </div>
              );
            }
            return (
              <div
                key={i}
                className={cn(
                  "flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-sm",
                  item.success
                    ? "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-800 dark:text-emerald-200"
                    : "border-rose-400/25 bg-rose-400/[0.06] text-rose-800 dark:text-rose-200",
                )}
              >
                {item.success ? (
                  <CheckCircle2
                    className="size-4 text-emerald-600 dark:text-emerald-300"
                    aria-hidden
                  />
                ) : retrying && current === item.subjectName ? (
                  <Loader2
                    className="size-4 animate-spin text-rose-600 dark:text-rose-300"
                    aria-hidden
                  />
                ) : (
                  <X className="size-4 text-rose-600 dark:text-rose-300" aria-hidden />
                )}
                <span className="flex-1 font-medium">
                  {item.subjectName} —{" "}
                  {item.success
                    ? t("mockExam:readyWord", { defaultValue: "ready" })
                    : t("mockExam:failedWord", { defaultValue: "failed" })}
                </span>
                {item.success && item.providerUsed && (
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider",
                      item.providerUsed === "gemini"
                        ? "bg-teal-400/15 text-teal-700 dark:text-teal-300"
                        : item.providerUsed === "openrouter"
                          ? "bg-emerald-400/15 text-emerald-700 dark:text-emerald-300"
                          : item.providerUsed === "cerebras"
                            ? "bg-amber-400/15 text-amber-700 dark:text-amber-300"
                            : "bg-violet-400/15 text-violet-700 dark:text-violet-300",
                    )}
                  >
                    {item.providerUsed === "gemini"
                      ? "Gemini"
                      : item.providerUsed === "openrouter"
                        ? "OpenRouter"
                        : item.providerUsed === "cerebras"
                          ? "Cerebras"
                          : "Groq"}
                  </span>
                )}
                {!item.success && (
                  <button
                    type="button"
                    onClick={() => onRetry(item.sectionIndex)}
                    disabled={retrying}
                    className={cn(
                      "cursor-pointer rounded-md border border-rose-400/35 bg-rose-400/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-rose-700 transition-colors hover:bg-rose-400/20 dark:text-rose-200",
                      retrying && "opacity-50",
                    )}
                  >
                    {retrying && current === item.subjectName
                      ? t("mockExam:retrying", { defaultValue: "Retrying…" })
                      : t("mockExam:retry", { defaultValue: "Retry" })}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {allDone && failedCount > 0 && (
          <div className="mt-5 space-y-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.05] p-4">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t("mockExam:partialFailBody", {
                defaultValue:
                  "Some sections couldn't be generated (often a transient rate-limit from the AI provider). You can retry individual sections above, or proceed with the ready sections — the failed sections will be skipped in the final score.",
              })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="h-10 cursor-pointer gap-2"
                disabled={!canProceed}
                onClick={onProceed}
              >
                <CheckCircle2 className="size-4" aria-hidden />
                {t("mockExam:proceedWith", {
                  defaultValue: "Proceed with {{count}} section{{plural}}",
                  count: done - failedCount,
                  plural: done - failedCount === 1 ? "" : "s",
                })}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Taking screen — the exam itself, section by section.
// ENGINE PRESERVED VERBATIM: countdown + auto-submit, 30s autosave,
// per-question dwell clock flushed on navigation/submit, section chaining.
// MERIDIAN chrome: glass top bar, token navigator, terracotta low-time.
// ---------------------------------------------------------------------------

function TakingScreen({
  exam,
  subjectNames,
  onAbandon,
}: {
  exam: FullExam;
  subjectNames: Map<Id<"subjects">, string>;
  onAbandon: () => void;
}) {
  const { t } = useTranslation(["mockExam", "common"]);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [flagged, setFlagged] = useState<boolean[]>([]);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [sectionStartedAt, setSectionStartedAt] = useState<number | null>(null);
  const [submittingSection, setSubmittingSection] = useState(false);

  // ── Personal exam clock: per-question time capture ──
  // Dwell time is accumulated per question as the student navigates. The
  // flush-on-navigation pattern means only the CURRENT question's open
  // dwell is pending at any instant; it is flushed on submit. Times are a
  // practice aid — rough by nature (tab switches etc. are not paused),
  // which the results screen says plainly.
  const timeMsRef = useRef<number[]>([]);
  const qEnterRef = useRef<number>(Date.now());
  const qPrevIdxRef = useRef<number>(0);

  const submitSectionAnswers = useMutation(api.mockExam.submitSectionAnswers);
  const completeSection = useMutation(api.mockExam.completeSection);
  const completeMockExam = useMutation(api.mockExam.completeMockExam);

  const currentSection = exam.sections[sectionIndex];
  const questions = currentSection?.questions ?? [];
  const isLastSection = sectionIndex === exam.sections.length - 1;

  // Formatted countdown — declared BEFORE any early return so the hook
  // order is stable across renders (the original computed this below the
  // early exits; behavior is identical, hook hygiene is better).
  const formattedRemaining = useMemo(() => {
    const m = Math.floor(remainingSeconds / 60);
    const s = remainingSeconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }, [remainingSeconds]);

  // Initialize per-section state when the section changes.
  useEffect(() => {
    if (!currentSection) return;
    setQuestionIndex(0);
    setAnswers([...currentSection.answers]);
    setFlagged([...currentSection.flagged]);
    setRemainingSeconds(currentSection.timeAllottedSeconds - currentSection.timeSpentSeconds);
    setSectionStartedAt(Date.now());
    // Reset the exam clock for this section.
    timeMsRef.current = new Array(currentSection.questions.length).fill(0);
    qEnterRef.current = Date.now();
    qPrevIdxRef.current = 0;
  }, [sectionIndex, currentSection?._id]);

  // Flush dwell time into the clock whenever the student moves between
  // questions. (Runs after the init effect above on section switches; the
  // stray sub-millisecond delta it can add to index 0 is noise.)
  useEffect(() => {
    const prev = qPrevIdxRef.current;
    if (prev === questionIndex) return;
    const now = Date.now();
    if (prev >= 0 && prev < timeMsRef.current.length) {
      timeMsRef.current[prev] = (timeMsRef.current[prev] ?? 0) + (now - qEnterRef.current);
    }
    qEnterRef.current = now;
    qPrevIdxRef.current = questionIndex;
  }, [questionIndex, currentSection?._id]);

  // Countdown ticker
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (!currentSection || currentSection.status === "completed") return;
    tickRef.current = setInterval(() => {
      setRemainingSeconds((r) => {
        if (r <= 1) {
          void handleSubmitSection(true);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionIndex, currentSection?._id]);

  // Auto-save every 30 seconds
  const lastSaveRef = useRef<number>(0);
  useEffect(() => {
    if (!currentSection) return;
    const saveInterval = setInterval(() => {
      void autoSave();
    }, 30 * 1000);
    return () => clearInterval(saveInterval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSection?._id, answers, flagged]);

  const autoSave = async () => {
    if (!currentSection || submittingSection) return;
    const now = Date.now();
    if (now - lastSaveRef.current < 5000) return;
    lastSaveRef.current = now;
    const elapsed = currentSection.timeSpentSeconds + Math.floor((now - (sectionStartedAt ?? now)) / 1000);
    try {
      await submitSectionAnswers({
        sectionId: currentSection._id,
        answers,
        flagged,
        timeSpentSeconds: elapsed,
      });
    } catch {
      // silent
    }
  };

  const handleSubmitSection = async (autoSubmitted: boolean = false) => {
    if (!currentSection || submittingSection) return;
    if (tickRef.current) clearInterval(tickRef.current);
    setSubmittingSection(true);
    const elapsed =
      currentSection.timeSpentSeconds +
      Math.floor((Date.now() - (sectionStartedAt ?? Date.now())) / 1000);
    // Flush the current question's open dwell before shipping the clock.
    const flushNow = Date.now();
    const cur = qPrevIdxRef.current;
    if (cur >= 0 && cur < timeMsRef.current.length) {
      timeMsRef.current[cur] = (timeMsRef.current[cur] ?? 0) + (flushNow - qEnterRef.current);
      qEnterRef.current = flushNow;
    }
    const timeMs =
      timeMsRef.current.length === (currentSection.questions.length ?? 0) &&
      timeMsRef.current.some((ms) => ms > 0)
        ? timeMsRef.current.slice()
        : undefined;
    try {
      await completeSection({
        sectionId: currentSection._id,
        answers,
        flagged,
        timeSpentSeconds: Math.min(elapsed, currentSection.timeAllottedSeconds),
        ...(timeMs ? { timeMs } : {}),
      });
      if (autoSubmitted) {
        toast.info(
          t("mockExam:timeUpToast", {
            defaultValue: "Time's up — {{section}} submitted.",
            section: subjectNames.get(currentSection.subjectId) ?? "Section",
          }),
        );
      }
      if (isLastSection) {
        await completeMockExam({ mockExamId: exam._id });
        toast.success(t("mockExam:completeToast", { defaultValue: "Mock exam complete! Loading your results…" }));
      } else {
        setSectionIndex((i) => i + 1);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit section.");
    } finally {
      setSubmittingSection(false);
    }
  };

  if (!currentSection) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-6 py-16">
        <div className="flex size-16 items-center justify-center rounded-2xl border border-rose-400/25 bg-rose-400/[0.05]">
          <AlertTriangle className="size-7 text-rose-600 dark:text-rose-300" aria-hidden />
        </div>
        <div className="max-w-md text-center">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-rose-600 dark:text-rose-300">
            {t("mockExam:noQuestionsEyebrow", { defaultValue: "// no questions loaded" })}
          </p>
          <h3 className="type-h3 mt-3 font-extrabold tracking-tight">
            {t("mockExam:noQuestionsTitle", { defaultValue: "This section has no questions" })}
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("mockExam:noQuestionsBody", {
              defaultValue:
                "The AI generated this section but the question data couldn't be parsed. This usually happens when the AI model returned malformed JSON. Try regenerating the exam, or skip this section.",
            })}
          </p>
        </div>
        <div className="flex gap-2">
          {!isLastSection && (
            <Button
              variant="outline"
              onClick={() => setSectionIndex((i) => i + 1)}
              className="cursor-pointer gap-2"
            >
              {t("mockExam:skipToNext", { defaultValue: "Skip to next section" })}
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          )}
          <Button
            onClick={() => void onAbandon()}
            variant="ghost"
            className="cursor-pointer text-muted-foreground"
          >
            {t("mockExam:exitExam", { defaultValue: "Exit exam" })}
          </Button>
        </div>
      </div>
    );
  }

  const isLowTime = remainingSeconds <= 60;
  const currentQuestion = questions[questionIndex];
  const answeredCount = answers.filter((a) => a >= 0).length;
  const flaggedCount = flagged.filter(Boolean).length;
  const progressPct = Math.round((answeredCount / questions.length) * 100);

  return (
    <div className="flex flex-col gap-4">
      {/* ── Top bar ── */}
      <div
        className={cn(
          "glass-panel flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4",
          isLowTime && "border-rose-400/45 bg-rose-400/[0.08]",
        )}
      >
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-amber-400/12 text-amber-700 dark:text-amber-300">
            <GraduationCap className="size-5" aria-hidden />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-foreground">
              {t("mockExam:sectionOf", {
                defaultValue: "Section {{current}} of {{total}}",
                current: sectionIndex + 1,
                total: exam.sections.length,
              })}{" "}
              · {subjectNames.get(currentSection.subjectId) ?? "Subject"}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("mockExam:streamOf", {
                defaultValue: "Mock exam · {{stream}} stream",
                stream:
                  exam.stream === "natural"
                    ? t("mockExam:naturalWord", { defaultValue: "Natural" })
                    : t("mockExam:socialWord", { defaultValue: "Social" }),
              })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-base font-bold tabular-nums",
              isLowTime ? "bg-rose-500/20 text-rose-600 dark:text-rose-300" : "bg-muted text-foreground",
            )}
          >
            <Timer className={cn("size-4", isLowTime && "animate-pulse")} aria-hidden />
            {formattedRemaining}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (confirm(t("mockExam:abandonConfirm", {
                defaultValue:
                  "Abandon this mock exam? Your progress on this section will be lost.",
              }))) {
                void onAbandon();
              }
            }}
            className="cursor-pointer text-muted-foreground hover:text-rose-500 dark:hover:text-rose-300"
          >
            <X className="size-4" aria-hidden /> {t("mockExam:abandon", { defaultValue: "Abandon" })}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleSubmitSection(false)}
            disabled={submittingSection}
            className="cursor-pointer gap-2 border-emerald-400/35 bg-emerald-400/10 text-emerald-700 hover:bg-emerald-400/20 dark:text-emerald-200"
          >
            {submittingSection ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden />
            )}
            {isLastSection
              ? t("mockExam:finishExam", { defaultValue: "Finish exam" })
              : t("mockExam:submitSection", { defaultValue: "Submit section" })}
          </Button>
        </div>
      </div>

      {/* ── Body: question navigator + question ── */}
      <div className="relative flex min-h-[60vh] flex-1 gap-4">
        {/* Question navigator sidebar */}
        <aside className="glass-panel hidden w-72 shrink-0 flex-col gap-4 rounded-2xl p-4 md:flex">
          <div className="flex items-center justify-between">
            <p className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {t("mockExam:questionsLabel", { defaultValue: "Questions" })}
            </p>
            <span className="font-mono text-[11px] text-muted-foreground">
              {answeredCount}/{questions.length}
            </span>
          </div>
          {/* Progress bar */}
          <ProgressBar value={progressPct} tone="gold" />
          <div className="grid grid-cols-6 gap-1.5 overflow-y-auto" style={{ maxHeight: "calc(100vh - 24rem)" }}>
            {questions.map((_, i) => {
              const answered = answers[i] !== undefined && answers[i] >= 0;
              const isFlagged = flagged[i];
              const isCurrent = i === questionIndex;
              return (
                <button
                  key={i}
                  onClick={() => setQuestionIndex(i)}
                  className={cn(
                    "relative flex size-9 cursor-pointer items-center justify-center rounded-lg text-xs font-bold transition-all",
                    isCurrent
                      ? "bg-amber-400 text-amber-950"
                      : answered
                        ? "bg-emerald-400/20 text-emerald-700 hover:bg-emerald-400/30 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground hover:bg-accent",
                  )}
                >
                  {i + 1}
                  {isFlagged && (
                    <Flag
                      className="absolute -top-0.5 -right-0.5 size-2.5 text-amber-500 fill-amber-400 dark:text-amber-300"
                      aria-hidden
                    />
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-emerald-400/30" aria-hidden />{" "}
              {t("mockExam:answeredLegend", { defaultValue: "Answered" })} ({answeredCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-amber-400 fill-amber-400" aria-hidden />{" "}
              {t("mockExam:flaggedLegend", { defaultValue: "Flagged" })} ({flaggedCount})
            </div>
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-muted" aria-hidden />{" "}
              {t("mockExam:unansweredLegend", { defaultValue: "Unanswered" })} ({questions.length - answeredCount})
            </div>
          </div>
        </aside>

        {/* Question content */}
        <main className="glass-panel flex-1 rounded-2xl p-6 sm:p-8">
          <div className="mx-auto max-w-3xl">
            {/* Question number + flag toggle */}
            <div className="flex items-center justify-between">
              <p className="font-mono text-sm text-muted-foreground">
                {t("mockExam:questionOf", {
                  defaultValue: "Question {{current}} of {{total}}",
                  current: questionIndex + 1,
                  total: questions.length,
                })}
              </p>
              <button
                onClick={() =>
                  setFlagged((f) => f.map((v, i) => (i === questionIndex ? !v : v)))
                }
                className="group flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:border-amber-400/35 hover:text-amber-700 dark:hover:text-amber-300"
              >
                {flagged[questionIndex] ? (
                  <>
                    <Flag className="size-4 text-amber-500 fill-amber-400 dark:text-amber-300" aria-hidden />
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      {t("mockExam:flagged", { defaultValue: "Flagged" })}
                    </span>
                  </>
                ) : (
                  <>
                    <FlagOff className="size-4" aria-hidden />
                    <span>{t("mockExam:flagForReview", { defaultValue: "Flag for review" })}</span>
                  </>
                )}
              </button>
            </div>

            {/* Question text */}
            <h2 className="type-h2 mt-6 leading-relaxed text-foreground">
              {currentQuestion?.question}
            </h2>

            {/* Options */}
            <div className="mt-8 flex flex-col gap-3">
              {currentQuestion?.options.map((opt, i) => {
                const selected = answers[questionIndex] === i;
                return (
                  <button
                    key={i}
                    onClick={() =>
                      setAnswers((a) => a.map((v, idx) => (idx === questionIndex ? i : v)))
                    }
                    className={cn(
                      "flex cursor-pointer items-start gap-4 rounded-2xl border p-5 text-left transition-all",
                      selected
                        ? "border-amber-400/45 bg-amber-400/[0.08]"
                        : "border-border bg-card hover:border-border/80 hover:bg-accent/40",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold",
                        selected
                          ? "bg-amber-400 text-amber-950"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="pt-1.5 text-base text-foreground">{opt}</span>
                  </button>
                );
              })}
            </div>

            {/* Footer: prev/next question */}
            <div className="mt-8 flex items-center justify-between border-t border-border pt-6">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setQuestionIndex((i) => Math.max(0, i - 1))}
                disabled={questionIndex === 0}
                className="cursor-pointer gap-1.5"
              >
                <ChevronLeft className="size-4" aria-hidden />{" "}
                {t("mockExam:previousQuestion", { defaultValue: "Previous" })}
              </Button>
              <span className="font-mono text-xs text-muted-foreground">
                {answeredCount} / {questions.length} {t("mockExam:answeredUnit", { defaultValue: "answered" })}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setQuestionIndex((i) => Math.min(questions.length - 1, i + 1))
                }
                disabled={questionIndex === questions.length - 1}
                className="cursor-pointer gap-1.5"
              >
                {t("mockExam:nextQuestion", { defaultValue: "Next" })}{" "}
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Results screen
// ---------------------------------------------------------------------------

function ResultsScreen({
  exam,
  subjectNames,
  history,
  onRetake,
  onExit,
}: {
  exam: FullExam;
  subjectNames: Map<Id<"subjects">, string>;
  history: MockExamHistoryItem[];
  onRetake: () => void;
  onExit: () => void;
}) {
  const { t } = useTranslation(["mockExam", "common"]);
  // Mock intelligence — cross-exam comparison computed server-side from
  // real stored sectionResults (the client can't see previous sittings).
  const insights = useQuery(api.mockExam.getMockInsights, { mockExamId: exam._id });
  // Mistake-ladder state for THIS exam's questions — powers the per-question
  // "in your Mistake Lab" badges in the review below.
  const sourceMistakes = useQuery(api.learning.getMistakesForSource, {
    source: "mock_exam" as const,
    sourceRefId: exam._id,
  });
  const [openReview, setOpenReview] = useState<Id<"mockExamSections"> | null>(null);

  const sectionResults = useMemo(() => {
    return exam.sections
      .filter((s) => s.status === "completed")
      .map((s) => ({
        subjectId: s.subjectId,
        subjectName: subjectNames.get(s.subjectId) ?? "Unknown",
        score: s.score ?? 0,
        correctCount: s.correctCount ?? 0,
        totalQuestions: s.totalQuestions ?? 0,
        timeSpentSeconds: s.timeSpentSeconds,
      }));
  }, [exam, subjectNames]);

  const totalScore = exam.totalScore ?? 0;
  const totalCorrect = sectionResults.reduce((sum, s) => sum + s.correctCount, 0);
  const totalQuestions = sectionResults.reduce((sum, s) => sum + s.totalQuestions, 0);
  const totalTimeSpent = sectionResults.reduce((sum, s) => sum + s.timeSpentSeconds, 0);

  const previousAttempts = history
    .filter((h) => h._id !== exam._id && h.status === "completed" && h.totalScore !== undefined)
    .sort((a, b) => b.startedAt - a.startedAt);
  const lastAttempt = previousAttempts[0];
  const scoreDelta = lastAttempt ? totalScore - (lastAttempt.totalScore ?? 0) : null;

  const tier =
    totalScore >= 85
      ? "excellent"
      : totalScore >= 70
        ? "strong"
        : totalScore >= 50
          ? "ok"
          : "needs_work";

  return (
    <div className="flex flex-col gap-6">
      {/* Hero header — celebratory tone, tier-colored */}
      <div
        className={cn(
          "relative overflow-hidden rounded-3xl border p-6 sm:p-8",
          tier === "excellent" && "border-emerald-400/35 bg-emerald-400/[0.05]",
          tier === "strong" && "border-amber-400/35 bg-amber-400/[0.05]",
          tier === "ok" && "border-teal-400/25 bg-teal-400/[0.04]",
          tier === "needs_work" && "border-rose-400/25 bg-rose-400/[0.04]",
        )}
      >
        <div
          className="pointer-events-none absolute -left-20 -top-24 size-72 rounded-full bg-primary/15 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-24 -right-16 size-72 rounded-full bg-amber-400/10 blur-3xl"
          aria-hidden
        />
        <div className="relative">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-300">
            {t("mockExam:completeEyebrow", { defaultValue: "// mock exam complete" })}
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="hero-display text-3xl sm:text-4xl">
                {tier === "excellent" &&
                  t("mockExam:tierExcellent", { defaultValue: "Outstanding work." })}
                {tier === "strong" &&
                  t("mockExam:tierStrong", { defaultValue: "Solid performance." })}
                {tier === "ok" && t("mockExam:tierOk", { defaultValue: "Good start." })}
                {tier === "needs_work" &&
                  t("mockExam:tierNeedsWork", { defaultValue: "Keep going." })}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {new Date(exam.startedAt).toLocaleDateString(undefined, {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}{" "}
                ·{" "}
                {exam.stream === "natural"
                  ? t("mockExam:naturalWord", { defaultValue: "Natural" })
                  : t("mockExam:socialWord", { defaultValue: "Social" })}{" "}
                {t("mockExam:streamWord", { defaultValue: "stream" })} ·{" "}
                {Math.floor(totalTimeSpent / 60)} {t("mockExam:minTotal", { defaultValue: "min total" })}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                {t("mockExam:overallScore", { defaultValue: "Overall score" })}
              </p>
              <p className="text-6xl font-extrabold text-gradient tabular-nums sm:text-7xl">
                {totalScore}%
              </p>
              {scoreDelta !== null && (
                <p
                  className={cn(
                    "mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                    scoreDelta > 0
                      ? "bg-emerald-400/15 text-emerald-700 dark:text-emerald-300"
                      : scoreDelta < 0
                        ? "bg-rose-400/15 text-rose-700 dark:text-rose-300"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {scoreDelta > 0 && <TrendingUp className="size-3.5" aria-hidden />}
                  {scoreDelta > 0 &&
                    t("mockExam:deltaUp", {
                      defaultValue: "+{{delta}}% vs your last mock",
                      delta: scoreDelta,
                    })}
                  {scoreDelta < 0 &&
                    t("mockExam:deltaDown", {
                      defaultValue: "{{delta}}% vs your last mock",
                      delta: scoreDelta,
                    })}
                  {scoreDelta === 0 &&
                    t("mockExam:deltaFlat", { defaultValue: "Same as your last mock" })}
                </p>
              )}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-3">
            <StatChip
              icon={<CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-300" aria-hidden />}
              label={t("mockExam:correctLabel", { defaultValue: "Correct" })}
              value={`${totalCorrect}/${totalQuestions}`}
            />
            <StatChip
              icon={<Clock className="size-4 text-amber-700 dark:text-amber-300" aria-hidden />}
              label={t("mockExam:timeSpentLabel", { defaultValue: "Time spent" })}
              value={`${Math.floor(totalTimeSpent / 60)} min`}
            />
            <StatChip
              icon={<TrendingUp className="size-4 text-primary" aria-hidden />}
              label={t("mockExam:sectionsDoneLabel", { defaultValue: "Sections done" })}
              value={`${sectionResults.length}/${exam.sections.length}`}
            />
          </div>
        </div>
      </div>

      {/* Per-subject breakdown */}
      <SectionCard
        title={t("mockExam:perSubject", { defaultValue: "Per-subject breakdown" })}
        bodyClassName="p-4 sm:p-6"
      >
        <div className="flex flex-col gap-3">
          {sectionResults.map((s) => (
            <SubjectRow
              key={s.subjectId}
              name={s.subjectName}
              score={s.score}
              correct={s.correctCount}
              total={s.totalQuestions}
              timeSpent={s.timeSpentSeconds}
            />
          ))}
        </div>
      </SectionCard>

      {/* Mock intelligence — what THIS sitting says, compared honestly with
          the previous one, plus where its misses now live. */}
      <MockIntelligenceCard
        insights={insights ?? null}
        insightsLoading={insights === undefined}
        mistakes={sourceMistakes ?? null}
        mistakesLoading={sourceMistakes === undefined}
      />

      {/* Personal exam clock — pace from the ms actually spent per question. */}
      <PaceCard exam={exam} subjectNames={subjectNames} />

      {/* Review the questions — the sitting talks back. Completed sections
          re-open with your pick vs the stored key, the explanation, your
          per-question time, and where each miss lives now. */}
      {exam.sections.some((s) => s.status === "completed") && (
        <SectionCard
          title={t("mockExam:reviewTitle", { defaultValue: "Review the questions" })}
          actions={
            <p className="text-xs text-muted-foreground/60">
              {t("mockExam:reviewHint", {
                defaultValue: "your answer vs the section's stored answer key",
              })}
            </p>
          }
          bodyClassName="p-4 sm:p-6"
        >
          <div className="flex flex-col gap-2.5">
            {exam.sections
              .filter((s) => s.status === "completed" && s.questions.length > 0)
              .map((s) => {
                const open = openReview === s._id;
                const missed = s.questions.reduce(
                  (n, q, i) => n + (s.answers[i] !== q.correctIndex ? 1 : 0),
                  0,
                );
                return (
                  <div
                    key={s._id}
                    className="overflow-hidden rounded-xl border border-border bg-card/40"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenReview(open ? null : s._id)}
                      aria-expanded={open}
                      className="flex w-full cursor-pointer items-center gap-3 p-4 text-left transition-colors hover:bg-accent/40"
                    >
                      <RotateCcw
                        className="size-4 shrink-0 text-amber-700 dark:text-amber-300"
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {subjectNames.get(s.subjectId) ?? "Section"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t("mockExam:reviewMeta", {
                            defaultValue:
                              "{{questions}} questions · {{missed}} to look at again",
                            questions: s.questions.length,
                            missed,
                          })}
                        </p>
                      </div>
                      <ChevronDown
                        className={cn(
                          "size-4 shrink-0 text-muted-foreground transition-transform",
                          open && "rotate-180",
                        )}
                        aria-hidden
                      />
                    </button>
                    {open && (
                      <div className="flex flex-col gap-3 border-t border-border p-4">
                        {s.questions.map((q, i) => (
                          <QuestionReviewRow
                            key={`${s._id}:${i}`}
                            index={i}
                            question={q}
                            picked={s.answers[i]}
                            flagged={s.flagged[i] ?? false}
                            timeMs={s.timeMs?.[i]}
                            mistake={
                              sourceMistakes?.find((m) => m.questionKey === `q${i}`) ?? null
                            }
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </SectionCard>
      )}

      {/* Previous attempts table */}
      {previousAttempts.length > 0 && (
        <SectionCard
          title={t("mockExam:progressOverTime", { defaultValue: "Progress over time" })}
          bodyClassName="p-4 sm:p-6"
        >
          <div className="flex flex-col gap-2.5">
            {previousAttempts.slice(0, 5).map((h) => (
              <div
                key={h._id}
                className="flex items-center justify-between rounded-xl border border-border bg-card/40 p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-amber-400/12 text-amber-700 dark:text-amber-300">
                    <Trophy className="size-5" aria-hidden />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {new Date(h.startedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}{" "}
                      ·{" "}
                      {h.stream === "natural"
                        ? t("mockExam:naturalWord", { defaultValue: "Natural" })
                        : t("mockExam:socialWord", { defaultValue: "Social" })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {h.totalScore}% {t("mockExam:overall", { defaultValue: "overall" })}
                    </p>
                  </div>
                </div>
                <Link
                  to="/mock-exam"
                  onClick={() => window.scrollTo({ top: 0 })}
                  className="text-xs text-primary hover:underline"
                >
                  {t("mockExam:view", { defaultValue: "View" })}
                </Link>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onExit} className="cursor-pointer gap-2">
          <ArrowLeft className="size-4" aria-hidden />{" "}
          {t("mockExam:backToDashboard", { defaultValue: "Back to dashboard" })}
        </Button>
        <Button onClick={onRetake} className="cta-signature cursor-pointer gap-2 rounded-full">
          <Sparkles className="size-4" aria-hidden />{" "}
          {t("mockExam:takeAnother", { defaultValue: "Take another mock exam" })}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mock intelligence — cross-sitting deltas + where this exam's misses live
// ---------------------------------------------------------------------------

type SourceMistakeBadge = {
  questionKey: string;
  status: "open" | "mastered" | "dismissed";
  due: boolean;
};

function MockIntelligenceCard({
  insights,
  insightsLoading,
  mistakes,
  mistakesLoading,
}: {
  insights: MockInsights | null;
  insightsLoading: boolean;
  mistakes: SourceMistakeBadge[] | null;
  mistakesLoading: boolean;
}) {
  const { t } = useTranslation(["mockExam", "common"]);
  if (insightsLoading) {
    return <SkeletonLine className="h-40 w-full rounded-2xl" />;
  }
  if (!insights) return null;

  const openMistakes = mistakes?.filter((m) => m.status === "open") ?? [];
  const dueMistakes = openMistakes.filter((m) => m.due);
  const masteredCount = mistakes?.filter((m) => m.status === "mastered").length ?? 0;

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-1.5">
          <BarChart3 className="size-3.5 text-amber-700 dark:text-amber-300" aria-hidden />{" "}
          {t("mockExam:intelligenceTitle", { defaultValue: "Mock intelligence" })}
        </span>
      }
      actions={
        <p className="text-xs text-muted-foreground/60">
          {t("mockExam:intelligenceHint", {
            defaultValue: "from your real sittings — observed, never predicted",
          })}
        </p>
      }
      bodyClassName="p-4 sm:p-6"
    >
      {insights.hasPrevious ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            {insights.improvedCount > 0 && (
              <>
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                  {t("mockExam:improvedCount", {
                    defaultValue: "{{count}} subject{{plural}} improved",
                    count: insights.improvedCount,
                    plural: insights.improvedCount === 1 ? "" : "s",
                  })}
                </span>
                {insights.declinedCount > 0 ? " · " : ""}
              </>
            )}
            {insights.declinedCount > 0 && (
              <span className="font-semibold text-rose-700 dark:text-rose-300">
                {t("mockExam:slippedCount", {
                  defaultValue: "{{count}} slipped",
                  count: insights.declinedCount,
                })}
              </span>
            )}
            {insights.improvedCount === 0 && insights.declinedCount === 0 && (
              <span>
                {t("mockExam:heldSteady", {
                  defaultValue: "Subject scores held steady vs your last sitting",
                })}
              </span>
            )}
            {insights.totalDelta !== null && insights.totalDelta !== 0 && (
              <span className="text-foreground/80">
                {" "}
                — {t("mockExam:overallDelta", {
                  defaultValue: "overall {{delta}}%",
                  delta: insights.totalDelta > 0 ? `+${insights.totalDelta}` : insights.totalDelta,
                })}
              </span>
            )}
            .
          </p>

          <div className="mt-4 flex flex-col gap-2">
            {insights.subjectDeltas.map((d) => (
              <div
                key={d.subjectName}
                className="flex items-center gap-3 rounded-xl border border-border bg-card/40 px-4 py-2.5"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                  {d.subjectName}
                </span>
                {d.prevScore !== null && (
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {d.prevScore}%
                  </span>
                )}
                <span className="font-mono text-sm font-bold text-foreground tabular-nums">
                  {d.score}%
                </span>
                {d.delta === null ? (
                  <span className="w-16 text-right font-mono text-[11px] text-muted-foreground/60">
                    {t("mockExam:newWord", { defaultValue: "new" })}
                  </span>
                ) : (
                  <span
                    className={cn(
                      "inline-flex w-16 items-center justify-end gap-1 font-mono text-xs font-bold tabular-nums",
                      d.delta > 0
                        ? "text-emerald-600 dark:text-emerald-300"
                        : d.delta < 0
                          ? "text-rose-600 dark:text-rose-300"
                          : "text-muted-foreground",
                    )}
                  >
                    {d.delta > 0 ? (
                      <TrendingUp className="size-3.5" aria-hidden />
                    ) : d.delta < 0 ? (
                      <TrendingDown className="size-3.5" aria-hidden />
                    ) : null}
                    {d.delta > 0 ? `+${d.delta}` : d.delta === 0 ? "±0" : d.delta}
                  </span>
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          {t("mockExam:firstSitting", {
            defaultValue:
              "First sitting recorded. From your next mock, subject-level movement shows here — the honest version of progress tracking.",
          })}
        </p>
      )}

      {/* Where the misses went + the weakest subject — the loop's exits. */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!mistakesLoading && openMistakes.length > 0 && (
          <Link
            to="/mistakes"
            className="interactive-press inline-flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/[0.08] px-4 py-2.5 text-sm font-bold text-amber-800 transition hover:bg-amber-400/15 dark:text-amber-200"
          >
            <FlaskConical className="size-4" aria-hidden />
            {t("mockExam:missesInLab", {
              defaultValue: "{{count}} miss{{plural}} in your Mistake Lab",
              count: openMistakes.length,
              plural: openMistakes.length === 1 ? "" : "es",
            })}
            {dueMistakes.length > 0
              ? ` · ${t("mockExam:dueNow", { defaultValue: "{{count}} due now", count: dueMistakes.length })}`
              : ""}
          </Link>
        )}
        {!mistakesLoading && openMistakes.length === 0 && mistakes !== null && (
          <span className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.07] px-4 py-2.5 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="size-4" aria-hidden />
            {t("mockExam:noMissesOpen", {
              defaultValue: "No misses left open from this sitting{{retired}}",
              retired:
                masteredCount > 0
                  ? ` · ${t("mockExam:retiredCount", { defaultValue: "{{count}} retired", count: masteredCount })}`
                  : "",
            })}
          </span>
        )}
        {insights.weakest && insights.weakest.score < 70 && (
          <Link
            to="/exam-prep?tab=practice"
            className="interactive-press inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition hover:border-amber-400/35 hover:text-amber-800 dark:hover:text-amber-200"
          >
            <Target className="size-4" aria-hidden />
            {t("mockExam:trainWeakest", {
              defaultValue: "Train {{subject}} ({{score}}%)",
              subject: insights.weakest.subjectName,
              score: insights.weakest.score,
            })}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// Personal exam clock — pace view from per-question ms
// ---------------------------------------------------------------------------

function PaceCard({
  exam,
  subjectNames,
}: {
  exam: FullExam;
  subjectNames: Map<Id<"subjects">, string>;
}) {
  const { t } = useTranslation(["mockExam", "common"]);
  const { items, stats } = useMemo(() => {
    const items: { label: string; ms: number | undefined }[] = [];
    let allotted = 0;
    let questionCount = 0;
    for (const s of exam.sections) {
      if (s.status !== "completed") continue;
      const name = subjectNames.get(s.subjectId) ?? "Section";
      s.questions.forEach((_, qIdx) => {
        const ms = s.timeMs?.[qIdx];
        items.push({ label: `${name} · Q${qIdx + 1}`, ms: ms && ms > 0 ? ms : undefined });
      });
      allotted += s.timeAllottedSeconds;
      questionCount += s.totalQuestions ?? 0;
    }
    return {
      items,
      stats: computePaceStats(items.map((i) => i.ms), paceBudgetMs(allotted, questionCount)),
    };
  }, [exam, subjectNames]);

  if (!stats.hasSignal) return null;

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-1.5">
          <Timer className="size-3.5 text-amber-700 dark:text-amber-300" aria-hidden />{" "}
          {t("mockExam:paceTitle", { defaultValue: "Your exam clock" })}
        </span>
      }
      actions={
        <p className="text-xs text-muted-foreground/60">
          {t("mockExam:paceHint", {
            defaultValue: "your pace from this sitting — a practice aid, not an official allocation",
          })}
        </p>
      }
      bodyClassName="p-4 sm:p-6"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card/40 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
            {t("mockExam:medianQuestion", { defaultValue: "Median per question" })}
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
            {stats.medianMs !== null ? formatDurationMs(stats.medianMs) : "—"}
          </p>
        </div>
        {stats.budgetMsPerQuestion !== null && (
          <div className="rounded-xl border border-border bg-card/40 p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              {t("mockExam:sittingBudget", { defaultValue: "Sitting budget" })}
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
              {formatDurationMs(stats.budgetMsPerQuestion)}
            </p>
          </div>
        )}
        <div className="rounded-xl border border-border bg-card/40 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
            {t("mockExam:overBudget", { defaultValue: "Over budget" })}
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-xl font-bold tabular-nums",
              stats.budgetMsPerQuestion !== null && stats.overBudgetShare > 0.25
                ? "text-rose-600 dark:text-rose-300"
                : "text-foreground",
            )}
          >
            {stats.budgetMsPerQuestion !== null
              ? `${Math.round(stats.overBudgetShare * 100)}%`
              : "—"}
          </p>
        </div>
      </div>

      {stats.slowest.length > 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          {t("mockExam:slowestLead", { defaultValue: "Slowest questions:" })}{" "}
          {stats.slowest.map((s, i) => (
            <span key={s.index}>
              {i > 0 && ", "}
              <span className="font-semibold text-foreground/90">
                {items[s.index]?.label ?? `Q${s.index + 1}`}
              </span>{" "}
              ({formatDurationMs(s.ms)})
            </span>
          ))}
          .{" "}
          {t("mockExam:slowestTail", {
            defaultValue: "Long dwells are worth a second look — or a flagged guess.",
          })}
        </p>
      )}
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// One reviewed question inside a completed section
// ---------------------------------------------------------------------------

function QuestionReviewRow({
  index,
  question,
  picked,
  flagged,
  timeMs,
  mistake,
}: {
  index: number;
  question: VisibleQuestion;
  picked: number; // -1 = unanswered
  flagged: boolean;
  timeMs?: number;
  mistake: SourceMistakeBadge | null;
}) {
  const { t } = useTranslation(["mockExam", "common"]);
  const correct = picked === question.correctIndex;
  const answered = picked >= 0;
  return (
    <div className="rounded-xl border border-border bg-card/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs font-bold text-muted-foreground">Q{index + 1}</span>
        {answered ? (
          correct ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3" aria-hidden />{" "}
              {t("mockExam:correctWord", { defaultValue: "correct" })}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-400/15 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
              <X className="size-3" aria-hidden /> {t("mockExam:missedWord", { defaultValue: "missed" })}
            </span>
          )
        ) : (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            {t("mockExam:unansweredWord", { defaultValue: "unanswered" })}
          </span>
        )}
        {typeof timeMs === "number" && timeMs > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
            <Timer className="size-3" aria-hidden /> {formatDurationMs(timeMs)}
          </span>
        )}
        {flagged && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            <Flag className="size-3" aria-hidden /> {t("mockExam:flaggedWord", { defaultValue: "flagged" })}
          </span>
        )}
        {mistake && mistake.status !== "dismissed" && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
              mistake.status === "mastered"
                ? "bg-emerald-400/10 text-emerald-700/90 dark:text-emerald-300/90"
                : mistake.due
                  ? "bg-amber-400/15 text-amber-700 dark:text-amber-300"
                  : "bg-muted text-muted-foreground",
            )}
          >
            <FlaskConical className="size-3" aria-hidden />
            {mistake.status === "mastered"
              ? t("mockExam:mistakeRetired", { defaultValue: "retired in Mistake Lab" })
              : mistake.due
                ? t("mockExam:mistakeDue", { defaultValue: "in Mistake Lab · due now" })
                : t("mockExam:mistakeInLab", { defaultValue: "in Mistake Lab" })}
          </span>
        )}
      </div>

      <AiText
        text={question.question}
        className="mt-2.5 text-sm font-semibold leading-relaxed text-foreground"
      />

      <div className="mt-2 flex flex-col gap-1.5">
        {question.options.map((opt, oi) => {
          const isPicked = picked === oi;
          const isKey = question.correctIndex === oi;
          return (
            <div
              key={oi}
              className={cn(
                "flex items-start gap-2.5 rounded-lg border px-3 py-2 text-sm",
                isKey
                  ? "border-emerald-400/45 bg-emerald-400/[0.08] text-emerald-900 dark:text-emerald-100"
                  : isPicked
                    ? "border-rose-400/45 bg-rose-400/[0.08] text-rose-900 dark:text-rose-100"
                    : "border-border/60 bg-card text-muted-foreground",
              )}
            >
              <span className="pt-0.5 font-mono text-xs font-bold">
                {String.fromCharCode(65 + oi)}
              </span>
              <span className="min-w-0 flex-1">
                <AiText text={opt} as="span" />
              </span>
              {isKey && (
                <span className="shrink-0 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                  {t("mockExam:answerKey", { defaultValue: "answer key" })}
                </span>
              )}
              {isPicked && !isKey && (
                <span className="shrink-0 text-[11px] font-bold text-rose-600 dark:text-rose-300">
                  {t("mockExam:yourPick", { defaultValue: "your pick" })}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {question.explanation && (
        <AiText
          text={question.explanation}
          className="mt-2.5 border-l-2 border-amber-400/30 pl-3 text-sm leading-relaxed text-muted-foreground"
        />
      )}
    </div>
  );
}

function StatChip({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card/40 p-4">
      <div className="flex size-10 items-center justify-center rounded-xl bg-muted">{icon}</div>
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          {label}
        </p>
        <p className="font-mono text-lg font-bold text-foreground">{value}</p>
      </div>
    </div>
  );
}

function SubjectRow({
  name,
  score,
  correct,
  total,
  timeSpent,
}: {
  name: string;
  score: number;
  correct: number;
  total: number;
  timeSpent: number;
}) {
  const tone =
    score >= 85 ? "emerald" : score >= 70 ? "amber" : score >= 50 ? "primary" : "rose";
  return (
    <div className="flex items-center gap-4 rounded-xl border border-border bg-card/40 p-4">
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold text-foreground">{name}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {correct} / {total} correct · {Math.floor(timeSpent / 60)} min
        </p>
      </div>
      {/* Score bar — tone mapping preserved from the original engine */}
      <div className="hidden flex-1 sm:block">
        <div className="relative h-2.5 overflow-hidden rounded-full bg-muted">
          <motion.div
            className={cn(
              "absolute inset-y-0 left-0 rounded-full",
              tone === "emerald" && "bg-emerald-400",
              tone === "amber" && "bg-amber-400",
              tone === "primary" && "bg-primary",
              tone === "rose" && "bg-rose-400",
            )}
            initial={{ width: 0 }}
            animate={{ width: `${score}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          />
        </div>
      </div>
      <div className="text-right">
        <p
          className={cn(
            "font-mono text-2xl font-bold tabular-nums",
            tone === "emerald" && "text-emerald-600 dark:text-emerald-300",
            tone === "amber" && "text-amber-700 dark:text-amber-300",
            tone === "primary" && "text-primary",
            tone === "rose" && "text-rose-600 dark:text-rose-300",
          )}
        >
          {score}%
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Premium gate overlay
// ---------------------------------------------------------------------------

function PremiumGateOverlay({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation(["mockExam", "common"]);
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="glass-panel mx-auto max-w-md rounded-2xl border-amber-400/30 p-8 text-center">
        <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-amber-400/12 text-amber-600 dark:text-amber-300">
          <Crown className="size-8" aria-hidden />
        </div>
        <h2 className="type-h2 font-extrabold tracking-tight">
          {t("mockExam:premiumTitle", { defaultValue: "Premium feature" })}
        </h2>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {t("mockExam:premiumBody", {
            defaultValue:
              "AI mock exams are a premium feature — they generate ~340 original questions per sitting, which takes real AI compute. Upgrade to unlock unlimited mock exams plus your full score history.",
          })}
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button variant="ghost" onClick={onClose} className="cursor-pointer">
            {t("mockExam:maybeLater", { defaultValue: "Maybe later" })}
          </Button>
          <Button asChild className="cta-signature cursor-pointer gap-2 rounded-full">
            <Link to="/upgrade">
              <Crown className="size-4" aria-hidden />{" "}
              {t("mockExam:upgradeNow", { defaultValue: "Upgrade now" })}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
