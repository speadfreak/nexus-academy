// ═══════════════════════════════════════════════════════════════════════
// MistakePracticeRunner — /mistakes/practice/:mistakeId (Wave 3-b rebuild)
//
// "Practice similar" — a short, focused session that repairs ONE
// misconception with real past-paper questions on the same topic, rebuilt
// on MERIDIAN. This is NOT a quiz engine: every question is pulled from
// the verified digital paper bank, scored SERVER-SIDE against the paper's
// own answer key, and the original mistake's spaced revision moves exactly
// once per session through the same ladder as direct review.
//
// Honesty rules preserved verbatim:
//   • Each question shows WHY it was selected (real data, no vibes).
//   • Provenance is always visible (paper, year, question number, page,
//     official sitting vs practice set, teacher-verified).
//   • Answers arrive only with the submit verdict — the client never
//     holds the key before answering.
//   • No suitable question exists → it says so plainly, with real
//     alternatives. Nothing is fabricated to fill the gap.
//
// Backend contract — IDENTICAL to the old page:
//   query     learning.findSimilarPractice({mistakeId}) → SimilarSelection | null
//   mutation  learning.startMistakePractice({mistakeId}) → {started, resumed, sessionId, status, reason}
//   query     learning.getPracticeQuestions({sessionId}) → sanitized session (NO answer labels)
//   mutation  learning.submitMistakePractice({sessionId, contentId, questionNumber, choice, confidence?})
//             → {duplicate, correct, correctAnswer, explanation, sourcePage, review, sessionComplete}
//   mutation  learning.completeMistakePractice({sessionId})
// Route param: mistakeId — parsed from /mistakes/practice/:mistakeId.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  FlaskConical,
  Lightbulb,
  ListChecks,
  Loader2,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Route, Routes, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { AiText } from "@/components/math";
import { cn } from "@/lib/utils";
import { OfficialChip, PracticeSetChip, VerifiedChip, relTime } from "./mistakes-shared";

type Selection = FunctionReturnType<typeof api.learning.findSimilarPractice>;
type SessionData = NonNullable<FunctionReturnType<typeof api.learning.getPracticeQuestions>>;

type SubmitResult = {
  duplicate: boolean;
  correct: boolean;
  correctAnswer: string;
  explanation: string | null;
  sourcePage: number | null;
  review: { result: "got_it" | "still_unsure"; nextReviewAt: number } | null;
  sessionComplete: boolean;
};

export default function MistakePracticeRunner() {
  // The production router mounts this component under
  // /mistakes/practice/:mistakeId; the rebuild harness mounts every page on
  // a catch-all path, so useParams alone is empty there. An inner <Routes>
  // parses the param in BOTH worlds without touching the app router.
  return (
    <Routes>
      <Route path="/mistakes/practice/:mistakeId" element={<PracticeSession />} />
      <Route path="*" element={<PracticeSession />} />
    </Routes>
  );
}

