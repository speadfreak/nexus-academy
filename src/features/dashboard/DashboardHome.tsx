// ═══════════════════════════════════════════════════════════════════════
// DashboardHome — /dashboard (Wave 1 rebuild)
//
// The home half of the old Dashboard page, rebuilt as its own screen:
// editorial greeting band with the XP ring, the honest "next move" command
// card, the daily challenge, a continue-studying rail, the week rhythm,
// todos, memory/mistake signals, quote, recap and every legacy banner
// (grade prompt, trial, streak reminder) — same backend contract as the
// old page (docs/REBUILD_INVENTORY.md §2):
//
//   profile.getProfile (bootstrap) · profile.updateProfile
//   quotes.getTodaysQuote · quotes.ensureTodaysQuote · quotes.rebrandQuoteAuthors
//   learning.getNextAction · learning.getMistakeStats
//   flashcards.getMemoryStats
//   dailyChallenge.getTodaysChallenges · ensureDailyChallenges · submitDailyChallenge
//   xp.getMyLevel · subscriptions.getSubscriptionStatus
//   reminders.getReminderBanner · syncReminderSettings · dismissReminder
//   content.getContent (continue-studying rail)
//   studySessions.getStreak · studySessions.getWeekActivity · todos.list
//   recap.generateRecap · subjects.getAll (challenge chips)
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAppBootstrap } from "@/components/AppBootstrap";
import { useAction, useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUp,
  BellRing,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  GraduationCap,
  Lamp,
  ListTodo,
  Quote,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { StudentSchoolCard } from "@/components/StudentSchoolCard";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ProgressBar,
  SectionCard,
  SkeletonLine,
  StatCard,
} from "@/components/ds/app";
import { StatRing } from "@/components/ds";
import type { ContentItemWithSubject } from "@/convex/content";

/** Shape of one row from content.getContent (already saved-enriched). */
type LibraryItem = ContentItemWithSubject & {
  bookmarked?: boolean;
  bookmarkedAt?: number;
};
import { lastNDayWindows, localDateKey } from "@/lib/dates";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";

/* ── helpers ──────────────────────────────────────────────────────────── */

function greetingKeyForHour(): "night" | "morning" | "afternoon" | "evening" {
  const hour = new Date().getHours();
  if (hour < 5) return "night";
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  if (hour < 21) return "evening";
  return "night";
}

