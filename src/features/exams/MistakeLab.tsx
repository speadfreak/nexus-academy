// ═══════════════════════════════════════════════════════════════════════
// MistakeLab — /mistakes (Wave 3-b rebuild)
//
// The spaced-revision queue for every wrong answer, rebuilt on MERIDIAN:
// editorial header with an honest stat strip, a three-tab queue rail
// (due / open / mastered) with a spring pill, and provenance-first
// mistake cards.
//
// Backend contract — IDENTICAL to the old page:
//   queries   learning.getMistakeStats · learning.listMistakes({status, dueOnly, limit})
//   mutations learning.reviewMistake({mistakeId, result: "got_it"|"still_unsure"})
//             → {status: "mastered"|"open", nextReviewAt, intervalDays}
//             learning.dismissMistake({mistakeId})
//   routes    /mistakes/practice/:mistakeId · /read/:contentId · /exam-prep?tab=practice
// Review ladder (backend): miss → due → still-unsure recheck 6h →
// got-it ×1 → 1d → ×2 → 3d → retired.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Check,
  CheckCheck,
  ChevronRight,
  Clock,
  FlaskConical,
  Inbox,
  RotateCcw,
  Trophy,
  X,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { AiText } from "@/components/math";
import { cn } from "@/lib/utils";
import { OfficialChip, PracticeSetChip, relTime, useSourceLabel } from "./mistakes-shared";

type MistakeRow = FunctionReturnType<typeof api.learning.listMistakes>[number];
type MistakeStats = FunctionReturnType<typeof api.learning.getMistakeStats>;

type Tab = "due" | "open" | "mastered";

function StatsSafe(stats: MistakeStats | undefined | null): stats is MistakeStats & Record<string, number> {
  // Harness quirk guard: in ?state=empty the fixture resolver hands back an
  // array for object-valued queries not on its NULL_PATHS list. Real backend
  // always returns the object — this only keeps the harness honest.
  return (
    !!stats &&
    typeof stats === "object" &&
    !Array.isArray(stats) &&
    typeof (stats as { dueNow?: unknown }).dueNow === "number"
  );
}

