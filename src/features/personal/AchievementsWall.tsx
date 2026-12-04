// ═══════════════════════════════════════════════════════════════════════
// AchievementsWall — /achievements (Wave 4 rebuild, MERIDIAN identity)
//
// Same backend contract as the old Achievements page — nothing renamed:
//
//   achievements.getMyAchievements   { }  → definitions + earnedAt
//   xp.getMyLevel                    { }  → level · totalXp · progressToNext
//                                            · xpToNext · recentXp (dashboard
//                                            shell already reuses this query)
//
// Every achievement shows its exact requirement even when locked — no
// mystery boxes. Tier styling (bronze / silver / gold) restyled onto the
// MERIDIAN token hues. XP feed maps reasons through XP_REASON_LABELS.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  CalendarCheck,
  Flame,
  Footprints,
  HelpCircle,
  Layers,
  Lock,
  Map,
  Medal,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { DashboardShell } from "@/components/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { XP_REASON_LABELS } from "@/convex/constants";
import { EmptyState, PageHeader, ProgressBar, SectionCard } from "@/components/ds/app";
import { StatRing } from "@/components/ds";
import { cn } from "@/lib/utils";

// Icon name -> component map (matches the icon strings stored in
// ACHIEVEMENT_DEFINITIONS).
const ICONS: Record<string, typeof Trophy> = {
  Footprints,
  HelpCircle,
  CalendarCheck,
  Users,
  Flame,
  Target,
  Layers,
  Timer,
  Map,
  Zap,
};

// MERIDIAN tier styles — terracotta for bronze, silver for silver, heritage
// gold for gold. Same three tiers the backend stores.
const TIER_STYLES: Record<
  "bronze" | "silver" | "gold",
  { chip: string; icon: string; label: string; depth: string }
> = {
  bronze: {
    chip: "border-rose-400/25 bg-rose-400/10 text-rose-300",
    icon: "bg-rose-400/15 text-rose-300",
    label: "Bronze",
    depth: "shadow-[0_0_12px_-4px_rgb(192_101_79/0.4)]",
  },
  silver: {
    chip: "border-slate-300/25 bg-slate-300/10 text-slate-300",
    icon: "bg-slate-300/15 text-slate-300",
    label: "Silver",
    depth: "shadow-[0_0_12px_-4px_rgb(180_195_210/0.35)]",
  },
  gold: {
    chip: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    icon: "bg-amber-400/15 text-amber-300",
    label: "Gold",
    depth: "shadow-[0_0_16px_-4px_rgb(245_197_66/0.5)]",
  },
};

interface AchievementRow {
  id: string;
  name: string;
  description: string;
  icon: string;
  tier: "bronze" | "silver" | "gold";
  earnedAt: number | null;
}

interface LevelRow {
  totalXp: number;
  currentLevel: number;
  xpForNext: number;
  xpToNext: number;
  progressToNext: number;
  recentXp: Array<{ amount: number; reason: string; createdAt: number }>;
}