/** Animated count-up for stat numbers — reduced-motion safe. */
function StatNumber({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const duration = 700;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(value * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{display.toFixed(decimals)}</>;
}

/* ── scroll chrome (kept behaviors, refactored) ───────────────────────── */

function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let raf = 0;
    let last = false;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const next = window.scrollY > 400;
        if (next !== last) {
          last = next;
          setVisible(next);
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <AnimatePresence>
      {visible ? (
        <motion.button
          type="button"
          initial={{ opacity: 0, scale: 0.8, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 12 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Scroll to top"
          className="glass-panel interactive-press fixed bottom-24 right-4 z-40 flex size-11 cursor-pointer items-center justify-center rounded-xl sm:bottom-8 sm:right-8"
        >
          <ArrowUp className="size-4 text-primary" aria-hidden />
        </motion.button>
      ) : null}
    </AnimatePresence>
  );
}

function ScrollProgressBar() {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = barRef.current;
        if (!el) return;
        const doc = document.documentElement;
        const max = doc.scrollHeight - doc.clientHeight;
        const progress = max > 0 ? (doc.scrollTop || document.body.scrollTop) / max : 0;
        el.style.transform = `scaleX(${progress})`;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div
      ref={barRef}
      aria-hidden
      className="fixed inset-x-0 top-0 z-50 h-[2px] origin-left bg-gradient-to-r from-amber-500 via-amber-400 to-amber-300"
      style={{ transform: "scaleX(0)", willChange: "transform" }}
    />
  );
}

/* ── weekly recap (same one-shot action, rebuilt shell) ───────────────── */

function WeeklyRecap() {
  const { t } = useTranslation("dashboard");
  const [recapText, setRecapText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const generateRecap = useAction(api.recap.generateRecap);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const result = await generateRecap({ type: "weekly" });
      if (result.text) setRecapText(result.text);
    } catch {
      // silent — recap is nice-to-have
    } finally {
      setLoading(false);
    }
  };

  return (
    <SectionCard
      title={t("home.recapTitle", { defaultValue: "This week, in review" })}
      icon={Sparkles}
      actions={
        recapText ? undefined : (
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            className="interactive-press inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15 disabled:opacity-50"
          >
            {loading
              ? t("home.recapGenerating", { defaultValue: "Writing…" })
              : t("home.recapGenerate", { defaultValue: "Generate recap" })}
          </button>
        )
      }
    >
      {recapText ? (
        <p className="type-body-lg leading-relaxed text-foreground/85">{recapText}</p>
      ) : (
        <p className="type-body text-muted-foreground">
          {t("home.recapBody", {
            defaultValue:
              "A short, honest summary of what you studied this week — generated from your own sessions, never invented.",
          })}
        </p>
      )}
    </SectionCard>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   DashboardHome
   ═══════════════════════════════════════════════════════════════════════ */

export default function DashboardHome() {
  const { t } = useTranslation("dashboard");
  const friendlyError = useFriendlyError();
  const navigate = useNavigate();

  const { profile, adminInfo: isAdmin } = useAppBootstrap();

  /* ── grade banner (legacy users) ─────────────────────────────────── */
  const updateProfile = useMutation(api.profile.updateProfile);
  const [gradeBannerDismissed, setGradeBannerDismissed] = useState(false);
  useEffect(() => {
    try {
      setGradeBannerDismissed(localStorage.getItem("learnyx.gradeBanner.dismissed") === "true");
    } catch {
      // private mode — default to undismissed
    }
  }, []);
  const dismissGradeBanner = () => {
    setGradeBannerDismissed(true);
    try {
      localStorage.setItem("learnyx.gradeBanner.dismissed", "true");
    } catch {
      // already in-memory
    }
  };
  const pickGradeFromBanner = async (g: 9 | 10 | 11 | 12) => {
    try {
      await updateProfile({ gradeLevel: g });
      toast.success(t("home.gradeSaved", { defaultValue: "Got it — we'll show you Grade {{g}} resources first.", g: String(g) }));
      dismissGradeBanner();
    } catch (error) {
      toast.error(friendlyError(error, t("home.gradeSaveError", { defaultValue: "Could not save your grade." })));
    }
  };

  /* ── daily quote ─────────────────────────────────────────────────── */
  const quote = useQuery(api.quotes.getTodaysQuote);
  const ensureQuote = useAction(api.quotes.ensureTodaysQuote);
  const rebrandQuotes = useMutation(api.quotes.rebrandQuoteAuthors);
  const quoteSyncedRef = useRef(false);
  useEffect(() => {
    if (quoteSyncedRef.current) return;
    quoteSyncedRef.current = true;
    void ensureQuote().catch(() => {});
    void rebrandQuotes({ oldAuthor: "Nexus Academy", newAuthor: "Learnyx Academy ET 🇪🇹" }).catch(() => {});
  }, [ensureQuote, rebrandQuotes]);

  /* ── learning loop + memory engine ───────────────────────────────── */
  const nextAction = useQuery(api.learning.getNextAction);
  const mistakeStats = useQuery(api.learning.getMistakeStats);
  const memoryStats = useQuery(api.flashcards.getMemoryStats);

  /* ── daily challenge ─────────────────────────────────────────────── */
  const subjects = useQuery(api.subjects.getAll);
  const dailyChallenges = useQuery(api.dailyChallenge.getTodaysChallenges);
  const ensureChallenges = useAction(api.dailyChallenge.ensureDailyChallenges);
  const submitChallenge = useMutation(api.dailyChallenge.submitDailyChallenge);
  const challengesSyncedRef = useRef(false);
  useEffect(() => {
    if (challengesSyncedRef.current) return;
    challengesSyncedRef.current = true;
    void ensureChallenges().catch(() => {});
  }, [ensureChallenges]);

  const [challengeSubjectId, setChallengeSubjectId] = useState<string>("");
  const [challengeAnswer, setChallengeAnswer] = useState<number | null>(null);
  const [challengeSubmitting, setChallengeSubmitting] = useState(false);
  const activeChallenge = useMemo(() => {
    const list = dailyChallenges ?? [];
    return (
      list.find((c) => c.subjectId === (challengeSubjectId as never)) ??
      list.find((c) => !c.answered) ??
      list[0]
    );
  }, [dailyChallenges, challengeSubjectId]);

  const handleChallengePick = async (optionIndex: number) => {
    if (!activeChallenge || activeChallenge.answered || challengeSubmitting) return;
    setChallengeAnswer(optionIndex);
    setChallengeSubmitting(true);
    try {
      const result = await submitChallenge({
        subjectId: activeChallenge.subjectId as never,
        answer: optionIndex,
      });
      if (result.xpAwarded > 0) toast.success(t("home.challengeCorrect", { defaultValue: "Correct! +{{xp}} XP earned.", xp: String(result.xpAwarded) }));
      if (result.levelUp) toast.success(t("home.challengeLevelUp", { defaultValue: "Level up — you're now level {{n}}.", n: String(result.newLevel) }));
      for (const achievement of result.newAchievements) {
        toast.success(t("home.achievementUnlocked", { defaultValue: "Achievement unlocked: {{name}}", name: achievement.name }));
      }
    } catch (error) {
      toast.error(friendlyError(error, t("home.challengeError", { defaultValue: "Could not submit the challenge." })));
    } finally {
      setChallengeSubmitting(false);
      setChallengeAnswer(null);
    }
  };

  /* ── level / subscription / reminders ────────────────────────────── */
  const level = useQuery(api.xp.getMyLevel);
  const subscription = useQuery(api.subscriptions.getSubscriptionStatus);
  const reminder = useQuery(api.reminders.getReminderBanner);
  const syncReminders = useMutation(api.reminders.syncReminderSettings);
  const dismissReminder = useMutation(api.reminders.dismissReminder);
  const remindersSyncedRef = useRef(false);
  useEffect(() => {
    if (remindersSyncedRef.current) return;
    remindersSyncedRef.current = true;
    void syncReminders().catch(() => {});
  }, [syncReminders]);

  /* ── continue studying rail ──────────────────────────────────────── */
  const content = useQuery(api.content.getContent, { prioritizeSaved: true });
  const continueItems = useMemo(() => {
    const list = content ?? [];
    const saved = list.filter((item) => item.bookmarked).slice(0, 6);
    const rest = [...list]
      .filter((item) => !item.bookmarked)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 8);
    return [...saved, ...rest].slice(0, 10);
  }, [content]);

  /* ── stats ───────────────────────────────────────────────────────── */
  const streak = useQuery(api.studySessions.getStreak);
  const todos = useQuery(api.todos.list);
  const todayKey = localDateKey();
  const weekDays = useMemo(() => lastNDayWindows(7), []);
  const weekActivity = useQuery(api.studySessions.getWeekActivity, {
    days: weekDays as never,
  });
  const pendingTodoCount = useMemo(() => todos?.filter((todo) => !todo.isDone).length ?? 0, [todos]);
  const pendingTodos = useMemo(() => todos?.filter((todo) => !todo.isDone).slice(0, 4) ?? [], [todos]);
  const weekHours = useMemo(() => (weekActivity ?? []).reduce((sum, day) => sum + day.hours, 0), [weekActivity]);
  const maxWeekSeconds = useMemo(() => Math.max(...(weekActivity ?? []).map((day) => day.seconds), 1), [weekActivity]);

  const xpProgress = useMemo(() => {
    if (!level) return 0;
    return Math.max(0, Math.min(100, Math.round((level.progressToNext ?? 0) * 100)));
  }, [level]);

  const greetingKey = greetingKeyForHour();
  const firstName = profile?.displayName?.split(/\s+/)[0];
  const initials =
    (profile?.displayName ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "N";

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 sm:gap-6">
        <ScrollProgressBar />

        {/* ── GRADE BANNER ──────────────────────────────────────────── */}
        {profile && (profile.gradeLevel === null || profile.gradeLevel === undefined) && !gradeBannerDismissed ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-soft flex flex-col gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                <GraduationCap className="size-4" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="type-body font-bold">{t("home.gradeBannerTitle", { defaultValue: "What grade are you in?" })}</p>
                <p className="type-caption mt-0.5 text-muted-foreground">
                  {t("home.gradeBannerBody", {
                    defaultValue:
                      "Tell us your grade and we'll show you the right resources first. You can browse any grade later.",
                  })}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
              {[9, 10, 11, 12].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => void pickGradeFromBanner(g as 9 | 10 | 11 | 12)}
                  className="interactive-press min-h-8 shrink-0 cursor-pointer rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 text-xs font-bold text-amber-300 transition hover:bg-amber-400/20"
                >
                  {g}
                </button>
              ))}
              <button
                type="button"
                onClick={dismissGradeBanner}
                aria-label={t("home.gradeBannerDismiss", { defaultValue: "Dismiss — you can pick a grade anytime in Settings" })}
                title={t("home.gradeBannerDismiss", { defaultValue: "Dismiss — you can pick a grade anytime in Settings" })}
                className="interactive-press flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          </motion.div>
        ) : null}

        {/* ── HERO BAND — greeting + XP ring ─────────────────────────── */}
        <motion.section
          className="glass-panel relative overflow-hidden rounded-3xl p-5 sm:p-7"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-amber-400/10 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-16 size-56 rounded-full bg-emerald-400/[0.06] blur-3xl" />

          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                {profile ? (
                  <Avatar className="size-10 ring-2 ring-amber-400/30">
                    <AvatarImage src={profile.avatarUrl ?? undefined} />
                    <AvatarFallback className="bg-amber-400/15 type-caption font-extrabold text-amber-300">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                ) : null}
                <div className="min-w-0">
                  <p className="type-caption font-semibold text-muted-foreground">
                    {t(`home.greeting.${greetingKey}`)}
                    {firstName ? `, ${firstName}` : ""}
                  </p>
                  <p className="type-caption mt-0.5 text-muted-foreground/70">
                    {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
                  </p>
                </div>
              </div>
              <h1 className="hero-display mt-4 text-3xl sm:text-4xl">
                {t("home.heroTitle", { defaultValue: "Today's study plan" })}
              </h1>
              <p className="type-body mt-2 max-w-xl text-muted-foreground">
                {t("home.heroLede", {
                  defaultValue:
                    "One honest recommendation, one daily challenge, and the resources you saved — everything that matters today, nothing that doesn't.",
                })}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Link
                  to="/library"
                  className="cta-signature interactive-press inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-[0_8px_24px_-10px_var(--ring)]"
                >
                  <BookOpen className="size-4" aria-hidden />
                  {t("home.ctaLibrary", { defaultValue: "Browse the Library" })}
                </Link>
                <Link
                  to="/exam-prep"
                  className="interactive-press inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:border-amber-400/40"
                >
                  <Target className="size-4" aria-hidden />
                  {t("home.ctaExamPrep", { defaultValue: "Exam prep" })}
                </Link>
              </div>
            </div>

            {/* XP ring */}
            <div className="flex shrink-0 items-center gap-5 lg:flex-col lg:items-end">
              <div className="flex items-center gap-4">
                <StatRing value={xpProgress} size={92} stroke={7} />
                <div className="lg:text-right">
                  <p className="type-caption font-bold uppercase tracking-[0.16em] text-muted-foreground">
                    {t("home.levelLabel", { defaultValue: "Level" })}
                  </p>
                  <p className="type-h2 font-extrabold text-amber-300">{level?.currentLevel ?? "—"}</p>
                  <p className="type-caption text-muted-foreground">
                    {level ? `${level.totalXp} XP · ${level.xpToNext} ${t("home.xpToNext", { defaultValue: "to next" })}` : ""}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ── QUICK STATS ROW ───────────────────────────────────────── */}
        <motion.div
          className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <StatCard
            icon={Flame}
            tone="terracotta"
            label={t("home.statStreak", { defaultValue: "Streak" })}
            value={
              <span className="tabular-nums">
                <StatNumber value={streak?.currentStreak ?? 0} />
                <span className="type-caption ml-1 font-medium text-muted-foreground">{t("home.days", { defaultValue: "days" })}</span>
              </span>
            }
            sub={streak ? `${t("home.longest", { defaultValue: "longest" })} ${streak.longestStreak}` : undefined}
          />
          <StatCard
            icon={Clock}
            tone="teal"
            label={t("home.statThisWeek", { defaultValue: "This week" })}
            value={
              <span className="tabular-nums">
                <StatNumber value={weekHours} decimals={1} />
                <span className="type-caption ml-1 font-medium text-muted-foreground">{t("home.hours", { defaultValue: "hours" })}</span>
              </span>
            }
            sub={streak ? `${(streak.totalHoursStudied ?? 0).toFixed(1)} ${t("home.hoursAllTime", { defaultValue: "all time" })}` : undefined}
          />
          <StatCard
            icon={Brain}
            tone="forest"
            label={t("home.statDueCards", { defaultValue: "Cards due" })}
            value={<StatNumber value={memoryStats?.dueCards ?? 0} />}
            sub={
              memoryStats ? (
                <Link to="/flashcards" className="font-semibold text-emerald-300 hover:underline">
                  {t("home.reviewNow", { defaultValue: "Review now" })} →
                </Link>
              ) : undefined
            }
          />
          <StatCard
            icon={RotateCcw}
            tone="gold"
            label={t("home.statMistakesDue", { defaultValue: "Mistakes due" })}
            value={<StatNumber value={mistakeStats?.dueNow ?? 0} />}
            sub={
              mistakeStats && mistakeStats.open > 0 ? (
                <Link to="/mistakes" className="font-semibold text-amber-300 hover:underline">
                  {t("home.openMistakeLab", { defaultValue: "Open Mistake Lab" })} →
                </Link>
              ) : undefined
            }
          />
        </motion.div>

        {/* ── YOUR NEXT MOVE (the one obvious primary action) ────────── */}
        {nextAction ? (
          <motion.section
            aria-label={t("home.nextMoveAria", { defaultValue: "Recommended next study action" })}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.15 }}
            className="relative overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-br from-primary/[0.10] via-transparent to-transparent p-4 sm:p-5"
          >
            <div aria-hidden className="pointer-events-none absolute -left-16 -top-20 size-56 rounded-full bg-primary/[0.08] blur-3xl" />
            <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary shadow-[0_0_24px_-8px_rgba(230,167,46,0.55)]">
                {nextAction.type === "review_mistakes" ? (
                  <RotateCcw className="size-5" aria-hidden />
                ) : nextAction.type === "practice_topic" ? (
                  <Target className="size-5" aria-hidden />
                ) : nextAction.type === "diagnostic" ? (
                  <Lamp className="size-5" aria-hidden />
                ) : (
                  <Flame className="size-5" aria-hidden />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="type-caption font-bold uppercase tracking-[0.2em] text-amber-300/85">
                    {t("home.nextMove", { defaultValue: "Your next move" })}
                  </p>
                  <span className="type-caption rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                    ~{nextAction.etaMinutes} {t("home.minutes", { defaultValue: "min" })}
                  </span>
                  {mistakeStats && mistakeStats.dueNow > 0 ? (
                    <span className="type-caption rounded-full bg-amber-400/15 px-2 py-0.5 font-semibold text-amber-300">
                      {mistakeStats.dueNow} {t("home.dueForReview", { defaultValue: "due for review" })}
                    </span>
                  ) : null}
                  {memoryStats && memoryStats.dueCards > 0 ? (
                    <button
                      type="button"
                      onClick={() => navigate("/flashcards")}
                      className="type-caption cursor-pointer rounded-full bg-emerald-400/15 px-2 py-0.5 font-semibold text-emerald-300 transition-colors hover:bg-emerald-400/25"
                    >
                      {memoryStats.dueCards} {t("home.cardsDue", { defaultValue: "cards due" })}
                    </button>
                  ) : null}
                </div>
                <p className="type-h3 mt-1">{nextAction.title}</p>
                <p className="type-caption mt-0.5 text-muted-foreground">{nextAction.reason}</p>
              </div>
              <button
                type="button"
                onClick={() => navigate(nextAction.href)}
                className="cta-signature interactive-press group flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition hover:brightness-110"
              >
                {nextAction.cta}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </button>
            </div>
          </motion.section>
        ) : null}

        {/* ── CONTINUE STUDYING RAIL ─────────────────────────────────── */}
        <SectionCard
          title={t("home.continueTitle", { defaultValue: "Continue studying" })}
          icon={BookOpen}
          actions={
            <Link
              to="/library"
              className="type-caption inline-flex items-center gap-1 font-semibold text-amber-300/80 hover:text-amber-300"
            >
              {t("home.continueAll", { defaultValue: "All resources" })}
              <ChevronRight className="size-3" aria-hidden />
            </Link>
          }
          bodyClassName="p-0 sm:p-0"
        >
          {content === undefined ? (
            <div className="flex gap-3 overflow-hidden px-4 py-4 sm:px-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="shrink-0" style={{ width: 168 }}>
                  <SkeletonLine className="aspect-[3/4] w-full rounded-xl" />
                  <SkeletonLine className="mt-2 h-4 w-3/4" />
                </div>
              ))}
            </div>
          ) : continueItems.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={t("home.continueEmptyTitle", { defaultValue: "Nothing saved yet" })}
              body={t("home.continueEmptyBody", { defaultValue: "Save a textbook or past exam and it will wait for you here." })}
              action={
                <Link
                  to="/library"
                  className="interactive-press inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-semibold hover:border-amber-400/40"
                >
                  <BookOpen className="size-3.5" aria-hidden />
                  {t("home.ctaLibrary", { defaultValue: "Browse the Library" })}
                </Link>
              }
            />
          ) : (
            <div className="-mx-0 flex gap-3 overflow-x-auto px-4 py-4 [scrollbar-width:thin] sm:px-5">
              {continueItems.map((item) => (
                <ContinueCard key={item._id} item={item} />
              ))}
            </div>
          )}
        </SectionCard>

        {/* ── DAILY CHALLENGE + WEEK RHYTHM + TODOS ──────────────────── */}
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Daily challenge */}
          <SectionCard
            title={t("home.challengeTitle", { defaultValue: "Daily challenge" })}
            icon={Sparkles}
            className="lg:col-span-1"
          >
            {(dailyChallenges ?? []).length > 1 ? (
              <div className="mb-3 flex flex-wrap gap-1.5">
                {(dailyChallenges ?? []).map((c) => (
                  <button
                    key={c.subjectId}
                    type="button"
                    onClick={() => setChallengeSubjectId(c.subjectId)}
                    className={cn(
                      "interactive-press rounded-full px-2.5 py-1 type-caption font-semibold transition-colors",
                      activeChallenge?.subjectId === c.subjectId
                        ? "bg-amber-400/15 text-amber-300"
                        : "bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {c.subjectName}
                    {c.answered ? " ✓" : ""}
                  </button>
                ))}
              </div>
            ) : null}
            {activeChallenge ? (
              <>
                <p className="type-body font-semibold leading-snug">{activeChallenge.question}</p>
                <div className="mt-3 flex flex-col gap-2">
                  {activeChallenge.answered ? (
                    <div
                      className={cn(
                        "type-body flex items-start gap-2 rounded-xl p-3",
                        activeChallenge.answeredCorrectly
                          ? "bg-emerald-400/10 text-emerald-300"
                          : "bg-rose-400/10 text-rose-300",
                      )}
                    >
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>
                        {activeChallenge.answeredCorrectly
                          ? t("home.challengeDone", { defaultValue: "Answered correctly — see you tomorrow." })
                          : t("home.challengeMissed", { defaultValue: "Not this time — the explanation is waiting in your Mistake Lab." })}
                      </span>
                    </div>
                  ) : (
                    activeChallenge.options.map((option, index) => (
                      <button
                        key={index}
                        type="button"
                        disabled={challengeSubmitting}
                        onClick={() => void handleChallengePick(index)}
                        className="interactive-press min-h-11 cursor-pointer rounded-xl border border-border bg-card px-4 py-2 text-left text-sm font-medium transition-colors hover:border-amber-400/40 hover:bg-amber-400/[0.06] disabled:opacity-60"
                      >
                        <span className="mr-2 font-mono text-xs text-muted-foreground">{String.fromCharCode(65 + index)}.</span>
                        {option}
                      </button>
                    ))
                  )}
                </div>
                {activeChallenge.explanation ? (
                  <p className="type-caption mt-3 rounded-xl bg-muted p-3 leading-relaxed text-muted-foreground">
                    {activeChallenge.explanation}
                  </p>
                ) : null}
              </>
            ) : dailyChallenges === undefined ? (
              <div className="flex flex-col gap-2">
                <SkeletonLine className="h-5 w-5/6" />
                <SkeletonLine className="h-11 w-full" />
                <SkeletonLine className="h-11 w-full" />
              </div>
            ) : (
              <EmptyState
                icon={Sparkles}
                title={t("home.challengeEmptyTitle", { defaultValue: "Challenge is brewing" })}
                body={t("home.challengeEmptyBody", { defaultValue: "A fresh question per subject lands every morning." })}
              />
            )}
          </SectionCard>

          {/* Week rhythm */}
          <SectionCard title={t("home.weekTitle", { defaultValue: "This week's rhythm" })} icon={TrendingUp}>
            <div className="flex h-28 items-end justify-between gap-2">
              {(weekActivity ?? []).map((day) => {
                const height = day.seconds > 0 ? Math.max(8, Math.min(92, Math.round((day.seconds / maxWeekSeconds) * 100))) : 4;
                const label = new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" });
                const isToday = day.date === todayKey;
                const hours = day.hours >= 0.1 ? day.hours.toFixed(1) : null;
                return (
                  <div key={day.date} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5">
                    <span className="type-caption hidden text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 sm:block">
                      {hours ? `${hours}h` : ""}
                    </span>
                    <div
                      className={cn(
                        "w-full rounded-md transition-[height] duration-500",
                        isToday ? "bg-amber-400" : day.seconds > 0 ? "bg-emerald-400/45" : "bg-muted",
                      )}
                      style={{ height: `${height}px`, minHeight: 4 }}
                      title={`${day.date}: ${day.hours.toFixed(2)}h`}
                    />
                    <span className={cn("type-caption", isToday ? "font-bold text-amber-300" : "text-muted-foreground")}>
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3">
              <span className="type-caption text-muted-foreground">
                {weekHours.toFixed(1)} {t("home.hoursThisWeek", { defaultValue: "hours this week" })}
              </span>
              <Link to="/focus" className="type-caption font-semibold text-amber-300/80 hover:text-amber-300">
                {t("home.startFocus", { defaultValue: "Start a session" })} →
              </Link>
            </div>
          </SectionCard>

          {/* Todos */}
          <SectionCard
            title={t("home.todosTitle", { defaultValue: "Today's tasks" })}
            icon={ListTodo}
            actions={
              <Link to="/todos" className="type-caption font-semibold text-amber-300/80 hover:text-amber-300">
                {t("home.todosAll", { defaultValue: "All" })}
              </Link>
            }
          >
            {todos === undefined ? (
              <div className="flex flex-col gap-2">
                <SkeletonLine className="h-10 w-full" />
                <SkeletonLine className="h-10 w-full" />
              </div>
            ) : pendingTodos.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title={t("home.todosEmptyTitle", { defaultValue: "All clear" })}
                body={t("home.todosEmptyBody", { defaultValue: "No open tasks — a clean slate is a good place to start." })}
                action={
                  <Link
                    to="/todos"
                    className="interactive-press inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-semibold hover:border-amber-400/40"
                  >
                    {t("home.todosAdd", { defaultValue: "Plan tomorrow" })}
                  </Link>
                }
              />
            ) : (
              <div className="flex flex-col gap-2">
                {pendingTodos.map((todo) => (
                  <Link
                    key={todo._id}
                    to="/todos"
                    className="interactive-press flex min-h-11 items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2 transition-colors hover:border-amber-400/30"
                  >
                    <span className="size-2 shrink-0 rounded-full bg-amber-400/70" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{todo.text}</span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                ))}
                {pendingTodoCount > pendingTodos.length ? (
                  <p className="type-caption text-muted-foreground">
                    +{pendingTodoCount - pendingTodos.length} {t("home.todosMore", { defaultValue: "more open" })}
                  </p>
                ) : null}
              </div>
            )}
          </SectionCard>
        </div>

        {/* ── MY SCHOOL ──────────────────────────────────────────────── */}
        <StudentSchoolCard />

        {/* ── QUOTE + RECAP ──────────────────────────────────────────── */}
        {quote ? (
          <motion.figure
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.5 }}
            className="glass-panel flex items-start gap-4 rounded-2xl px-5 py-4"
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
              <Quote className="size-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <figcaption className="type-caption text-muted-foreground">{t("home.quoteToday", { defaultValue: "Today" })}</figcaption>
              <blockquote className="type-body-lg mt-1 text-foreground/90">{quote.text}</blockquote>
              {quote.author ? <p className="type-caption mt-1 text-muted-foreground">— {quote.author}</p> : null}
            </div>
          </motion.figure>
        ) : null}

        <WeeklyRecap />

        {/* ── TRIAL / SUBSCRIPTION BANNERS ───────────────────────────── */}
        <AnimatePresence>
          {subscription && subscription.status === "trial" ? (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4"
            >
              <div className="flex min-w-0 items-center gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                  <Crown className="size-4" aria-hidden />
                </div>
                <div className="min-w-0">
                  <p className="type-h3">
                    {t("home.trialTitle", {
                      defaultValue: "Free trial — {{n}} active day(s) left",
                      n: String(subscription.trialDaysRemaining),
                    })}
                  </p>
                  <p className="type-body truncate text-muted-foreground">
                    {t("home.trialBody", {
                      defaultValue: "Days you actually study count toward the trial. Premium unlocks past exams, plans and unlimited tutoring.",
                    })}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" className="rounded-xl interactive-press">
                <Link to="/upgrade">{t("home.trialCta", { defaultValue: "Go premium" })}</Link>
              </Button>
            </motion.div>
          ) : null}
          {subscription && subscription.status !== "trial" && subscription.needsUpgrade ? (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.08] px-5 py-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                    <Crown className="size-4" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <p className="type-h3">{t("home.trialEndedTitle", { defaultValue: "Your free trial has ended" })}</p>
                    <p className="type-body text-muted-foreground">
                      {t("home.trialEndedBody", { defaultValue: "Premium downloads and study plans are paused until you upgrade." })}
                    </p>
                  </div>
                </div>
                <Button asChild size="sm" className="rounded-xl interactive-press">
                  <Link to="/upgrade">{t("home.trialEndedCta", { defaultValue: "Upgrade now" })}</Link>
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* ── STREAK REMINDER ───────────────────────────────────────── */}
        <AnimatePresence>
          {reminder?.show ? (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4"
            >
              <div className="flex min-w-0 items-center gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                  <BellRing className="size-4" aria-hidden />
                </div>
                <div className="min-w-0">
                  <p className="type-h3">{t("home.reminderTitle", { defaultValue: "Keep your streak alive" })}</p>
                  <p className="type-body text-muted-foreground">
                    {t("home.reminderBody", { defaultValue: "You haven't logged a study session today — a 25-minute focus session is all it takes." })}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button asChild size="sm" className="rounded-xl interactive-press">
                  <Link to="/focus">{t("home.reminderCta", { defaultValue: "Start session" })}</Link>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-xl text-muted-foreground"
                  onClick={() => void dismissReminder().catch(() => {})}
                >
                  {t("home.reminderDismiss", { defaultValue: "Dismiss" })}
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <ScrollToTopButton />
      </div>
    </DashboardShell>
  );
}

/* ── Continue-studying mini card ──────────────────────────────────────── */

function ContinueCard({ item }: { item: LibraryItem }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate(`/read/${item._id}`)}
      className="interactive-press w-[168px] shrink-0 text-left"
      aria-label={`Open ${item.title}`}
    >
      <div
        className="relative flex aspect-[3/4] w-full flex-col justify-between overflow-hidden rounded-xl p-3 ring-1 ring-white/10 transition-transform hover:ring-amber-400/40"
        style={{ background: `linear-gradient(160deg, #26221A, #171511)` }}
      >
        <span
          className="rounded-md px-1.5 py-0.5 type-caption font-bold uppercase tracking-wide"
          style={{ background: "rgba(185,178,164,0.14)", color: "#B9B2A4", alignSelf: "flex-start" }}
        >
          G{item.grade}
        </span>
        <div>
          <p className="type-caption line-clamp-3 font-semibold leading-snug text-[#F4F0E7]">{item.title}</p>
          <p className="type-caption mt-1.5 text-[#B9B2A4]">{item.subjectName}</p>
        </div>
        {item.bookmarked ? (
          <span aria-hidden className="pointer-events-none absolute right-0 top-0 border-l-[14px] border-t-[14px] border-l-transparent border-t-amber-400/80" />
        ) : null}
      </div>
    </button>
  );
}