function PracticeSession() {
  const { t } = useTranslation("dashboard");
  const { mistakeId } = useParams<{ mistakeId: string }>();
  const navigate = useNavigate();

  const startPractice = useMutation(api.learning.startMistakePractice);
  const completePractice = useMutation(api.learning.completeMistakePractice);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [finished, setFinished] = useState(false);

  const selection = useQuery(
    api.learning.findSimilarPractice,
    mistakeId ? { mistakeId: mistakeId as Id<"mistakes"> } : "skip",
  );
  const session = useQuery(
    api.learning.getPracticeQuestions,
    sessionId ? { sessionId: sessionId as Id<"mistakePracticeSessions"> } : "skip",
  );

  // A resumed session that is already closed jumps straight to the summary.
  useEffect(() => {
    if (session && session.closed) setFinished(true);
  }, [session]);

  const handleStart = async () => {
    if (!mistakeId) return;
    setStarting(true);
    try {
      const res = await startPractice({ mistakeId: mistakeId as Id<"mistakes"> });
      if (res.started && res.sessionId) {
        setFinished(false);
        setSessionId(res.sessionId);
        if (res.resumed) toast.info(t("mistakePractice.toastResumed", { defaultValue: "Picked up where you left off." }));
      } else {
        toast.error(res.reason || t("mistakePractice.toastNoPractice", { defaultValue: "No practice available right now." }));
      }
    } catch {
      toast.error(t("mistakePractice.toastStartError", { defaultValue: "Could not start the practice session. Try again." }));
    } finally {
      setStarting(false);
    }
  };

  const handleExit = () => {
    // Deliberately NOT completed here: an exited session stays resumable,
    // and zero-submission sessions never fabricate a review event.
    navigate("/mistakes");
  };

  // "See summary" — an explicit finish. Applies the session's ONE review
  // event over whatever was submitted (no-op if the last submit already
  // applied it). Exiting without this keeps the session resumable.
  const handleFinished = async () => {
    setFinished(true);
    if (!sessionId) return;
    try {
      await completePractice({ sessionId: sessionId as Id<"mistakePracticeSessions"> });
    } catch {
      // The summary still renders from stored session data.
    }
  };

  const handlePracticeAgain = async () => {
    setSessionId(null);
    setFinished(false);
    await handleStart();
  };

  // Harness quirk: the ?state=empty fixture resolver returns an array for
  // object-valued queries not on its NULL_PATHS list — treat that exactly
  // like null (the real backend returns null / the object only).
  const sel: Selection | null = !selection || Array.isArray(selection) ? null : selection;

  return (
    <DashboardShell>
      <div className="relative mx-auto w-full max-w-[860px]">
        {/* ── Header ─────────────────────────────────────────────────── */}
        <div>
          <button
            type="button"
            onClick={() => navigate("/mistakes")}
            className="interactive-press type-mono inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-primary transition-colors hover:text-amber-300"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <FlaskConical className="size-3.5" aria-hidden /> {"// "}
            {t("mistakePractice.eyebrow", { defaultValue: "mistake lab · practice" })}
          </button>
          <h1 className="hero-display mt-2 text-3xl sm:text-4xl">
            {t("mistakePractice.title", { defaultValue: "Repair the misconception" })}
          </h1>
          <p className="type-body mt-2 max-w-xl text-muted-foreground">
            {t("mistakePractice.lede", {
              defaultValue:
                "A few real questions on the same topic as your mistake — answers from the papers' own keys, never invented.",
            })}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-3">
          {!mistakeId ? (
            // No mistake in the URL (harness direct hit) — say so plainly.
            <div className="glass-panel rounded-2xl p-6 text-center">
              <p className="type-h3 font-semibold">{t("mistakePractice.noMistakeTitle", { defaultValue: "No mistake selected" })}</p>
              <p className="type-caption mx-auto mt-1 max-w-md text-muted-foreground">
                {t("mistakePractice.noMistakeBody", {
                  defaultValue: "Open the Mistake Lab and tap “Practice similar” on the mistake you want to repair.",
                })}
              </p>
              <button
                type="button"
                onClick={() => navigate("/mistakes")}
                className="interactive-press mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary/15 px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-primary/25"
              >
                <ArrowLeft className="size-4" aria-hidden /> {t("mistakePractice.backToLab", { defaultValue: "Back to Mistake Lab" })}
              </button>
            </div>
          ) : !sessionId ? (
            <>
              {selection === undefined ? (
                <div className="glass-panel h-40 animate-pulse rounded-2xl" />
              ) : sel === null ? (
                <div className="glass-panel rounded-2xl p-6 text-center">
                  <p className="type-h3 font-semibold">{t("mistakePractice.signIn", { defaultValue: "Sign in to practice" })}</p>
                </div>
              ) : (
                <>
                  <MistakeContext mistake={sel.mistake} topicLabel={sel.topicLabel} />
                  <PreviewPanel
                    selection={sel}
                    onStart={() => void handleStart()}
                    starting={starting}
                  />
                </>
              )}
            </>
          ) : null}

          {sessionId && session === undefined ? <div className="glass-panel h-64 animate-pulse rounded-2xl" /> : null}

          {sessionId && session === null ? (
            <div className="glass-panel rounded-2xl p-6 text-center">
              <p className="type-h3 font-semibold">{t("mistakePractice.sessionNotFound", { defaultValue: "Session not found" })}</p>
              <p className="type-caption mt-1 text-muted-foreground">
                {t("mistakePractice.sessionNotFoundBody", { defaultValue: "It may belong to another account." })}
              </p>
              <button
                type="button"
                onClick={() => navigate("/mistakes")}
                className="interactive-press mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary/15 px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-primary/25"
              >
                <ArrowLeft className="size-4" aria-hidden /> {t("mistakePractice.backToLab", { defaultValue: "Back to Mistake Lab" })}
              </button>
            </div>
          ) : null}

          {sessionId && session ? (
            finished ? (
              <Summary session={session} onPracticeAgain={() => void handlePracticeAgain()} />
            ) : (
              <Player session={session} onExit={handleExit} onFinished={() => void handleFinished()} />
            )
          ) : null}
        </div>

        <p className="type-caption mt-6 px-1 text-center text-muted-foreground/50">
          {t("mistakePractice.honestyFooter", {
            defaultValue:
              "Every question comes from a real digitized paper. If none matches your mistake's topic, Learnyx says so — it never invents a substitute.",
          })}
        </p>
      </div>
    </DashboardShell>
  );
}

