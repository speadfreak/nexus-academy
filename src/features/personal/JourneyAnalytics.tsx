// ═══════════════════════════════════════════════════════════════════════
// JourneyAnalytics — /journey (Wave 4 rebuild, MERIDIAN identity)
//
// Same backend contract as the old Journey page — ONE query, restyled:
//
//   journey.getJourney  { } → {
//     premiumAccess, hoursBySubject[{subjectId, subjectName, subjectStream?,
//       hours, sessions?}], quizTrend[{id, subjectName, subjectId, score,
//       total, pct, completedAt}], topicCompletion[{subjectId, subjectName,
//       completed, total, pct}], correlations[{topicId, topicName, grade,
//       subjects, contentTitles}]
//   }
//
// Charts stay on recharts (same lib) restyled with design tokens. Premium
// sections (trend / topic completion / correlations) keep the blur-gate +
// the SAME premium prompt reason ("premium_analytics") — no gating changes.
// Honest empty states per section; the page-level empty state (harness
// `?state=empty` or a fresh account) never invents data.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  Brain,
  Clock,
  Flame,
  Link2,
  Lock,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMemo, useState } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import { PremiumPrompt } from "@/components/PremiumPrompt";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, SectionCard, StatCard } from "@/components/ds/app";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

const AXIS_COLOR = "var(--muted-foreground)";
const GRID_COLOR = "var(--border)";

function PremiumBlur({
  locked,
  onUnlock,
  children,
}: {
  locked: boolean;
  onUnlock: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation(["journey", "common"]);
  if (!locked) return <>{children}</>;
  return (
    <div className="relative">
      <div className="pointer-events-none select-none blur-md" aria-hidden="true">
        {children}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-2xl bg-background/30 backdrop-blur-[1px]">
        <span className="type-mono flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.15em] text-amber-300">
          <Lock className="size-3" aria-hidden />{" "}
          {t("journey:premiumAnalytics", { defaultValue: "premium analytics" })}
        </span>
        <p className="type-body max-w-xs text-center text-muted-foreground">
          {t("journey:premiumBlurBody", {
            defaultValue:
              "Your real scores and completion are tracked here — unlock the full view with premium.",
          })}
        </p>
        <Button size="sm" className="interactive-press rounded-xl" onClick={onUnlock}>
          {t("journey:premiumBlurCta", { defaultValue: "See what premium includes" })}
        </Button>
      </div>
    </div>
  );
}

const TOOLTIP_STYLE: React.CSSProperties = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  color: "var(--popover-foreground)",
  fontSize: 12,
  fontFamily: "JetBrains Mono, monospace",
};

interface JourneyData {
  premiumAccess: boolean;
  hoursBySubject: Array<{
    subjectId: string;
    subjectName: string;
    subjectStream?: string;
    hours: number;
    sessions?: number;
  }>;
  quizTrend: Array<{
    id: string;
    subjectName: string;
    subjectId: string | null;
    score: number;
    total: number;
    pct: number;
    completedAt: number;
  }>;
  topicCompletion: Array<{
    subjectId: string;
    subjectName: string;
    completed: number;
    total: number;
    pct: number;
  }>;
  correlations: Array<{
    topicId: string;
    topicName: string;
    grade: number;
    subjects: string[];
    contentTitles?: string[];
  }>;
}

