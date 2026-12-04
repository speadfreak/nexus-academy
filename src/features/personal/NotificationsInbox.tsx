// ═══════════════════════════════════════════════════════════════════════
// NotificationsInbox — /notifications (Wave 4b rebuild)
//
// The dedicated notifications surface, rebuilt as an inbox: PageHeader
// with honest unread counts, filter chips (All · Unread · Achievements),
// date buckets (Today / Yesterday / This week / Earlier), tap-to-expand
// rows, and the same extended actions. Type-specific icon tiles keep the
// old per-type gradient language, re-anchored to MERIDIAN tokens.
//
// BACKEND CONTRACT (identical refs + arg shapes to src/pages/Notifications.tsx):
//   notifications.getMyNotificationsExtended query {} → { notifications[], unreadCount, totalCount, byType }
//   notifications.markRead            mut { notificationId }
//   notifications.markAllRead         mut {}
//   notifications.deleteNotification  mut { notificationId }
//   notifications.clearReadNotifications mut {} → { deleted }
//
// ONE subscription, no polling. Row tap = expand + (if unread) markRead —
// navigation happens ONLY via the explicit "View" action on actionUrl,
// exactly like the old page.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Award,
  Bell,
  BellRing,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Flame,
  GitBranch,
  Heart,
  Inbox,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { ChipToggle, PageHeader, SkeletonLine } from "@/components/ds/app";
import { cn } from "@/lib/utils";

// ── Time helpers (preserved from the old page) ──────────────────────────