// ── Context card: the mistake being repaired ────────────────────────────

function MistakeContext({
  mistake,
  topicLabel,
}: {
  mistake: NonNullable<Selection>["mistake"];
  topicLabel: string | null;
}) {
  const { t } = useTranslation("dashboard");
  if (!mistake) return null;
  return (
    <section
      aria-label={t("mistakePractice.contextAria", { defaultValue: "The mistake this practice repairs" })}
      className="glass-panel relative overflow-hidden rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="type-mono inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
          <Target className="size-3.5" aria-hidden /> {t("mistakePractice.repairingKicker", { defaultValue: "repairing this mistake" })}
        </span>
        {topicLabel ? (
          <span className="type-caption rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
            {topicLabel}
          </span>
        ) : null}
        <span className="type-caption ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground/70">
          {t("mistakePractice.reviewIn", { defaultValue: "review {{time}}", time: relTime(mistake.nextReviewAt) })}
        </span>
      </div>

      <p className="type-body mt-3 font-semibold leading-6 text-foreground/95">{mistake.questionText}</p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {mistake.studentAnswer ? (
          <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3">
            <p className="type-caption text-[10px] font-bold uppercase tracking-wider text-rose-300/80">
              {t("mistakePractice.yourAnswerThen", { defaultValue: "Your answer then" })}
            </p>
            <p className="type-caption mt-1 text-foreground/85">{mistake.studentAnswer}</p>
          </div>
        ) : null}
        <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3">
          <p className="type-caption text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
            {t("mistakes.correctAnswer", { defaultValue: "Correct answer" })}
          </p>
          <p className="type-caption mt-1 text-foreground/85">{mistake.correctAnswer}</p>
        </div>
      </div>

      {mistake.explanation ? (
        <div className="mt-3 rounded-xl border border-border bg-card p-3">
          <p className="type-caption text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
            {t("mistakes.why", { defaultValue: "Why" })}
          </p>
          <AiText text={mistake.explanation} className="type-caption mt-1 leading-5 text-muted-foreground" />
        </div>
      ) : null}
    </section>
  );
}

// ── Preview: what's available and why ───────────────────────────────────