export default function AchievementsWall() {
  const { t } = useTranslation(["achievements", "common"]);
  const achievements = useQuery(api.achievements.getMyAchievements, {}) as
    | AchievementRow[]
    | undefined;
  const level = useQuery(api.xp.getMyLevel, {}) as LevelRow | undefined;

  const earnedCount = achievements?.filter((a) => a.earnedAt !== null).length ?? 0;
  const total = achievements?.length ?? 0;
  const progressPct = Math.round((level?.progressToNext ?? 0) * 100);

  return (
    <DashboardShell>
      <div className="relative flex flex-col gap-6">
        {/* Ambient gold wash */}
        <div
          className="pointer-events-none absolute -top-12 -right-6 size-48 rounded-full bg-amber-400/8 blur-[80px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute top-20 -left-10 size-36 rounded-full bg-amber-400/[0.05] blur-[64px]"
          aria-hidden="true"
        />

        <PageHeader
          eyebrow={t("achievements:eyebrow", { defaultValue: "gamification · progress" })}
          eyebrowIcon={Trophy}
          title={t("achievements:title", { defaultValue: "Achievements" })}
          lede={t("achievements:lede", {
            defaultValue:
              "Earned through real study — quizzes, focus, streaks, plans and daily challenges.",
          })}
        />

        {/* Level + XP summary */}
        <div className="grid gap-4 md:grid-cols-3">
          <motion.div
            className="glass-panel relative overflow-hidden rounded-2xl p-5 md:col-span-2"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          >
            <div
              className="pointer-events-none absolute -top-8 -right-8 size-32 rounded-full bg-amber-400/10 blur-[40px]"
              aria-hidden
            />
            <div className="relative flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex size-12 items-center justify-center rounded-2xl bg-amber-400/12 text-amber-300 shadow-[0_0_24px_-8px_rgb(251,191,36/0.4)]">
                  <Sparkles className="size-5" aria-hidden />
                </div>
                <div>
                  <p className="type-caption font-bold uppercase tracking-[0.18em] text-muted-foreground">
                    {t("achievements:levelLabel", { defaultValue: "level" })}
                  </p>
                  <p className="type-h2 tabular-nums text-gradient">
                    {level?.currentLevel ?? 1}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="type-caption font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  {t("achievements:totalXpLabel", { defaultValue: "total xp" })}
                </p>
                <p className="type-h2 mt-1 tabular-nums">{level?.totalXp ?? 0}</p>
              </div>
            </div>
            <div className="mt-5">
              <ProgressBar value={progressPct} tone="gold" />
              <p className="type-mono mt-2 text-muted-foreground">
                {t("achievements:xpToNext", {
                  defaultValue: "{{n}} XP to level {{next}}",
                  n: level?.xpToNext ?? 0,
                  next: (level?.currentLevel ?? 1) + 1,
                })}
              </p>
            </div>
          </motion.div>

          <motion.div
            className="glass-panel relative flex flex-col items-center justify-center gap-3 rounded-2xl p-5"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <StatRing
              value={total > 0 ? Math.round((earnedCount / total) * 100) : 0}
              size={76}
              stroke={7}
              label={`${earnedCount}/${total}`}
            />
            <div className="text-center">
              <p className="type-caption font-bold uppercase tracking-[0.18em] text-muted-foreground">
                {t("achievements:collected", { defaultValue: "collected" })}
              </p>
              <p className="type-caption mt-1 flex items-center justify-center gap-1.5 text-muted-foreground">
                <Medal className="size-3.5 text-amber-300" aria-hidden />
                {t("achievements:stillToUnlock", {
                  defaultValue: "{{n}} still to unlock",
                  n: Math.max(0, total - earnedCount),
                })}
              </p>
            </div>
          </motion.div>
        </div>

        {/* Achievements grid */}
        {achievements === undefined ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="glass-panel rounded-2xl p-5">
                <div className="size-11 animate-pulse rounded-xl bg-muted" />
                <div className="mt-4 h-4 w-3/4 animate-pulse rounded bg-muted" />
                <div className="mt-2 h-3 w-full animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : achievements.length === 0 ? (
          <SectionCard bodyClassName="p-0 sm:p-0">
            <EmptyState
              icon={Trophy}
              title={t("achievements:noneTitle", { defaultValue: "No achievements yet" })}
              body={t("achievements:noneBody", {
                defaultValue: "Start studying to unlock your first badge.",
              })}
              className="py-16"
            />
          </SectionCard>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {achievements.map((def, index) => {
              const Icon = ICONS[def.icon] ?? Trophy;
              const earned = def.earnedAt !== null;
              const tier = TIER_STYLES[def.tier];
              return (
                <motion.div
                  key={def.id}
                  initial={{ opacity: 0, y: 20, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: 0.4,
                    delay: 0.04 * Math.min(index, 12),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={cn(
                    "glass-panel relative flex flex-col rounded-2xl p-5 transition-all",
                    "hover-lift",
                    tier.depth,
                    earned
                      ? "shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
                      : "opacity-45",
                  )}
                >
                  {!earned && (
                    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-background/20">
                      <Lock className="size-6 text-muted-foreground/60" aria-hidden />
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={cn(
                        "flex size-11 items-center justify-center rounded-xl",
                        tier.icon,
                      )}
                    >
                      <Icon className="size-5" aria-hidden />
                    </div>
                    <Badge className={cn("border", tier.chip)}>{tier.label}</Badge>
                  </div>
                  <h3 className="type-body mt-4 font-semibold tracking-tight">{def.name}</h3>
                  <p className="type-body mt-1 flex-1 text-muted-foreground">{def.description}</p>
                  {earned ? (
                    <p className="type-caption mt-3 flex items-center gap-1.5 font-semibold uppercase tracking-wide text-amber-300">
                      <Flame className="size-3" aria-hidden />
                      {t("achievements:unlockedOn", {
                        defaultValue: "unlocked {{date}}",
                        date: new Date(def.earnedAt ?? 0).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        }),
                      })}
                    </p>
                  ) : (
                    <p className="type-caption mt-3 flex items-center gap-1.5 uppercase tracking-wide text-muted-foreground/70">
                      <Lock className="size-3" aria-hidden />
                      {t("achievements:locked", { defaultValue: "locked" })}
                    </p>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Recent XP feed */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          <SectionCard
            title={t("achievements:recentXpTitle", {
              defaultValue: "Recent XP · last 10 events",
            })}
            icon={Zap}
            actions={
              <span className="type-mono text-[10px] text-muted-foreground">
                +{level?.totalXp ?? 0} {t("achievements:totalXpLabel", { defaultValue: "total" })}
              </span>
            }
          >
            <div className="flex flex-col">
              {(level?.recentXp?.length ?? 0) === 0 ? (
                <p className="type-body py-4 text-center text-muted-foreground">
                  {t("achievements:noXpYet", {
                    defaultValue:
                      "Nothing yet — your first quiz, focus session or daily challenge will show up here.",
                  })}
                </p>
              ) : (
                level?.recentXp.slice(0, 10).map((event, index) => (
                  <div
                    key={`${event.createdAt}-${index}`}
                    className={cn(
                      "flex items-center justify-between gap-3 py-2.5",
                      index > 0 && "border-t border-white/5",
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className="type-mono flex size-8 items-center justify-center rounded-lg bg-amber-400/12 font-bold text-amber-300">
                        +{event.amount}
                      </div>
                      <div>
                        <p className="type-body font-semibold">
                          {XP_REASON_LABELS[event.reason] ?? event.reason}
                        </p>
                        <p className="type-caption uppercase tracking-wide text-muted-foreground">
                          {new Date(event.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                    <Map className="size-3.5 text-muted-foreground/40" aria-hidden />
                  </div>
                ))
              )}
            </div>
          </SectionCard>
        </motion.div>
      </div>
    </DashboardShell>
  );
}
