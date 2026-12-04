// ═══════════════════════════════════════════════════════════════════════
// TutorRoom — the welcome state ("WHAT ARE WE LEARNING?")
//
// The study-room empty state and every personalized instrument the Tutor
// owns: journey stats, today's mission, the exam coach, textbook grounding
// chips, stream-grounded starters and the guided study session CTA.
//
// MOBILE 3.0 rule kept: the rich analytics suite (stats, exam coach,
// recommended subjects, textbook shelf) is a desktop luxury (≥sm); phones
// get the purposeful welcome (hero · mission · starters · session CTA) so
// the composer never gets pushed below the fold. Nothing is deleted.
// ═══════════════════════════════════════════════════════════════════════

import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  Bookmark,
  BookOpen,
  Flame,
  GraduationCap,
  PenLine,
  Rocket,
  Target,
  Timer,
  Trophy,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  TutorMark,
  getSubjectIcon,
  readinessColor,
  type SubjectRow,
} from "./tutorCore";

function StatTile({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="glass-soft flex items-center gap-2.5 rounded-xl px-3 py-2.5">
      <div
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg",
          accent,
        )}
      >
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 leading-tight">
        <p className="type-h3 truncate">{value}</p>
        <p className="type-mono truncate text-[9px] uppercase tracking-[0.14em] text-muted-foreground/70">
          {label}
        </p>
      </div>
    </div>
  );
}