export default function MistakeLab() {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("due");

  const stats = useQuery(api.learning.getMistakeStats);
  const rows = useQuery(api.learning.listMistakes, {
    status: tab === "mastered" ? "mastered" : "open",
    dueOnly: tab === "due",
    limit: 100,
  });
  const sourceLabel = useSourceLabel();

  const loading = rows === undefined;
  const list = rows ?? [];

  const tabs: { id: Tab; label: string }[] = [
    { id: "due", label: t("mistakes.tabDue", { defaultValue: "Due now" }) },
    { id: "open", label: t("mistakes.tabOpen", { defaultValue: "All open" }) },
    { id: "mastered", label: t("mistakes.tabMastered", { defaultValue: "Mastered" }) },
  ];

  return (
    <DashboardShell>
      <div className="relative mx-auto w-full max-w-[1100px]">
        {/* ── Header + honest stats ──────────────────────────────────── */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="type-mono flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
              <FlaskConical className="size-3.5" aria-hidden /> {"// "}
              {t("mistakes.eyebrow", { defaultValue: "mistake lab" })}
            </p>
            <h1 className="hero-display mt-2 text-3xl sm:text-4xl">
              {t("mistakes.title", { defaultValue: "Review what tripped you" })}
            </h1>
            <p className="type-body mt-2 max-w-xl text-muted-foreground">
              {t("mistakes.lede", {
                defaultValue:
                  "Every miss from past papers, quizzes and mocks, queued for spaced revision. Two clean passes retire a mistake for good.",
              })}
            </p>
          </div>
          {StatsSafe(stats) ? (
            <div className="flex gap-2">
              {(
                [
                  { label: t("mistakes.statDue", { defaultValue: "due now" }), value: stats.dueNow, tone: "text-amber-300" },
                  { label: t("mistakes.statOpen", { defaultValue: "open" }), value: stats.open, tone: "" },
                  { label: t("mistakes.statMastered", { defaultValue: "mastered" }), value: stats.mastered, tone: "text-emerald-300" },
                ] as const
              ).map((s) => (
                <div key={s.label} className="glass-panel rounded-xl px-3.5 py-2.5 text-center">
                  <p className={cn("type-h3 font-extrabold", s.tone)}>{s.value}</p>
                  <p className="type-caption text-muted-foreground/70">{s.label}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* ── Tabs ───────────────────────────────────────────────────── */}
        <div
          className="mt-5 flex gap-1 rounded-2xl border border-border bg-card p-1 sm:w-fit"
          role="tablist"
          aria-label={t("mistakes.tabsLabel", { defaultValue: "Mistake queue filters" })}
        >
          {tabs.map((tb) => {
            const active = tab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(tb.id)}
                className={cn(
                  "relative flex-1 cursor-pointer rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors sm:flex-none",
                  active ? "text-amber-200" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="mistakes-tab-bg"
                    className="absolute inset-0 rounded-xl bg-amber-400/15"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                ) : null}
                <span className="relative">{tb.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── Queue ──────────────────────────────────────────────────── */}
        <div className="mt-4 flex flex-col gap-3">
          {loading ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="glass-panel h-40 animate-pulse rounded-2xl"
                  style={{ animationDelay: `${i * 90}ms` }}
                />
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="glass-panel flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-14 text-center">
              <div className="relative">
                <div className="absolute inset-0 rounded-2xl bg-emerald-400/20 blur-2xl" aria-hidden />
                <div className="relative flex size-14 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06]">
                  {tab === "mastered" ? (
                    <Trophy className="size-7 text-emerald-300" aria-hidden />
                  ) : (
                    <CheckCheck className="size-7 text-emerald-300" aria-hidden />
                  )}
                </div>
              </div>
              <div>
                <p className="type-h3 font-semibold">
                  {tab === "due"
                    ? t("mistakes.emptyDueTitle", { defaultValue: "Nothing due right now" })
                    : tab === "open"
                      ? t("mistakes.emptyOpenTitle", { defaultValue: "No open mistakes" })
                      : t("mistakes.emptyMasteredTitle", { defaultValue: "No retired mistakes yet" })}
                </p>
                <p className="type-caption mx-auto mt-1 max-w-md text-muted-foreground">
                  {tab === "mastered"
                    ? t("mistakes.emptyMasteredBody", {
                        defaultValue:
                          "Retire a mistake by getting it right on two spaced reviews — it'll show up here.",
                      })
                    : t("mistakes.emptyOpenBody", {
                        defaultValue:
                          "Mistakes appear here the moment you miss a question in a past paper, quiz, mock exam or the daily challenge. Keep practicing — the lab does the remembering for you.",
                      })}
                </p>
              </div>
              {tab !== "mastered" ? (
                <button
                  type="button"
                  onClick={() => navigate("/exam-prep?tab=practice")}
                  className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary/15 px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-primary/25"
                >
                  <Inbox className="size-4" aria-hidden /> {t("mistakes.goPractice", { defaultValue: "Go practice" })}
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              ) : null}
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {list.map((row, i) => (
                <MistakeCard key={row._id} row={row} index={i} sourceLabel={sourceLabel} />
              ))}
            </AnimatePresence>
          )}
        </div>

        {/* ── Honesty footer ─────────────────────────────────────────── */}
        <p className="type-caption mt-6 px-1 text-center text-muted-foreground/50">
          {t("mistakes.honestyFooter", {
            defaultValue:
              "Provenance is always shown: answers from official past papers come from the paper's own key — AI never rewrites them.",
          })}
        </p>
      </div>
    </DashboardShell>
  );
}

// ── One mistake card ────────────────────────────────────────────────────

function MistakeCard({
  row,
  index,
  sourceLabel,
}: {
  row: MistakeRow;
  index: number;
  sourceLabel: (source: MistakeRow["source"]) => string;
}) {
  const { t } = useTranslation("dashboard");
  const navigate = useNavigate();
  const reviewMistake = useMutation(api.learning.reviewMistake);
  const dismissMistake = useMutation(api.learning.dismissMistake);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const handleReview = async (result: "got_it" | "still_unsure") => {
    setBusy(result);
    try {
      const res = await reviewMistake({ mistakeId: row._id, result });
      if (res.status === "mastered") {
        setDone("mastered");
        toast.success(t("mistakes.toastMastered", { defaultValue: "Mastered — this mistake is retired. Nice work." }));
      } else {
        setDone(result);
        toast.success(
          result === "got_it"
            ? t("mistakes.toastScheduled", { defaultValue: "Scheduled again {{time}}.", time: relTime(res.nextReviewAt) })
            : t("mistakes.toastUnsure", { defaultValue: "Noted — it'll come back later today." }),
        );
      }
    } catch {
      toast.error(t("mistakes.toastReviewError", { defaultValue: "Could not record your review. Try again." }));
    } finally {
      setBusy(null);
    }
  };

  const handleDismiss = async () => {
    setBusy("dismiss");
    try {
      await dismissMistake({ mistakeId: row._id });
      setDone("dismissed");
      toast.info(t("mistakes.toastDismissed", { defaultValue: "Dismissed — it won't appear in your queue again." }));
    } catch {
      toast.error(t("mistakes.toastDismissError", { defaultValue: "Could not dismiss this mistake." }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={done ? { opacity: 0.45, scale: 0.985 } : { opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.2), ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "glass-panel relative overflow-hidden rounded-2xl p-4 sm:p-5",
        row.due && !done && "border-amber-400/30",
        done === "mastered" && "border-emerald-400/25",
      )}
    >
      {/* Header — provenance + subject + due state */}
      <div className="flex flex-wrap items-center gap-2">
        {row.origin === "official" ? (
          <OfficialChip label={t("mistakes.officialPaper", { defaultValue: "Official paper" })} />
        ) : (
          <PracticeSetChip label={t("mistakes.aiPractice", { defaultValue: "AI practice" })} />
        )}
        <span className="type-caption rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
          {sourceLabel(row.source)}
        </span>
        <span className="type-caption rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
          {row.subjectName}
        </span>
        {row.topicText ? (
          <span className="type-caption rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
            {row.topicText}
          </span>
        ) : null}
        {/* Confidence calibration — the student marked "I'm sure" before the
            reveal and still missed. The most useful kind of gap to name. */}
        {row.confidence === "sure" && row.status === "open" ? (
          <span
            className="type-caption inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/[0.08] px-2 py-0.5 text-[10px] font-semibold text-amber-300"
            title={t("mistakes.wasSureTitle", {
              defaultValue: "You marked this 'I'm sure' before the answer was revealed — a confident miss.",
            })}
          >
            🔥 {t("mistakes.wasSure", { defaultValue: "was sure" })}
          </span>
        ) : null}
        <span
          className={cn(
            "type-caption ml-auto inline-flex items-center gap-1 text-[10px] font-semibold",
            row.due && !done ? "text-amber-300" : "text-muted-foreground/60",
          )}
        >
          <Clock className="size-3" aria-hidden />
          {row.status === "mastered"
            ? t("mistakes.retired", { defaultValue: "retired" })
            : row.due
              ? `${t("mistakes.due", { defaultValue: "due" })} ${row.reviewCount > 0 ? t("mistakes.dueAgain", { defaultValue: "again" }) : t("mistakes.dueNow", { defaultValue: "now" })}`
              : relTime(row.nextReviewAt)}
        </span>
      </div>

      {/* Question */}
      <p className="type-body mt-3 font-semibold leading-6 text-foreground/95">{row.questionText}</p>

      {/* Answers */}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {row.studentAnswer ? (
          <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3">
            <p className="type-caption text-[10px] font-bold uppercase tracking-wider text-rose-300/80">
              {t("mistakes.yourAnswer", { defaultValue: "Your answer" })}
            </p>
            <p className="type-caption mt-1 text-foreground/85">{row.studentAnswer}</p>
          </div>
        ) : null}
        <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3">
          <p className="type-caption text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
            {t("mistakes.correctAnswer", { defaultValue: "Correct answer" })}
          </p>
          <p className="type-caption mt-1 text-foreground/85">{row.correctAnswer}</p>
        </div>
      </div>

      {/* Explanation — typeset via the shared math renderer */}
      {row.explanation ? (
        <div className="mt-3 rounded-xl border border-border bg-card p-3">
          <p className="type-caption text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
            {t("mistakes.why", { defaultValue: "Why" })}
          </p>
          <AiText text={row.explanation} className="type-caption mt-1 leading-5 text-muted-foreground" />
        </div>
      ) : null}

      {/* Footer — actions + provenance links */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {row.status !== "mastered" && !done ? (
          <>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleReview("got_it")}
              className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-400/15 px-3 py-2 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-400/25 disabled:opacity-50"
            >
              {busy === "got_it" ? (
                <RotateCcw className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Check className="size-3.5" aria-hidden />
              )}
              {t("mistakes.gotIt", { defaultValue: "Got it" })}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleReview("still_unsure")}
              className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
            >
              <RotateCcw className="size-3.5" aria-hidden /> {t("mistakes.stillUnsure", { defaultValue: "Still unsure" })}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleDismiss()}
              title={t("mistakes.dismissTitle", { defaultValue: "Dismiss — remove from the queue" })}
              aria-label={t("mistakes.dismissAria", { defaultValue: "Dismiss this mistake" })}
              className="interactive-press ml-auto inline-flex cursor-pointer items-center justify-center rounded-xl p-2 text-muted-foreground/60 transition-colors hover:bg-rose-400/10 hover:text-rose-300 disabled:opacity-50"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </>
        ) : null}
        {row.status === "mastered" ? (
          <span className="type-caption inline-flex items-center gap-1.5 rounded-xl bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-300">
            <Trophy className="size-3.5" aria-hidden />{" "}
            {t("mistakes.retiredAfter", {
              defaultValue: "Retired after {{count}} review(s)",
              count: row.reviewCount,
            })}
          </span>
        ) : null}
        {done === "mastered" ? (
          <span className="type-caption inline-flex items-center gap-1.5 rounded-xl bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-300">
            <Trophy className="size-3.5" aria-hidden /> {t("mistakes.masteredJustNow", { defaultValue: "Mastered just now" })}
          </span>
        ) : null}
        <div className="ml-auto flex items-center gap-1.5">
          {row.contentId ? (
            <button
              type="button"
              onClick={() => navigate(`/read/${row.contentId}`)}
              className="interactive-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              <BookOpen className="size-3.5" aria-hidden />
              {t("mistakes.openPaper", { defaultValue: "Open paper" })}
              {row.sourcePage ? ` · p.${row.sourcePage}` : ""}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => navigate(`/mistakes/practice/${row._id}`)}
            className="interactive-press inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-amber-300/80 transition-colors hover:text-amber-300"
          >
            {t("mistakes.practiceSimilar", { defaultValue: "Practice similar" })}{" "}
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </motion.article>
  );
}