function PreviewPanel({
  selection,
  onStart,
  starting,
}: {
  selection: NonNullable<Selection>;
  onStart: () => void;
  starting: boolean;
}) {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();

  if (selection.status !== "ok" || selection.candidates.length === 0) {
    return (
      <section className="glass-panel flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-12 text-center">
        <div className="relative">
          <div className="absolute inset-0 rounded-2xl bg-muted-foreground/10 blur-2xl" aria-hidden />
          <div className="relative flex size-14 items-center justify-center rounded-2xl border border-border bg-card">
            <FlaskConical className="size-7 text-muted-foreground" aria-hidden />
          </div>
        </div>
        <div>
          <p className="type-h3 font-semibold">
            {selection.status === "mistake_dismissed"
              ? t("mistakePractice.statusDismissed", { defaultValue: "This mistake was dismissed" })
              : selection.status === "no_topic"
                ? t("mistakePractice.statusNoTopic", { defaultValue: "No topic to match on" })
                : t("mistakePractice.statusNoMatch", { defaultValue: "No verified practice questions yet" })}
          </p>
          <p className="type-caption mx-auto mt-1 max-w-lg text-muted-foreground">{selection.reason}</p>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {selection.mistake?.contentId ? (
            <button
              type="button"
              onClick={() => navigate(`/read/${selection.mistake!.contentId}`)}
              className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              <BookOpen className="size-4" aria-hidden /> {t("mistakePractice.openSourcePaper", { defaultValue: "Open the source paper" })}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => navigate("/exam-prep?tab=practice")}
            className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary/15 px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-primary/25"
          >
            {t("mistakePractice.practiceSubject", { defaultValue: "Practice the subject" })}{" "}
            <ArrowRight className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => navigate("/mistakes")}
            className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden /> {t("mistakePractice.backToLab", { defaultValue: "Back to Mistake Lab" })}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="glass-panel rounded-2xl p-4 sm:p-5" aria-label={t("mistakePractice.previewAria", { defaultValue: "Practice selection" })}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="type-mono inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
          <ListChecks className="size-3.5" aria-hidden />
          {t("mistakePractice.questionsReady", {
            defaultValue: "{{count}} question(s) ready",
            count: selection.candidates.length,
          })}
        </span>
        <span className="type-caption rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
          {selection.matchedBy === "topic_text"
            ? t("mistakePractice.matchedTopicText", { defaultValue: "matched on the printed topic" })
            : t("mistakePractice.matchedCurriculum", { defaultValue: "same curriculum topic" })}
        </span>
      </div>
      <p className="type-caption mt-2 leading-5 text-muted-foreground">{selection.reason}</p>

      <ul className="mt-3 flex flex-col gap-1.5">
        {selection.candidates.map((c) => (
          <li
            key={`${c.contentId}:${c.questionNumber}`}
            className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-border bg-card px-3 py-2"
          >
            <span className="type-caption font-semibold text-foreground/85">
              Q{c.questionNumber}
              {c.examYear ? ` · ${c.examYear}` : ""}
            </span>
            <span className="type-caption min-w-0 truncate text-muted-foreground">
              {c.paperTitle}
              {c.sourcePage ? ` · p.${c.sourcePage}` : ""}
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              {c.official ? (
                <OfficialChip label={t("mistakes.officialPaper", { defaultValue: "Official paper" })} />
              ) : (
                <PracticeSetChip label={t("mistakePractice.practicePaper", { defaultValue: "Practice paper" })} />
              )}
              {c.verifiedPaper ? (
                <VerifiedChip label={t("mistakePractice.teacherVerified", { defaultValue: "Teacher-verified" })} />
              ) : null}
            </span>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={onStart}
        disabled={starting}
        className="interactive-press mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary/15 px-4 py-3 text-sm font-bold text-primary transition-colors hover:bg-primary/25 disabled:opacity-60 sm:w-auto"
      >
        {starting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CheckCircle2 className="size-4" aria-hidden />}
        {t("mistakePractice.startPractice", { defaultValue: "Start practice" })}
      </button>
    </section>
  );
}

// ── The player ──────────────────────────────────────────────────────────

function OptionButton({
  option,
  selected,
  disabled,
  correctLabel,
  revealed,
  onSelect,
}: {
  option: { label: string; text: string };
  selected: boolean;
  disabled: boolean;
  correctLabel: string | null;
  revealed: boolean;
  onSelect: () => void;
}) {
  const isCorrect = revealed && correctLabel === option.label;
  const isWrongPick = revealed && selected && !isCorrect;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "interactive-press flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors",
        "border-border bg-card hover:border-primary/30",
        selected && !revealed && "border-primary/50 bg-primary/[0.08]",
        isCorrect && "border-emerald-400/40 bg-emerald-400/[0.08]",
        isWrongPick && "border-rose-400/40 bg-rose-400/[0.08]",
        disabled && "cursor-default",
      )}
    >
      <span
        className={cn(
          "type-caption mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border border-border bg-muted font-bold",
          selected && !revealed && "border-primary/40 bg-primary/15 text-primary",
          isCorrect && "border-emerald-400/40 bg-emerald-400/15 text-emerald-300",
          isWrongPick && "border-rose-400/40 bg-rose-400/15 text-rose-300",
        )}
      >
        {option.label}
      </span>
      <span className="type-body min-w-0 flex-1 leading-6 text-foreground/90">{option.text}</span>
      {isCorrect ? <Check className="mt-1 size-4 shrink-0 text-emerald-300" aria-hidden /> : null}
      {isWrongPick ? <XCircle className="mt-1 size-4 shrink-0 text-rose-300" aria-hidden /> : null}
    </button>
  );
}

function Player({
  session,
  onExit,
  onFinished,
}: {
  session: SessionData;
  onExit: () => void;
  onFinished: () => void;
}) {
  const { t } = useTranslation("dashboard");
  const submit = useMutation(api.learning.submitMistakePractice);
  const navigate = useNavigate();

  const answeredMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const a of session.attempts) {
      map.set(`${a.contentId}:${a.questionNumber}`, a.correct);
    }
    return map;
  }, [session.attempts]);

  const firstUnanswered = useMemo(() => {
    const idx = session.questions.findIndex(
      (q) => !answeredMap.has(`${q.contentId}:${q.questionNumber}`),
    );
    return idx === -1 ? Math.max(0, session.questions.length - 1) : idx;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.questions]);

  const [idx, setIdx] = useState(firstUnanswered);
  const [choice, setChoice] = useState<string | null>(null);
  // Confidence calibration: optional self-report captured BEFORE the check
  // reveal. Locked once answered so it can never be retro-fitted.
  const [confidence, setConfidence] = useState<"sure" | "unsure" | null>(null);
  const [hintShown, setHintShown] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [busy, setBusy] = useState(false);

  const q = session.questions[idx];
  const isAnswered = q ? answeredMap.has(`${q.contentId}:${q.questionNumber}`) : false;

  // Reset per-question state when moving between questions.
  useEffect(() => {
    setChoice(null);
    setConfidence(null);
    setHintShown(false);
    setResult(null);
  }, [idx]);

  // Server-scored submission — the client never sends a verdict.
  const handleSubmit = async () => {
    if (!q || !choice || result) return;
    setBusy(true);
    try {
      const res = (await submit({
        sessionId: session.sessionId,
        contentId: q.contentId,
        questionNumber: q.questionNumber,
        choice,
        ...(confidence ? { confidence } : {}),
      } as never)) as SubmitResult;
      setResult(res);
      if (res.sessionComplete) {
        toast.success(
          res.review?.result === "got_it"
            ? t("mistakePractice.toastCleanSession", {
                defaultValue: "Clean session — your mistake's review moved forward.",
              })
            : t("mistakePractice.toastSavedSession", {
                defaultValue: "Session saved — this mistake comes back soon to re-check.",
              }),
        );
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : t("mistakePractice.toastSubmitError", { defaultValue: "Could not record your answer. Try again." });
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const goNext = () => {
    const nextIdx = session.questions.findIndex(
      (x, i) => i > idx && !answeredMap.has(`${x.contentId}:${x.questionNumber}`),
    );
    if (nextIdx !== -1) {
      setIdx(nextIdx);
    } else {
      onFinished();
    }
  };

  if (!q) {
    // Every question became unavailable — close honestly, review untouched.
    return (
      <div className="glass-panel rounded-2xl p-6 text-center">
        <p className="type-h3 font-semibold">
          {t("mistakePractice.questionsGoneTitle", { defaultValue: "This session's questions are no longer available" })}
        </p>
        <p className="type-caption mx-auto mt-1 max-w-md text-muted-foreground">
          {t("mistakePractice.questionsGoneBody", {
            defaultValue:
              "The papers were re-prepared since the session started. Nothing was recorded, and your mistake's schedule is untouched.",
          })}
        </p>
        <button
          type="button"
          onClick={() => navigate("/mistakes")}
          className="interactive-press mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary/15 px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-primary/25"
        >
          <ArrowLeft className="size-4" aria-hidden /> {t("mistakePractice.backToLab", { defaultValue: "Back to Mistake Lab" })}
        </button>
      </div>
    );
  }

  const correctLabel = result ? result.correctAnswer.trim().toUpperCase() : null;
  const correctOption = correctLabel ? q.options.find((o) => o.label === correctLabel) : null;
  const pickedOption = q.options.find((o) => o.label === choice);
  const correctCount = [...answeredMap.values()].filter(Boolean).length;

  return (
    <section aria-label={t("mistakePractice.playerAria", { defaultValue: "Focused practice" })} className="flex flex-col gap-3">
      {/* Progress + exit */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex items-center gap-1.5"
          aria-label={t("mistakePractice.progressAria", {
            defaultValue: "Question {{n}} of {{total}}",
            n: idx + 1,
            total: session.questions.length,
          })}
        >
          {session.questions.map((x, i) => {
            const done = answeredMap.get(`${x.contentId}:${x.questionNumber}`);
            return (
              <span
                key={`${x.contentId}:${x.questionNumber}`}
                aria-hidden
                className={cn(
                  "h-1.5 w-6 rounded-full transition-colors",
                  i === idx
                    ? "bg-primary"
                    : done === true
                      ? "bg-emerald-400/70"
                      : done === false
                        ? "bg-rose-400/70"
                        : "bg-muted-foreground/25",
                )}
              />
            );
          })}
        </div>
        <span className="type-caption text-muted-foreground">
          {idx + 1} / {session.questions.length} ·{" "}
          {t("mistakePractice.correctSoFar", { defaultValue: "{{count}} correct so far", count: correctCount })}
        </span>
        <button
          type="button"
          onClick={onExit}
          className="interactive-press ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          {t("mistakePractice.saveExit", { defaultValue: "Save & exit" })}
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.article
          key={`${q.contentId}:${q.questionNumber}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="glass-panel rounded-2xl p-4 sm:p-6"
        >
          {/* Provenance + why */}
          <div className="flex flex-wrap items-center gap-2">
            {q.official ? (
              <OfficialChip label={t("mistakes.officialPaper", { defaultValue: "Official paper" })} />
            ) : (
              <PracticeSetChip label={t("mistakePractice.practicePaper", { defaultValue: "Practice paper" })} />
            )}
            {q.verifiedPaper ? (
              <VerifiedChip label={t("mistakePractice.teacherVerified", { defaultValue: "Teacher-verified" })} />
            ) : null}
            <span className="type-caption rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              Q{q.questionNumber}
              {q.examYear ? ` · ${q.examYear}` : ""}
              {q.sourcePage ? ` · p.${q.sourcePage}` : ""}
            </span>
            <span className="type-caption min-w-0 truncate text-muted-foreground/80">{q.paperTitle}</span>
          </div>
          <p className="type-caption mt-2 flex items-start gap-1.5 leading-5 text-muted-foreground/75">
            <Sparkles className="mt-0.5 size-3 shrink-0 text-amber-300/70" aria-hidden />
            {q.why}
          </p>

          {q.passage ? (
            <div className="mt-4 rounded-xl border border-border bg-card p-3">
              <p className="type-caption whitespace-pre-line leading-6 text-muted-foreground">{q.passage}</p>
            </div>
          ) : null}

          <p className="type-body mt-4 font-semibold leading-7 text-foreground/95">{q.text}</p>

          {/* Hint — the only reliable hint is the paper's printed topic. */}
          {!result && q.topic ? (
            <div className="mt-3">
              {hintShown ? (
                <p className="type-caption inline-flex items-center gap-1.5 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-amber-200">
                  <Lightbulb className="size-3.5" aria-hidden /> {t("mistakePractice.hintTests", { defaultValue: "This question tests:" })}{" "}
                  {q.topic}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setHintShown(true)}
                  className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-amber-300/80 transition-colors hover:text-amber-300"
                >
                  <Eye className="size-3.5" aria-hidden /> {t("mistakePractice.revealHint", { defaultValue: "Reveal the printed topic (hint)" })}
                </button>
              )}
            </div>
          ) : null}

          <div className="mt-4 flex flex-col gap-2" role="group" aria-label={t("mistakePractice.optionsAria", { defaultValue: "Answer options" })}>
            {q.options.map((o) => (
              <OptionButton
                key={o.label}
                option={o}
                selected={choice === o.label}
                disabled={busy || isAnswered || Boolean(result)}
                correctLabel={correctLabel}
                revealed={Boolean(result) || isAnswered}
                onSelect={() => setChoice(o.label)}
              />
            ))}
          </div>

          {/* Confidence calibration — optional, pre-reveal only. */}
          {!result && !isAnswered ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="type-caption text-muted-foreground">{t("mistakePractice.howSure", { defaultValue: "How sure?" })}</span>
              {(["sure", "unsure"] as const).map((mark) => {
                const active = confidence === mark;
                return (
                  <button
                    key={mark}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setConfidence(active ? null : mark)}
                    className={cn(
                      "interactive-press cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                      active && mark === "sure"
                        ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-300"
                        : active && mark === "unsure"
                          ? "border-amber-400/50 bg-amber-400/10 text-amber-300"
                          : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {mark === "sure" ? t("mistakePractice.imSure", { defaultValue: "I'm sure" }) : t("mistakePractice.notSure", { defaultValue: "Not sure" })}
                  </button>
                );
              })}
              <span className="type-caption text-muted-foreground/50">
                {t("mistakePractice.confidenceNote", { defaultValue: "optional — marks the gaps you can't see" })}
              </span>
            </div>
          ) : null}

          {/* Pre-submit */}
          {!result && !isAnswered ? (
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!choice || busy}
              className="interactive-press mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary/15 px-4 py-3 text-sm font-bold text-primary transition-colors hover:bg-primary/25 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
              {t("mistakePractice.checkAnswer", { defaultValue: "Check answer" })}
            </button>
          ) : null}

          {/* Resumed question already answered earlier */}
          {isAnswered ? (
            <div
              className={cn(
                "mt-5 rounded-xl border p-4",
                answeredMap.get(`${q.contentId}:${q.questionNumber}`)
                  ? "border-emerald-400/25 bg-emerald-400/[0.06]"
                  : "border-rose-400/25 bg-rose-400/[0.06]",
              )}
            >
              <p className="type-caption font-bold">
                {answeredMap.get(`${q.contentId}:${q.questionNumber}`)
                  ? t("mistakePractice.answeredEarlier", { defaultValue: "Answered correctly earlier in this session." })
                  : t("mistakePractice.missedEarlier", {
                      defaultValue: "Missed earlier in this session — the evidence is already recorded.",
                    })}
              </p>
            </div>
          ) : null}

          {/* Feedback */}
          {result ? (
            <div aria-live="polite" className="mt-5 flex flex-col gap-3">
              <div
                className={cn(
                  "flex items-center gap-2 rounded-xl border p-4",
                  result.correct ? "border-emerald-400/25 bg-emerald-400/[0.07]" : "border-rose-400/25 bg-rose-400/[0.07]",
                )}
              >
                {result.correct ? (
                  <CheckCircle2 className="size-5 shrink-0 text-emerald-300" aria-hidden />
                ) : (
                  <XCircle className="size-5 shrink-0 text-rose-300" aria-hidden />
                )}
                <div>
                  <p className={cn("type-body font-bold", result.correct ? "text-emerald-300" : "text-rose-300")}>
                    {result.correct
                      ? t("mistakePractice.feedbackCorrect", { defaultValue: "Correct — that's the repair holding." })
                      : t("mistakePractice.feedbackWrong", { defaultValue: "Not yet — the misconception is still there." })}
                  </p>
                  {!result.correct && pickedOption ? (
                    <p className="type-caption mt-0.5 text-muted-foreground">
                      {t("mistakePractice.youPicked", { defaultValue: "You picked {{label}}.", label: pickedOption.label })}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-3">
                <p className="type-caption text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
                  {t("mistakePractice.answerKey", { defaultValue: "Answer key" })}
                </p>
                <p className="type-caption mt-1 text-foreground/90">
                  {correctOption ? `${correctLabel}. ${correctOption.text}` : result.correctAnswer}
                </p>
              </div>

              {result.explanation ? (
                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="type-caption text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
                    {t("mistakes.why", { defaultValue: "Why" })}
                  </p>
                  <p className="type-caption mt-1 leading-5 text-muted-foreground">{result.explanation}</p>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/read/${q.contentId}`)}
                  className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                >
                  <BookOpen className="size-3.5" aria-hidden /> {t("mistakePractice.openPaper", { defaultValue: "Open paper" })}
                  {result.sourcePage ? ` · p.${result.sourcePage}` : ""}
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  className="interactive-press ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary/15 px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-primary/25"
                >
                  {idx < session.questions.length - 1
                    ? t("mistakePractice.nextQuestion", { defaultValue: "Next question" })
                    : t("mistakePractice.seeSummary", { defaultValue: "See summary" })}
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>

              {result.review ? (
                <p className="type-caption text-muted-foreground/70">
                  {result.review.result === "got_it"
                    ? t("mistakePractice.reviewMovedForward", {
                        defaultValue: "Review updated — this mistake returns {{time}}.",
                        time: relTime(result.review.nextReviewAt),
                      })
                    : t("mistakePractice.reviewStillUnsure", {
                        defaultValue: "Review updated — still unsure, so it comes back {{time}}.",
                        time: relTime(result.review.nextReviewAt),
                      })}
                </p>
              ) : null}
            </div>
          ) : null}
        </motion.article>
      </AnimatePresence>
    </section>
  );
}