function timeAgo(ms: number): string {
  const seconds = Math.max(1, Math.floor((Date.now() - ms) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function fullDate(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function dateBucket(ms: number): "today" | "yesterday" | "thisWeek" | "earlier" {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOfWeek = startOfToday - (now.getDay() || 7 - 1) * 24 * 60 * 60 * 1000;
  if (ms >= startOfToday) return "today";
  if (ms >= startOfYesterday) return "yesterday";
  if (ms >= startOfWeek) return "thisWeek";
  return "earlier";
}

// ── Type metadata (same mapping as the old page / NotificationBell) ──────

type TypeMeta = {
  icon: typeof Trophy;
  gradient: string;
  glow: string;
  labelKey: string;
  labelDefault: string;
};

const TYPE_META: Record<string, TypeMeta> = {
  achievement: { icon: Trophy, gradient: "from-amber-400/30 to-orange-400/20", glow: "rgba(251, 191, 36, 0.45)", labelKey: "notif.type.achievement", labelDefault: "Achievement" },
  level_up: { icon: Zap, gradient: "from-emerald-400/30 to-teal-400/20", glow: "rgba(52, 211, 153, 0.45)", labelKey: "notif.type.levelUp", labelDefault: "Level up" },
  group_join: { icon: Users, gradient: "from-teal-400/30 to-teal-500/20", glow: "rgba(45, 212, 191, 0.45)", labelKey: "notif.type.group", labelDefault: "Group" },
  streak: { icon: Flame, gradient: "from-orange-400/30 to-red-400/20", glow: "rgba(249, 115, 22, 0.45)", labelKey: "notif.type.streak", labelDefault: "Streak" },
  plan_week: { icon: Sparkles, gradient: "from-violet-400/30 to-fuchsia-400/20", glow: "rgba(167, 139, 250, 0.45)", labelKey: "notif.type.plan", labelDefault: "Plan" },
  system: { icon: Bell, gradient: "from-white/15 to-white/5", glow: "rgba(255, 255, 255, 0.15)", labelKey: "notif.type.system", labelDefault: "System" },
  milestone: { icon: Award, gradient: "from-rose-400/30 to-pink-400/20", glow: "rgba(251, 113, 133, 0.45)", labelKey: "notif.type.milestone", labelDefault: "Milestone" },
  social: { icon: Heart, gradient: "from-pink-400/30 to-rose-400/20", glow: "rgba(244, 114, 182, 0.45)", labelKey: "notif.type.social", labelDefault: "Social" },
  update: { icon: GitBranch, gradient: "from-teal-400/30 to-teal-500/20", glow: "rgba(45, 212, 191, 0.45)", labelKey: "notif.type.update", labelDefault: "Update" },
  todo_due: { icon: Bell, gradient: "from-amber-400/30 to-amber-500/20", glow: "rgba(251, 191, 36, 0.45)", labelKey: "notif.type.todoDue", labelDefault: "Task" },
};

const DEFAULT_META: TypeMeta = {
  icon: Bell,
  gradient: "from-white/10 to-white/5",
  glow: "rgba(255, 255, 255, 0.1)",
  labelKey: "notif.type.generic",
  labelDefault: "Notification",
};

function metaFor(type: string): TypeMeta {
  return TYPE_META[type] ?? DEFAULT_META;
}

// ── Filters + buckets ───────────────────────────────────────────────────

type FilterTab = "all" | "unread" | "achievements";

type NotificationRow = {
  _id: string;
  type: string;
  title: string;
  body: string;
  readAt: number | null;
  createdAt: number;
  actionUrl: string | null;
};

// ── Page ────────────────────────────────────────────────────────────────

export default function NotificationsInbox() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const data = useQuery(api.notifications.getMyNotificationsExtended);
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);
  const deleteNotification = useMutation(api.notifications.deleteNotification);
  const clearReadNotifications = useMutation(api.notifications.clearReadNotifications);

  const [filter, setFilter] = useState<FilterTab>("all");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const notifications = (data?.notifications ?? []) as NotificationRow[];
  const unread = data?.unreadCount ?? 0;
  const total = data?.totalCount ?? 0;

  const filtered = useMemo(() => {
    if (filter === "unread") return notifications.filter((n) => n.readAt === null);
    if (filter === "achievements")
      return notifications.filter((n) => n.type === "achievement" || n.type === "level_up" || n.type === "milestone");
    return notifications;
  }, [notifications, filter]);

  const buckets = useMemo(() => {
    const out: Record<string, NotificationRow[]> = { today: [], yesterday: [], thisWeek: [], earlier: [] };
    for (const n of filtered) out[dateBucket(n.createdAt)]!.push(n);
    return out;
  }, [filtered]);

  const bucketLabels: Record<string, string> = {
    today: t("notif.bucket.today", { defaultValue: "Today" }),
    yesterday: t("notif.bucket.yesterday", { defaultValue: "Yesterday" }),
    thisWeek: t("notif.bucket.thisWeek", { defaultValue: "This week" }),
    earlier: t("notif.bucket.earlier", { defaultValue: "Earlier" }),
  };

  const handleRowClick = (notification: NotificationRow) => {
    if (notification.readAt === null) {
      void markRead({ notificationId: notification._id as never }).catch(() => {});
    }
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(notification._id)) next.delete(notification._id);
      else next.add(notification._id);
      return next;
    });
  };

  const handleViewClick = (notification: NotificationRow, e: React.MouseEvent) => {
    e.stopPropagation();
    const url = notification.actionUrl;
    if (!url || url === "/" || url === "") return;
    navigate(url);
  };

  const handleMarkAll = async () => {
    await markAllRead().catch(() => {});
    toast.success(t("notif.toast.markAll", { defaultValue: "All notifications marked as read." }));
  };

  const handleDismiss = async (id: Id<"notifications">, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteNotification({ notificationId: id as never });
      setExpanded((prev) => {
        const next = new Set(prev);
        next.delete(id as string);
        return next;
      });
      toast.success(t("notif.toast.dismissed", { defaultValue: "Notification dismissed." }));
    } catch {
      toast.error(t("notif.toast.dismissError", { defaultValue: "Could not dismiss this notification." }));
    }
  };

  const handleClearRead = async () => {
    try {
      const result = await clearReadNotifications({});
      if (result && result.deleted > 0) {
        toast.success(t("notif.toast.cleared", {
          defaultValue: "{{count}} read notification(s) cleared.",
          count: result.deleted,
        }));
      } else {
        toast.info(t("notif.toast.nothingToClear", {
          defaultValue: "Nothing to clear — no read notifications older than 30 days.",
        }));
      }
    } catch {
      toast.error(t("notif.toast.clearError", { defaultValue: "Could not clear read notifications." }));
    }
  };

  const hasActionable = (n: NotificationRow) =>
    Boolean(n.actionUrl) && n.actionUrl !== "/" && n.actionUrl !== "";

  const loading = data === undefined;
  const achievementsCount =
    (data?.byType?.achievement ?? 0) + (data?.byType?.level_up ?? 0) + (data?.byType?.milestone ?? 0);

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <PageHeader
          eyebrow={t("notif.eyebrow", { defaultValue: "// activity" })}
          eyebrowIcon={unread > 0 ? BellRing : Inbox}
          title={t("notif.title", { defaultValue: "Notifications" })}
          lede={
            unread > 0
              ? t("notif.lede.unread", {
                  defaultValue: "{{unread}} unread item(s) · {{total}} total",
                  unread,
                  total,
                })
              : t("notif.lede.caughtUp", { defaultValue: "All caught up · {{total}} total", total })
          }
          actions={
            unread > 0 ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleMarkAll()}
                className="interactive-press min-h-11 cursor-pointer gap-1.5 rounded-xl border-primary/20 px-3 text-primary hover:bg-primary/10 sm:min-h-9"
              >
                <CheckCheck className="size-3.5" /> {t("notif.markAll", { defaultValue: "Mark all read" })}
              </Button>
            ) : null
          }
        />

        {/* Filter chips */}
        {total > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <ChipToggle active={filter === "all"} onClick={() => setFilter("all")} count={total}>
              {t("notif.filter.all", { defaultValue: "All" })}
            </ChipToggle>
            <ChipToggle active={filter === "unread"} onClick={() => setFilter("unread")} count={unread}>
              {t("notif.filter.unread", { defaultValue: "Unread" })}
            </ChipToggle>
            <ChipToggle active={filter === "achievements"} onClick={() => setFilter("achievements")} count={achievementsCount}>
              {t("notif.filter.achievements", { defaultValue: "Achievements" })}
            </ChipToggle>
          </div>
        )}

        {/* Feed */}
        <div className="flex flex-col gap-4">
          {loading ? (
            <div className="flex flex-col gap-2" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <SkeletonLine key={i} className="h-20 rounded-2xl" />
              ))}
            </div>
          ) : total === 0 ? (
            <CaughtUpState />
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card/60 px-6 py-12 text-center">
              <p className="type-body font-semibold text-foreground/80">
                {t("notif.emptyFiltered.title", {
                  defaultValue:
                    "No {{filter}} notifications",
                  filter:
                    filter === "unread"
                      ? t("notif.filter.unread", { defaultValue: "unread" })
                      : filter === "achievements"
                        ? t("notif.filter.achievementWord", { defaultValue: "achievement" })
                        : "",
                })}
              </p>
              <p className="type-caption mt-1.5 text-muted-foreground">
                {filter === "unread"
                  ? t("notif.emptyFiltered.unreadBody", { defaultValue: "Every notification has been read. Nice work." })
                  : t("notif.emptyFiltered.body", { defaultValue: "Switch filters to see other activity." })}
              </p>
            </div>
          ) : (
            (Object.keys(buckets) as (keyof typeof buckets)[])
              .filter((b) => buckets[b]!.length > 0)
              .map((bucket) => (
                <motion.div
                  key={bucket}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col gap-2"
                >
                  <p className="type-mono text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground/70">
                    {bucketLabels[bucket]}
                  </p>
                  <div className="flex flex-col gap-2">
                    <AnimatePresence initial={false}>
                      {buckets[bucket]!.map((notification) => {
                        const meta = metaFor(notification.type);
                        const Icon = meta.icon;
                        const isUnread = notification.readAt === null;
                        const isExpanded = expanded.has(notification._id);
                        const actionable = hasActionable(notification);
                        return (
                          <motion.div
                            key={notification._id}
                            layout
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: -8, height: 0, marginBottom: 0 }}
                            transition={{ duration: 0.18 }}
                            onClick={() => handleRowClick(notification)}
                            className={cn(
                              "group relative flex cursor-pointer items-start gap-3 rounded-2xl border px-3.5 py-3.5 transition-colors sm:gap-4 sm:px-5",
                              isUnread
                                ? "border-primary/20 bg-primary/[0.06] hover:border-primary/40 hover:bg-primary/[0.1]"
                                : "border-border bg-card/60 hover:border-amber-400/25 hover:bg-card",
                            )}
                          >
                            {/* Type icon */}
                            <div
                              className={cn(
                                "relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br sm:size-11",
                                meta.gradient,
                              )}
                              style={{ boxShadow: isUnread ? `0 0 16px -4px ${meta.glow}` : undefined }}
                            >
                              <Icon className="size-4 text-foreground sm:size-5" />
                              {isUnread && (
                                <span
                                  className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-primary"
                                  style={{ boxShadow: "0 0 6px var(--primary)" }}
                                />
                              )}
                            </div>

                            {/* Content */}
                            <div className="min-w-0 flex-1 pr-7">
                              <div className="flex min-w-0 items-center gap-2">
                                <p
                                  className={cn(
                                    "min-w-0 flex-1 truncate text-sm font-bold",
                                    isUnread ? "text-foreground" : "text-foreground/80",
                                  )}
                                >
                                  {notification.title}
                                </p>
                                <span
                                  className={cn(
                                    "hidden shrink-0 rounded-md bg-gradient-to-r px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider sm:inline-flex",
                                    meta.gradient,
                                  )}
                                >
                                  {t(meta.labelKey, { defaultValue: meta.labelDefault })}
                                </span>
                              </div>
                              <p
                                className={cn(
                                  "mt-1 text-sm leading-5 text-muted-foreground",
                                  isExpanded ? "line-clamp-none" : "line-clamp-2",
                                )}
                              >
                                {notification.body}
                              </p>
                              <p className="mt-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground/70">
                                {timeAgo(notification.createdAt)}
                                {actionable && !isExpanded && (
                                  <span className="flex items-center gap-0.5 text-primary/80">
                                    <ChevronRight className="size-2.5" /> {t("notif.expand", { defaultValue: "tap to expand" })}
                                  </span>
                                )}
                                {isExpanded && (
                                  <span className="flex items-center gap-0.5 text-muted-foreground/60">
                                    <ChevronDown className="size-2.5" /> {t("notif.collapse", { defaultValue: "tap to collapse" })}
                                  </span>
                                )}
                              </p>

                              {/* Expanded detail */}
                              <AnimatePresence initial={false}>
                                {isExpanded && (
                                  <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: "auto" }}
                                    exit={{ opacity: 0, height: 0 }}
                                    transition={{ duration: 0.2 }}
                                    className="overflow-hidden"
                                  >
                                    <div className="mt-3 rounded-xl border border-border bg-card/60 p-3">
                                      <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground/70">
                                        {fullDate(notification.createdAt)}
                                      </p>
                                      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                                        {notification.body}
                                      </p>
                                      {actionable && (
                                        <button
                                          onClick={(e) => handleViewClick(notification, e)}
                                          className="interactive-press mt-3 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 font-mono text-[11px] font-bold uppercase tracking-wider text-primary transition-colors hover:bg-primary/20"
                                        >
                                          {t("notif.view", { defaultValue: "View" })}
                                          <ExternalLink className="size-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>

                            {/* Dismiss — always reachable on touch, hover-reveal on desktop */}
                            <button
                              onClick={(e) => void handleDismiss(notification._id as Id<"notifications">, e)}
                              title={t("notif.dismiss", { defaultValue: "Dismiss" })}
                              aria-label={t("notif.dismiss", { defaultValue: "Dismiss notification" })}
                              className="interactive-press absolute right-2.5 top-2.5 flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive sm:size-6 sm:opacity-0 sm:group-hover:opacity-100"
                            >
                              <X className="size-3.5" />
                            </button>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                </motion.div>
              ))
          )}
        </div>

        {/* Footer actions */}
        {total > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4"
          >
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground/60">
              {t("notif.showing", { defaultValue: "showing {{filtered}} of {{total}}", filtered: filtered.length, total })}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleClearRead()}
              className="interactive-press h-9 min-h-9 cursor-pointer gap-1.5 rounded-lg px-2.5 font-mono text-[11px] text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" /> {t("notif.clearRead", { defaultValue: "Clear read (older than 30d)" })}
            </Button>
          </motion.div>
        )}
      </div>
    </DashboardShell>
  );
}

// ── Page empty state (preserved mood, token styling) ────────────────────

function CaughtUpState() {
  const { t } = useTranslation();
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-3xl border border-emerald-400/15 bg-emerald-400/[0.03] px-6 py-16 text-center"
    >
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 16 }}
        className="relative mx-auto flex size-20 items-center justify-center"
      >
        <div className="absolute inset-0 rounded-3xl bg-emerald-400/20 blur-2xl" />
        <div className="relative flex size-20 items-center justify-center rounded-3xl border border-emerald-400/20 bg-emerald-400/[0.06]">
          <CheckCheck className="size-10 text-emerald-300" />
        </div>
      </motion.div>
      <p className="type-h3 mt-6 font-extrabold tracking-tight text-foreground/90">
        {t("notif.emptyAll.title", { defaultValue: "You're all caught up" })}
      </p>
      <p className="type-body mx-auto mt-2 max-w-md leading-6 text-muted-foreground">
        {t("notif.emptyAll.body", {
          defaultValue:
            "Achievements, level-ups, streaks, study plan reminders, and group activity will show up here. We never push anything to your phone — check back whenever you want.",
        })}
      </p>
    </motion.div>
  );
}