export default function JourneyAnalytics() {
  const { t } = useTranslation(["journey", "common"]);
  const journey = useQuery(api.journey.getJourney, {}) as JourneyData | undefined;
  const [analyticsPromptOpen, setAnalyticsPromptOpen] = useState(false);

  // The harness "empty" state returns [] for list-shaped fixtures — treat
  // arrays as "no data yet", never as a truthy payload.
  const data = Array.isArray(journey) ? null : journey ?? null;

  const heroStats = useMemo(() => {
    if (!data) return null;
    const totalHours = data.hoursBySubject.reduce((sum, e) => sum + e.hours, 0);
    const totalQuizzes = data.quizTrend.length;
    const avgScore =
      totalQuizzes > 0
        ? Math.round(data.quizTrend.reduce((sum, e) => sum + e.pct, 0) / totalQuizzes)
        : 0;
    // Most improved: compare last 3 vs first 3 quizzes
    const sorted = [...data.quizTrend].sort((a, b) => a.completedAt - b.completedAt);
    let mostImproved: { subject: string; improvement: number } | null = null;
    if (sorted.length >= 4) {
      const early = sorted.slice(0, 3);
      const late = sorted.slice(-3);
      const earlyAvg = early.reduce((s, e) => s + e.pct, 0) / early.length;
      const lateAvg = late.reduce((s, e) => s + e.pct, 0) / late.length;
      const improvement = Math.round(lateAvg - earlyAvg);
      if (improvement > 0) {
        mostImproved = {
          subject: late[late.length - 1]?.subjectName ?? "Quiz",
          improvement,
        };
      }
    }
    return { totalHours, totalQuizzes, avgScore, mostImproved };
  }, [data]);

  if (journey === undefined) {
    return (
      <DashboardShell>
        <div className="flex h-64 items-center justify-center">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
            className="size-5 rounded-full border-2 border-amber-400/30 border-t-amber-400"
          />
        </div>
      </DashboardShell>
    );
  }

  if (!data) {
    return (
      <DashboardShell>
        <div className="flex flex-col gap-6">
          <PageHeader
            eyebrow={t("journey:eyebrow", { defaultValue: "analytics · journey" })}
            eyebrowIcon={TrendingUp}
            title={t("journey:title", { defaultValue: "Your journey" })}
            lede={t("journey:subtitle", {
              defaultValue:
                "Every session, quiz, and milestone — charted honestly.",
            })}
          />
          <SectionCard bodyClassName="p-0 sm:p-0">
            <EmptyState
              icon={TrendingUp}
              title={t("journey:noActivityTitle", { defaultValue: "No activity yet" })}
              body={t("journey:noActivity", {
                defaultValue:
                  "No activity yet — start studying to see your journey chart.",
              })}
              className="py-16"
            />
          </SectionCard>
        </div>
      </DashboardShell>
    );
  }

  const hoursData = data.hoursBySubject.map((entry) => ({
    name: entry.subjectName,
    hours: entry.hours,
  }));

  const trendData = data.quizTrend.map((entry) => ({
    name: new Date(entry.completedAt).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }),
    pct: entry.pct,
    subject: entry.subjectName,
  }));

  return (
    <DashboardShell>
      <div className="relative flex flex-col gap-6">
        {/* Ambient gold wash */}
        <div
          className="pointer-events-none absolute -top-12 -left-8 size-44 rounded-full bg-amber-400/8 blur-[80px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-8 top-4 size-36 rounded-full bg-amber-400/[0.05] blur-[64px]"
          aria-hidden="true"
        />

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="relative"
        >
          <PageHeader
            eyebrow={t("journey:eyebrow", { defaultValue: "analytics · journey" })}
            eyebrowIcon={TrendingUp}
            title={t("journey:title", { defaultValue: "Your journey" })}
            lede={t("journey:lede", {
              defaultValue:
                "Real data from your sessions, quizzes and plans — not estimates.",
            })}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <span className="glass-chip type-mono flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px]">
              <Clock className="size-3 text-amber-300" aria-hidden />
              {heroStats
                ? t("journey:hoursStudied", {
                    defaultValue: "{{n}}h studied",
                    n: heroStats.totalHours.toFixed(1),
                  })
                : t("journey:noData", { defaultValue: "no data" })}
            </span>
            <span className="glass-chip type-mono flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px]">
              <Sparkles className="size-3 text-amber-300" aria-hidden />
              {t("journey:quizCount", {
                defaultValue: "{{n}} quizzes",
                n: heroStats?.totalQuizzes ?? 0,
              })}
            </span>
            {data.premiumAccess && (
              <span className="glass-chip type-mono flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] text-amber-300">
                <Zap className="size-3" aria-hidden />{" "}
                {t("journey:premiumActive", {
                  defaultValue: "premium analytics active",
                })}
              </span>
            )}
          </div>
        </motion.div>

        {/* Hero stats — visual hierarchy anchors */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: t("journey:statHours", { defaultValue: "Total hours" }),
              value: heroStats ? `${heroStats.totalHours.toFixed(1)}` : "0",
              unit: "h",
              icon: Clock,
              tone: "gold" as const,
            },
            {
              label: t("journey:statQuizzes", { defaultValue: "Quizzes taken" }),
              value: String(heroStats?.totalQuizzes ?? 0),
              unit: "",
              icon: Sparkles,
              tone: "gold" as const,
            },
            {
              label: t("journey:statAvg", { defaultValue: "Avg. score" }),
              value: heroStats ? `${heroStats.avgScore}` : "—",
              unit: "%",
              icon: Target,
              tone: (heroStats && heroStats.avgScore >= 70 ? "forest" : "gold") as
                | "forest"
                | "gold",
            },
            {
              label: heroStats?.mostImproved
                ? t("journey:statImproved", { defaultValue: "Most improved" })
                : t("journey:statTrending", { defaultValue: "Trending" }),
              value: heroStats?.mostImproved ? `+${heroStats.mostImproved.improvement}%` : "—",
              unit: "",
              icon: TrendingUp,
              tone: "gold" as const,
            },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.06 * i, ease: [0.22, 1, 0.36, 1] }}
            >
              <StatCard
                icon={stat.icon}
                label={stat.label}
                value={
                  <>
                    {stat.value}
                    {stat.unit ? <span className="type-caption ml-0.5">{stat.unit}</span> : null}
                  </>
                }
                tone={stat.tone}
                className="h-full"
              />
            </motion.div>
          ))}
        </div>

        {/* Hours per subject */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <SectionCard
            title={t("journey:hoursPerSubject", {
              defaultValue: "Hours studied per subject",
            })}
            icon={BookOpen}
            actions={
              <Badge className="glass-chip type-mono border-0 text-[10px] text-muted-foreground">
                {data.hoursBySubject.reduce((sum, entry) => sum + entry.hours, 0).toFixed(1)} h{" "}
                {t("journey:totalShort", { defaultValue: "total" })}
              </Badge>
            }
          >
            {hoursData.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-center">
                <Flame className="size-6 text-amber-300/30" aria-hidden />
                <p className="type-body mt-3 max-w-sm text-muted-foreground">
                  {t("journey:hoursEmpty", {
                    defaultValue:
                      "Log a focus session and your time-per-subject shows up here.",
                  })}
                </p>
              </div>
            ) : (
              <div className="mt-2 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hoursData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                      axisLine={{ stroke: GRID_COLOR }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--accent)" }} />
                    <Bar
                      dataKey="hours"
                      fill="var(--primary)"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={44}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>
        </motion.div>

        {/* Quiz trend */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <SectionCard
            title={t("journey:quizTrend", { defaultValue: "Quiz score trend" })}
            icon={TrendingUp}
          >
            <PremiumBlur
              locked={!data.premiumAccess}
              onUnlock={() => setAnalyticsPromptOpen(true)}
            >
              {trendData.length === 0 ? (
                <p className="type-body py-12 text-center text-muted-foreground">
                  {t("journey:trendEmpty", {
                    defaultValue:
                      "Take a quiz from the library or after a focus session to start your trend line.",
                  })}
                </p>
              ) : (
                <div className="mt-2 h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                        axisLine={{ stroke: GRID_COLOR }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(value) => [`${value}%`, "accuracy"]}
                        labelFormatter={(label, payload) =>
                          payload?.[0]?.payload?.subject
                            ? `${payload[0].payload.subject} · ${label}`
                            : label
                        }
                      />
                      <Line
                        type="monotone"
                        dataKey="pct"
                        stroke="var(--chart-2)"
                        strokeWidth={2}
                        dot={{ r: 3, fill: "var(--chart-2)", strokeWidth: 0 }}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </PremiumBlur>
          </SectionCard>
        </motion.div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Topic completion */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
          >
            <SectionCard
              title={t("journey:topicCompletion", { defaultValue: "Topic completion" })}
              icon={Target}
            >
              <PremiumBlur
                locked={!data.premiumAccess}
                onUnlock={() => setAnalyticsPromptOpen(true)}
              >
                {data.topicCompletion.length === 0 ? (
                  <p className="type-body py-12 text-center text-muted-foreground">
                    {t("journey:topicsEmpty", {
                      defaultValue:
                        "No syllabus topics exist yet. Add topics and generate plans to track completion.",
                    })}
                  </p>
                ) : (
                  <div className="mt-2 flex flex-col gap-4">
                    {data.topicCompletion.map((entry, i) => (
                      <motion.div
                        key={entry.subjectId}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.3, delay: 0.04 * i, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <div className="flex items-center justify-between">
                          <p className="type-body font-semibold">{entry.subjectName}</p>
                          <span className="type-caption text-muted-foreground">
                            {entry.completed}/{entry.total} · {entry.pct}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                          <motion.div
                            className="h-full rounded-full bg-gradient-to-r from-teal-400 to-amber-300"
                            initial={{ width: 0 }}
                            animate={{ width: `${entry.pct}%` }}
                            transition={{
                              duration: 0.8,
                              delay: 0.1 + 0.05 * i,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                          />
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </PremiumBlur>
            </SectionCard>
          </motion.div>

          {/* Topic correlations — discovery cards */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
          >
            <SectionCard
              title={t("journey:crossSubject", { defaultValue: "Cross-subject links" })}
              icon={Link2}
            >
              <PremiumBlur
                locked={!data.premiumAccess}
                onUnlock={() => setAnalyticsPromptOpen(true)}
              >
                {data.correlations.length === 0 ? (
                  <p className="type-body py-12 text-center text-muted-foreground">
                    {t("journey:linksEmpty", {
                      defaultValue:
                        "Topics shared across subjects appear here once content is linked — the AI uses these to teach related concepts together.",
                    })}
                  </p>
                ) : (
                  <div className="mt-2 flex flex-col gap-2.5">
                    {data.correlations.map((correlation, i) => (
                      <motion.div
                        key={correlation.topicId}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.3, delay: 0.05 * i, ease: [0.22, 1, 0.36, 1] }}
                        className="glass-soft rounded-xl px-3.5 py-3 hover-lift"
                      >
                        <p className="type-body flex items-center gap-2 font-semibold">
                          <Brain className="size-3.5 text-amber-300" aria-hidden />
                          {correlation.topicName}
                          <Badge className="glass-chip type-mono border-0 text-[9px] text-muted-foreground">
                            {t("journey:gradeN", {
                              defaultValue: "grade {{n}}",
                              n: correlation.grade,
                            })}
                          </Badge>
                        </p>
                        <p className="type-caption mt-1.5 flex items-center gap-1.5 text-muted-foreground">
                          <Link2 className="size-3" aria-hidden />
                          {correlation.subjects.join(" · ")}
                        </p>
                      </motion.div>
                    ))}
                  </div>
                )}
              </PremiumBlur>
            </SectionCard>
          </motion.div>
        </div>

        {/* Recent quiz history */}
        {data.premiumAccess && data.quizTrend.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <SectionCard
              title={t("journey:recentAttempts", { defaultValue: "Recent quiz attempts" })}
              icon={Sparkles}
            >
              <div className="mt-1 flex flex-col gap-1.5">
                {[...data.quizTrend].reverse().slice(0, 10).map((attempt, i) => (
                  <motion.div
                    key={attempt.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: 0.03 * i, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/40 bg-card/40 px-3.5 py-2.5 hover-lift"
                  >
                    <p className="type-body flex items-center gap-2 font-semibold">
                      <Sparkles className="size-3.5 text-amber-300" aria-hidden />
                      {attempt.subjectName}
                    </p>
                    <div className="flex items-center gap-3">
                      <span className="type-caption text-muted-foreground">
                        {relativeTime(attempt.completedAt)}
                      </span>
                      <span
                        className={cn(
                          "type-mono text-sm font-bold tabular-nums",
                          attempt.pct >= 70
                            ? "text-emerald-400"
                            : attempt.pct >= 50
                              ? "text-amber-300"
                              : "text-rose-400",
                        )}
                      >
                        {attempt.score}/{attempt.total} · {attempt.pct}%
                      </span>
                    </div>
                  </motion.div>
                ))}
              </div>
            </SectionCard>
          </motion.div>
        )}
      </div>

      <PremiumPrompt
        open={analyticsPromptOpen}
        onOpenChange={setAnalyticsPromptOpen}
        reason="premium_analytics"
      />
    </DashboardShell>
  );
}