function ExamCoachCard({
  readiness,
  weakest,
  onTrain,
  disabled,
}: {
  readiness: { per: Map<string, number>; overall: number | null };
  weakest: { name: string; readiness: number } | null;
  onTrain: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation("tutor");
  const navigate = useNavigate();

  const bars = [...readiness.per.entries()]
    .sort((a, b) => a[1] - b[1])
    .slice(0, 5);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
      className="hidden w-full rounded-2xl border border-primary/15 bg-primary/[0.04] p-4 sm:block"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 type-mono text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
          <GraduationCap className="size-3.5" />
          {t("tutor:coachTitle", { defaultValue: "Exam Coach" })}
        </p>
        {readiness.overall !== null && (
          <Badge className="border-primary/20 bg-primary/10 font-mono text-[10px] text-primary">
            {readiness.overall}% {t("tutor:coachReady", { defaultValue: "ready" })}
          </Badge>
        )}
      </div>

      {bars.length === 0 ? (
        <div className="mt-3 flex flex-col items-start gap-2.5">
          <p className="type-body text-sm text-muted-foreground">
            {t("tutor:coachEmpty", {
              defaultValue:
                "Take your first mock exam or quiz to unlock your readiness map — Learnyx will track every subject and point you at the gaps.",
            })}
          </p>
          <Button
            size="sm"
            className="rounded-xl interactive-press"
            onClick={() => navigate("/mock-exam")}
          >
            <Trophy className="size-3.5" />
            {t("tutor:coachTakeMock", { defaultValue: "Take a mock exam" })}
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-3 flex flex-col gap-2">
            {bars.map(([name, pct]) => (
              <div key={name} className="flex items-center gap-2.5">
                <span className="w-20 shrink-0 truncate text-right type-mono text-[10px] text-muted-foreground">
                  {name}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-foreground/[0.07]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, pct)}%` }}
                    transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                    className={cn("h-full rounded-full", readinessColor(pct))}
                  />
                </div>
                <span className="w-9 shrink-0 type-mono text-[10px] text-foreground/80">
                  {pct}%
                </span>
              </div>
            ))}
          </div>
          {weakest && (
            <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-foreground/[0.07] pt-3">
              <p className="min-w-0 type-body text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {t("tutor:coachToday", { defaultValue: "Recommended today" })}:{" "}
                </span>
                {weakest.name} → {t("tutor:coachQuestions", { defaultValue: "10 questions" })}
              </p>
              <Button
                size="sm"
                className="shrink-0 rounded-xl interactive-press"
                disabled={disabled}
                onClick={onTrain}
              >
                <Rocket className="size-3.5" />
                {t("tutor:coachStart", { defaultValue: "Start Training" })}
              </Button>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}

export function WelcomeRoom({
  displayName,
  grade,
  streamLabel,
  streak,
  level,
  readiness,
  weakest,
  quizCount,
  missionSubjectId,
  onMissionContinue,
  onMissionQuiz,
  onSubjectPick,
  onStudySession,
  onTrain,
  disabled,
  starters,
  latestMock,
  scopedTextbooks,
  contentId,
  onGroundTextbook,
  onOpenReader,
  onSendStarter,
}: {
  displayName: string | null;
  grade: number | null;
  streamLabel: string;
  streak: number;
  level: number;
  readiness: { per: Map<string, number>; overall: number | null };
  weakest: { name: string; readiness: number } | null;
  quizCount: number;
  missionSubjectId: string | null;
  onMissionContinue: () => void;
  onMissionQuiz: () => void;
  onSubjectPick: (subject: SubjectRow) => void;
  onStudySession: () => void;
  onTrain: () => void;
  disabled: boolean;
  starters: string[];
  latestMock: { totalScore: number } | null;
  scopedTextbooks: { _id: string; title: string; contentType: string; grade: number }[];
  contentId: string | null;
  onGroundTextbook: (book: { _id: string; title: string }) => void;
  onOpenReader: (id: string) => void;
  onSendStarter: (prompt: string) => void;
}) {
  const { t } = useTranslation("tutor");

  const recommended = [...readiness.per.entries()]
    .sort((a, b) => a[1] - b[1])
    .slice(0, 3);

  const missionPct = weakest?.readiness ?? 0;

  return (
    <div className="flex w-full flex-col gap-4 py-1 sm:gap-6 sm:py-2">
      {/* ── Hero — the study room welcome (Fraunces display per MERIDIAN) ── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center gap-1.5 pt-0 text-center sm:gap-2.5 sm:pt-4"
      >
        <TutorMark className="text-base sm:text-2xl" />
        <h1 className="hero-display text-[1.35rem] leading-[1.15] sm:text-[2.1rem]">
          {t("tutor:whatLearning", { defaultValue: "WHAT ARE WE LEARNING?" })}
        </h1>
        <p className="type-body max-w-lg text-[13px] leading-6 text-muted-foreground sm:text-[15px] sm:leading-[1.65]">
          {t("tutor:welcomeSubStudyRoom", {
            defaultValue:
              "Ask a question, upload a problem, or start an exam-focused session.",
          })}
          {displayName
            ? ` ${t("tutor:welcomeReady", {
                defaultValue: "{{name}} — Grade {{grade}} · {{stream}} · built for the Ethiopian national exam.",
                name: "",
                grade: grade ?? "9–12",
                stream: streamLabel,
              })}`
            : grade
              ? ` ${t("tutor:welcomeScoped", {
                  defaultValue: "Grade {{grade}} · {{stream}} · built for the Ethiopian national exam 🇪🇹.",
                  grade,
                  stream: streamLabel,
                })}`
              : ` ${t("tutor:welcomeGeneric", {
                  defaultValue: "Grades 9–12 · built for the Ethiopian national exam 🇪🇹.",
                })}`}
        </p>
      </motion.div>

      {/* ── Journey stats (desktop luxury; phones keep the focused welcome) ── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="hidden w-full grid-cols-2 gap-2 sm:grid sm:grid-cols-4"
      >
        <StatTile
          icon={Flame}
          label={t("tutor:statStreak", { defaultValue: "day streak" })}
          value={`${streak}`}
          accent="bg-amber-400/12 text-amber-300"
        />
        <StatTile
          icon={Target}
          label={t("tutor:statReadiness", { defaultValue: "readiness" })}
          value={readiness.overall !== null ? `${readiness.overall}%` : "—"}
          accent="bg-emerald-400/12 text-emerald-300"
        />
        <StatTile
          icon={PenLine}
          label={t("tutor:statQuizzes", { defaultValue: "quizzes done" })}
          value={`${quizCount}`}
          accent="bg-teal-400/12 text-teal-300"
        />
        <StatTile
          icon={Zap}
          label={t("tutor:statLevel", { defaultValue: "level" })}
          value={`${level}`}
          accent="bg-violet-400/12 text-violet-300"
        />
      </motion.div>

      {/* ── Mission + Exam Coach — side by side on wide screens. The mission
              card doubles as the phone's "continue your last lesson" row. ── */}
      <div className="grid w-full gap-2 sm:gap-3 lg:grid-cols-2">
        {weakest && missionSubjectId && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="glass-soft w-full rounded-2xl p-3 sm:p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 type-mono text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
                  <Target className="size-3.5" />
                  {t("tutor:missionTitle", { defaultValue: "Today's Mission" })}
                </p>
                <p className="type-h3 mt-1.5 truncate">{weakest.name}</p>
                <p className="type-mono mt-0.5 text-[10px] text-muted-foreground">
                  {t("tutor:missionSub", {
                    defaultValue: "Your weakest subject right now — fix it before the exam.",
                  })}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  size="sm"
                  className="rounded-xl interactive-press"
                  disabled={disabled}
                  onClick={onMissionContinue}
                >
                  {t("tutor:missionContinue", { defaultValue: "Continue" })}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl bg-foreground/5 interactive-press"
                  disabled={disabled}
                  onClick={onMissionQuiz}
                >
                  {t("tutor:missionQuiz", { defaultValue: "Quiz Me" })}
                </Button>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2.5">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-foreground/[0.07]">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, missionPct)}%` }}
                  transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  className={cn("h-full rounded-full", readinessColor(missionPct))}
                />
              </div>
              <span className="type-mono text-[10px] text-muted-foreground">{missionPct}%</span>
            </div>
          </motion.div>
        )}
        <ExamCoachCard
          readiness={readiness}
          weakest={weakest}
          onTrain={onTrain}
          disabled={disabled}
        />
      </div>

      {/* ── Recommended for you ── */}
      {recommended.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="hidden w-full sm:block"
        >
          <p className="mb-2 px-1 type-mono text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/70">
            {t("tutor:recommendedTitle", { defaultValue: "Recommended for you" })}
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {recommended.map(([name, pct]) => {
              const Icon = getSubjectIcon(name);
              return (
                <button
                  key={name}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    const match = subjects_pickFallback(name);
                    if (match) onSubjectPick(match);
                  }}
                  className="glass-soft group flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all hover:border-primary/30 hover:bg-primary/[0.06] disabled:cursor-not-allowed disabled:opacity-50 interactive-press"
                >
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-4" />
                  </div>
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-xs font-semibold text-foreground">{name}</p>
                    <p className="type-mono text-[9px] text-muted-foreground">
                      {pct}% {t("tutor:recReady", { defaultValue: "readiness" })}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* ── Textbook grounding ── */}
      {scopedTextbooks.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="hidden w-full sm:block"
        >
          <p className="mb-2 px-1 type-mono text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/70">
            📖 {t("tutor:textbookTitle", { defaultValue: "Answer from your textbooks" })}
          </p>
          <div className="flex flex-wrap gap-2">
            {scopedTextbooks.map((book) => {
              const isGrounded = contentId === book._id;
              return (
                <div
                  key={book._id}
                  className={cn(
                    "flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition-all interactive-press",
                    isGrounded
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "glass-soft text-muted-foreground hover:text-foreground",
                  )}
                >
                  <button
                    type="button"
                    className="flex cursor-pointer items-center gap-1.5"
                    onClick={() => onGroundTextbook(book)}
                  >
                    <Bookmark className="size-3.5" />
                    <span className="max-w-[180px] truncate font-medium">{book.title}</span>
                    <span className="type-mono text-[9px] opacity-70">G{book.grade}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Open in reader"
                    className="cursor-pointer opacity-60 transition-opacity hover:opacity-100"
                    onClick={() => onOpenReader(book._id)}
                  >
                    →
                  </button>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* ── Starters ── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="grid w-full gap-2 sm:grid-cols-2 sm:gap-2.5"
      >
        {starters.map((prompt, i) => (
          <motion.button
            key={prompt}
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.24 + 0.05 * i, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => onSendStarter(prompt)}
            disabled={disabled}
            className={cn(
              "cursor-pointer rounded-xl px-3 py-2.5 text-left text-xs leading-5 text-muted-foreground transition-colors hover:bg-foreground/[0.045] hover:text-foreground disabled:opacity-50 interactive-press border border-transparent sm:px-4 sm:py-3.5 sm:text-[13px]",
              i === 0 && latestMock
                ? "border-primary/20 bg-primary/[0.06] text-foreground hover:border-primary/40 hover:bg-primary/[0.1]"
                : "glass-soft",
            )}
          >
            <span className="mr-2.5 font-mono text-[10px] text-primary">$</span>
            {prompt}
          </motion.button>
        ))}
      </motion.div>

      {/* ── Guided Study Session CTA ── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.26, ease: [0.22, 1, 0.36, 1] }}
        className="w-full pb-2"
      >
        <button
          type="button"
          disabled={disabled}
          onClick={onStudySession}
          className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-primary/20 bg-primary/[0.06] p-3 text-left transition-all hover:border-primary/40 hover:bg-primary/[0.1] disabled:cursor-not-allowed disabled:opacity-50 interactive-press sm:p-4"
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary sm:size-10">
            <Timer className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              🚀 {t("tutor:sessionCta", { defaultValue: "Start 30-min Study Session" })}
            </p>
            <p className="type-mono mt-0.5 text-[10px] text-muted-foreground">
              {t("tutor:sessionCtaSub", {
                defaultValue:
                  "Warm-up → Learn → Practice → Challenge — coached end to end, focus XP on completion.",
              })}
            </p>
          </div>
          <div className="type-mono text-xs text-primary opacity-60 transition-opacity group-hover:opacity-100">
            →
          </div>
        </button>
      </motion.div>
    </div>
  );
}

// Module-level resolver shim so recommended chips can resolve subjects
// without prop-drilling the full list through two layers (same pattern as
// the old room; TutorRoom registers the resolver on mount).
let subjectsResolver: ((name: string) => SubjectRow | null) | null = null;
function subjects_pickFallback(name: string): SubjectRow | null {
  return subjectsResolver?.(name) ?? null;
}
export function registerSubjectsResolver(
  resolver: ((name: string) => SubjectRow | null) | null,
) {
  subjectsResolver = resolver;
}