// ── Summary ─────────────────────────────────────────────────────────────

function Summary({
  session,
  onPracticeAgain,
}: {
  session: SessionData;
  onPracticeAgain: () => void;
}) {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();
  const total = session.questions.length;
  const correct =
    session.firstTryCorrect ?? [...session.attempts.map((a) => a.correct)].filter(Boolean).length;
  const submitted = session.submissionsCount ?? session.attempts.length;
  const result = session.result;

  return (
    <section
      className="glass-panel flex flex-col items-center rounded-2xl px-6 py-10 text-center"
      aria-label={t("mistakePractice.summaryAria", { defaultValue: "Practice summary" })}
    >
      <div className="relative">
        <div className="absolute inset-0 rounded-2xl bg-emerald-400/20 blur-2xl" aria-hidden />
        <div className="relative flex size-14 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06]">
          {result === "got_it" ? (
            <Trophy className="size-7 text-emerald-300" aria-hidden />
          ) : (
            <FlaskConical className="size-7 text-amber-300" aria-hidden />
          )}
        </div>
      </div>

      <h2 className="type-h2 mt-4 font-bold">
        {result === "got_it"
          ? t("mistakePractice.summaryClean", { defaultValue: "Clean run — the repair is holding" })
          : result === "still_unsure"
            ? t("mistakePractice.summaryUnsure", { defaultValue: "Honest result — still worth another pass" })
            : t("mistakePractice.summaryClosed", { defaultValue: "Session closed" })}
      </h2>

      <p className="type-body mt-2 max-w-md text-muted-foreground">
        {submitted === 0
          ? t("mistakePractice.summaryNothingRecorded", {
              defaultValue:
                "You exited without answering, so nothing was recorded and the mistake's schedule is untouched.",
            })
          : t("mistakePractice.summaryScore", {
              defaultValue: "{{correct}} of {{submitted}} answered correctly on the first try.",
              correct,
              submitted,
            })}
        {session.attemptsToFirstCorrect != null && session.attemptsToFirstCorrect > 1
          ? ` ${t("mistakePractice.summaryAttemptsToFirst", {
              defaultValue: "First correct answer came on attempt {{n}}.",
              n: session.attemptsToFirstCorrect,
            })}`
          : ""}
      </p>

      {result ? (
        <p className="type-caption mt-2 text-muted-foreground/80">
          {result === "got_it"
            ? t("mistakePractice.summaryGotItNote", {
                defaultValue:
                  "Your mistake's review moved forward — next check {{time}}. One clean pass isn't mastery: it retires only after two spaced clean passes.",
                time: relTime(session.mistake.nextReviewAt),
              })
            : t("mistakePractice.summaryUnsureNote", {
                defaultValue: "This mistake comes back {{time}} — spaced re-checks are how repairs stick.",
                time: relTime(session.mistake.nextReviewAt),
              })}
        </p>
      ) : null}

      {/* Calibration readout — only from what the student actually reported
          before each reveal. Confident misses are the gaps worth naming. */}
      {(() => {
        const confidentWrong = session.attempts.filter(
          (a) => !a.correct && a.confidence === "sure",
        ).length;
        const unsureRight = session.attempts.filter(
          (a) => a.correct && a.confidence === "unsure",
        ).length;
        if (confidentWrong === 0 && unsureRight === 0) return null;
        return (
          <div className="mt-4 max-w-md rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-left">
            {confidentWrong > 0 ? (
              <p className="type-caption font-semibold text-amber-200">
                {t("mistakePractice.calibrationSureWrong", {
                  defaultValue:
                    "Sure but wrong on {{count}}: that's a danger question — it stays in your Mistake Lab and deserves the next session.",
                  count: confidentWrong,
                })}
              </p>
            ) : null}
            {unsureRight > 0 ? (
              <p className="type-caption mt-1 text-amber-200/80">
                {t("mistakePractice.calibrationUnsureRight", {
                  defaultValue: "Unsure but right on {{count}}: thin ice — the schedule will re-check it.",
                  count: unsureRight,
                })}
              </p>
            ) : null}
          </div>
        );
      })()}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => navigate("/mistakes")}
          className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary/15 px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-primary/25"
        >
          <ArrowLeft className="size-4" aria-hidden /> {t("mistakePractice.backToLab", { defaultValue: "Back to Mistake Lab" })}
        </button>
        {session.mistake.contentId ? (
          <button
            type="button"
            onClick={() => navigate(`/read/${session.mistake.contentId}`)}
            className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
          >
            <BookOpen className="size-4" aria-hidden /> {t("mistakePractice.openOriginalPaper", { defaultValue: "Open the original paper" })}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onPracticeAgain}
          className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          {t("mistakePractice.practiceAgain", { defaultValue: "Practice again" })} <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    </section>
  );
}
