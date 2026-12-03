// ═══════════════════════════════════════════════════════════════════════
// CalendarBoard — /calendar (Wave 4b rebuild)
//
// The old week-column page becomes a token-styled MONTH grid with honest
// per-day load, an exam countdown, and editors as BOTTOM SHEETS on mobile
// (dialogs on desktop). Same backend contract as src/pages/Calendar.tsx:
//
// BACKEND CONTRACT (identical refs + arg shapes):
//   calendar.listEvents   query { startAt, endAt } → (Doc<"calendarEvents"> & { subjectName })[]
//   calendar.createEvent  mut   { title, type, subjectId?, startAt, endAt }
//   calendar.deleteEvent  mut   { eventId }
//   subjects.getAll       query {}
//
// Note: the old page's "reminders" were plain `reminder`-type events in the
// listEvents result — no reminders.* backend queries existed, so none are
// introduced. Today's load / exam countdown / weekly stats are computed
// client-side from the same single subscription (no polling).
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Link2,
  Plus,
  Rocket,
  Target,
  Trash2,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, PageHeader, SkeletonLine, StatCard } from "@/components/ds/app";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";

type EventType = "study_block" | "exam" | "reminder" | "custom";
type EventRow = Doc<"calendarEvents"> & { subjectName: string | null };

const DAY_MS = 24 * 60 * 60 * 1000;

const TYPE_META: Record<EventType, { labelKey: string; labelDefault: string; classes: string; dot: string; icon: typeof Clock }> = {
  study_block: { labelKey: "legend.study", labelDefault: "study", classes: "border-primary/30 bg-primary/[0.06] text-primary", dot: "bg-primary", icon: Clock },
  exam: { labelKey: "legend.exam", labelDefault: "exam", classes: "border-rose-400/30 bg-rose-400/[0.06] text-rose-400", dot: "bg-rose-400", icon: AlertCircle },
  reminder: { labelKey: "legend.reminder", labelDefault: "reminder", classes: "border-amber-400/30 bg-amber-400/[0.06] text-amber-300", dot: "bg-amber-400", icon: Target },
  custom: { labelKey: "legend.custom", labelDefault: "custom", classes: "border-violet-400/30 bg-violet-400/[0.06] text-violet-400", dot: "bg-violet-400", icon: Zap },
};

/* ── date helpers (same math as the old page) ──────────────────────────── */

function startOfWeek(date: Date): Date {
  const day = date.getDay();
  const delta = day === 0 ? -6 : 1 - day;
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
  start.setHours(0, 0, 0, 0);
  return start;
}

function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function toLocalInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${h}:${min}`;
}

function formatDuration(ms: number): string {
  const minutes = Math.round(ms / (60 * 1000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

/** Monday-first 6×7 matrix of local midnights covering `monthAnchor`. */
function monthMatrix(monthAnchor: Date): Date[] {
  const first = new Date(monthAnchor.getFullYear(), monthAnchor.getMonth(), 1);
  const gridStart = startOfWeek(first);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    d.setHours(0, 0, 0, 0);
    return d;
  });
}

/* ── media query (mobile bottom sheet vs desktop dialog) ───────────────── */

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return isDesktop;
}

/* ── event draft ───────────────────────────────────────────────────────── */

interface EventDraft {
  title: string;
  type: EventType;
  subjectId: string;
  startAt: string;
  endAt: string;
}

/* ── page ──────────────────────────────────────────────────────────────── */

export default function CalendarBoard() {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["calendar", "common"]);
  const isDesktop = useIsDesktop();

  const [monthAnchor, setMonthAnchor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [detailEvent, setDetailEvent] = useState<EventRow | null>(null);
  const [agendaDay, setAgendaDay] = useState<Date | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const subjects = useQuery(api.subjects.getAll);

  const grid = useMemo(() => monthMatrix(monthAnchor), [monthAnchor]);
  const rangeStart = grid[0]!.getTime();
  const rangeEnd = grid[grid.length - 1]!.getTime() + DAY_MS;

  // ONE subscription for the visible month — args change only on month nav.
  const events = useQuery(api.calendar.listEvents, {
    startAt: rangeStart,
    endAt: rangeEnd,
  });

  const createEvent = useMutation(api.calendar.createEvent);
  const deleteEvent = useMutation(api.calendar.deleteEvent);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventRow[]>();
    for (const day of grid) map.set(day.toDateString(), []);
    for (const event of events ?? []) {
      const day = new Date(event.startAt).toDateString();
      const list = map.get(day) ?? [];
      list.push(event);
      map.set(day, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.startAt - b.startAt);
    return map;
  }, [events, grid]);

  // ── Today's events + study load ──
  const todayKey = new Date().toDateString();
  const todayEvents = eventsByDay.get(todayKey) ?? [];
  const todayStudyLoad = useMemo(
    () =>
      todayEvents.reduce((sum, e) => {
        if (e.endAt) return sum + (e.endAt - e.startAt);
        return sum + 60 * 60 * 1000; // default 1 hour
      }, 0),
    [todayEvents],
  );

  // ── Weekly stats (client-side, from the same subscription) ──
  const weeklyStats = useMemo(() => {
    const weekStart = startOfWeek(new Date()).getTime();
    const inWeek = (events ?? []).filter((e) => e.startAt >= weekStart && e.startAt < weekStart + 7 * DAY_MS);
    const studyBlocks = inWeek.filter((e) => e.type === "study_block");
    const exams = inWeek.filter((e) => e.type === "exam");
    const totalStudyTime = studyBlocks.reduce((sum, e) => {
      return sum + (e.endAt ? e.endAt - e.startAt : 60 * 60 * 1000);
    }, 0);
    return { sessions: studyBlocks.length, studyTime: totalStudyTime, exams: exams.length, totalEvents: inWeek.length };
  }, [events]);

  // ── Next exam countdown ──
  const nextExam = useMemo(() => {
    const exams = (events ?? []).filter((e) => e.type === "exam" && e.startAt > Date.now());
    if (exams.length === 0) return null;
    exams.sort((a, b) => a.startAt - b.startAt);
    return exams[0]!;
  }, [events]);
  const examDaysLeft = nextExam ? Math.ceil((nextExam.startAt - Date.now()) / DAY_MS) : null;

  // ── Handlers (identical mutation args) ──
  const openCreate = (day?: Date) => {
    const base = day ?? new Date();
    const start = day
      ? new Date(base.getFullYear(), base.getMonth(), base.getDate(), 9, 0)
      : new Date(base.getFullYear(), base.getMonth(), base.getDate(), base.getHours(), 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    setDraft({
      title: "",
      type: "custom",
      subjectId: "",
      startAt: toLocalInputValue(start),
      endAt: toLocalInputValue(end),
    });
    setCreating(true);
    setAgendaDay(null);
  };

  const handleSave = async () => {
    if (!draft) return;
    if (!draft.title.trim()) { toast.error(t("calendar:editor.errorTitle", { defaultValue: "Give the event a title." })); return; }
    const startAt = new Date(draft.startAt).getTime();
    const endAt = new Date(draft.endAt).getTime();
    if (!Number.isFinite(startAt)) { toast.error(t("calendar:editor.errorStart", { defaultValue: "Pick a start time." })); return; }
    if (!Number.isFinite(endAt) || endAt <= startAt) { toast.error(t("calendar:editor.errorEnd", { defaultValue: "End time must be after the start time." })); return; }
    setSaving(true);
    try {
      await createEvent({
        title: draft.title.trim(),
        type: draft.type,
        subjectId: draft.subjectId ? (draft.subjectId as never) : undefined,
        startAt,
        endAt,
      });
      toast.success(t("calendar:editor.saved", { defaultValue: "Event added to your calendar." }));
      setCreating(false);
      setDraft(null);
    } catch (error) {
      toast.error(friendlyError(error, t("calendar:editor.errorSave", { defaultValue: "Could not create the event." })));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (event: EventRow) => {
    setDeletingId(event._id);
    try {
      await deleteEvent({ eventId: event._id as never });
      toast.success(t("calendar:detail.deleted", { defaultValue: "Event removed." }));
      setDetailEvent(null);
    } catch (error) {
      toast.error(friendlyError(error, t("calendar:detail.errorDelete", { defaultValue: "Could not delete the event." })));
    } finally {
      setDeletingId(null);
    }
  };

  const monthLabel = monthAnchor.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  // Locale-aware weekday labels, Monday-first (matches the grid order).
  const weekdayLabels = useMemo(() => {
    const monday = startOfWeek(new Date());
    return Array.from({ length: 7 }, (_, i) =>
      new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i).toLocaleDateString(undefined, {
        weekday: "short",
      }),
    );
  }, []);

  const editorForm = draft ? (
    <EventEditorForm
      draft={draft}
      subjects={subjects ?? []}
      onChange={setDraft}
    />
  ) : null;

  const detailBody = detailEvent ? <EventDetail event={detailEvent} /> : null;

  const agendaBody = agendaDay ? (
    <DayAgenda
      day={agendaDay}
      events={eventsByDay.get(agendaDay.toDateString()) ?? []}
      onPick={(event) => { setAgendaDay(null); setDetailEvent(event); }}
      onAdd={() => openCreate(agendaDay)}
    />
  ) : null;

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <PageHeader
          eyebrow={t("calendar:eyebrow", { defaultValue: "schedule · calendar" })}
          eyebrowIcon={CalendarDays}
          title={
            <>
              {t("calendar:title.command", { defaultValue: "Student" })}{" "}
              <span className="text-gradient">{t("calendar:title.accent", { defaultValue: "Command Center" })}</span>
            </>
          }
          lede={t("calendar:lede", {
            defaultValue: "Your daily operating system — study blocks, exams, and your mission for today.",
          })}
          actions={
            <Button className="interactive-press min-h-11 rounded-xl px-4" onClick={() => openCreate()}>
              <Plus className="size-4" /> {t("calendar:newEvent", { defaultValue: "New event" })}
            </Button>
          }
        />

        {/* ── Today / exam / week stats ── */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            icon={Flame}
            tone="forest"
            label={t("calendar:mission.title", { defaultValue: "Today's mission" })}
            value={
              events === undefined ? (
                <SkeletonLine className="h-7 w-16" />
              ) : (
                formatDuration(todayStudyLoad)
              )
            }
            sub={
              todayEvents.length > 0
                ? t("calendar:mission.planned", {
                    defaultValue: "{{count}} event(s) planned for today",
                    count: todayEvents.length,
                  })
                : t("calendar:mission.free", { defaultValue: "no study blocks scheduled" })
            }
          />
          {nextExam && examDaysLeft !== null ? (
            <StatCard
              icon={Rocket}
              tone="terracotta"
              label={t("calendar:exam.title", { defaultValue: "Next exam" })}
              value={examDaysLeft}
              sub={t("calendar:exam.daysUntil", { defaultValue: "days until {{title}}", title: nextExam.title })}
            />
          ) : null}
          <StatCard
            icon={TrendingUp}
            tone="gold"
            label={t("calendar:week.title", { defaultValue: "This week" })}
            value={formatDuration(weeklyStats.studyTime)}
            sub={t("calendar:week.sub", {
              defaultValue: "{{sessions}} study · {{exams}} exam(s) · {{total}} events",
              sessions: weeklyStats.sessions,
              exams: weeklyStats.exams,
              total: weeklyStats.totalEvents,
            })}
          />
        </div>

        {/* ── Month nav + legend ── */}
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="interactive-press size-11 cursor-pointer text-muted-foreground sm:size-9"
              onClick={() => setMonthAnchor(new Date(monthAnchor.getFullYear(), monthAnchor.getMonth() - 1, 1))}
              aria-label={t("calendar:nav.prev", { defaultValue: "Previous month" })}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="interactive-press size-11 cursor-pointer text-muted-foreground sm:size-9"
              onClick={() => setMonthAnchor(new Date(monthAnchor.getFullYear(), monthAnchor.getMonth() + 1, 1))}
              aria-label={t("calendar:nav.next", { defaultValue: "Next month" })}
            >
              <ChevronRight className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={cn(
                "interactive-press ml-1 h-9 cursor-pointer rounded-lg type-caption sm:h-8",
                monthAnchor.getMonth() === new Date().getMonth() &&
                  monthAnchor.getFullYear() === new Date().getFullYear() &&
                  "border-amber-400/40 bg-amber-400/10 text-amber-300",
              )}
              onClick={() => {
                const d = new Date();
                setMonthAnchor(new Date(d.getFullYear(), d.getMonth(), 1));
              }}
            >
              {t("calendar:nav.today", { defaultValue: "Today" })}
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <CalendarDays className="size-4 text-amber-300" />
            <p className="type-body font-semibold tracking-tight">{monthLabel}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {(Object.keys(TYPE_META) as EventType[]).map((type) => (
              <span key={type} className="flex items-center gap-1.5 type-caption text-muted-foreground">
                <span className={cn("size-2 rounded-full", TYPE_META[type].dot)} />
                {t(`calendar:${TYPE_META[type].labelKey}`, { defaultValue: TYPE_META[type].labelDefault })}
              </span>
            ))}
          </div>
        </div>

        {/* ── Month grid ── */}
        {events === undefined ? (
          <div className="flex flex-col gap-2" aria-hidden>
            <SkeletonLine className="h-8 w-48 rounded-lg" />
            <SkeletonBlock6 />
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {/* Weekday header — Monday first */}
            <div className="grid grid-cols-7 gap-1.5">
              {weekdayLabels.map((label) => (
                <div key={label} className="pb-1 text-center type-mono text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground/60">
                  <span className="hidden sm:inline">{label}</span>
                  <span className="sm:hidden">{label[0]}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {grid.map((day, i) => {
                const key = day.toDateString();
                const dayEvents = eventsByDay.get(key) ?? [];
                const inMonth = day.getMonth() === monthAnchor.getMonth();
                const isToday = key === todayKey;
                const dayStudyTime = dayEvents.reduce((sum, e) => {
                  if (e.type === "study_block" && e.endAt) return sum + (e.endAt - e.startAt);
                  return sum;
                }, 0);
                const dots = dayEvents.slice(0, 4);
                return (
                  <motion.div
                    key={key}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: Math.min(i * 0.012, 0.3), ease: [0.22, 1, 0.36, 1] }}
                    className={cn(
                      "group relative flex min-h-11 flex-col rounded-lg border p-1 transition-colors sm:min-h-28 sm:rounded-xl sm:p-2",
                      inMonth
                        ? "border-border bg-card/60 hover:border-amber-400/30"
                        : "border-transparent bg-transparent opacity-40",
                      isToday && "border-amber-400/40 bg-amber-400/[0.05] shadow-[0_0_14px_-6px_rgb(251,191,36/0.6)]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          "flex size-6 items-center justify-center rounded-md type-mono text-[11px] font-bold sm:size-7 sm:text-xs",
                          isToday
                            ? "bg-primary text-primary-foreground shadow-[0_0_12px_-4px_rgb(251,191,36/0.5)]"
                            : inMonth
                              ? "text-foreground"
                              : "text-muted-foreground/60",
                        )}
                      >
                        {day.getDate()}
                      </span>
                      {/* Desktop: quick add on hover; mobile: opens agenda */}
                      <button
                        type="button"
                        onClick={() => openCreate(day)}
                        aria-label={t("calendar:aria.addFor", {
                          defaultValue: "Add event on {{date}}",
                          date: day.toLocaleDateString(),
                        })}
                        className="interactive-press hidden size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground sm:flex"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>

                    {/* Mobile: type dots */}
                    {dots.length > 0 && (
                      <div className="mt-1 flex items-center gap-1 sm:hidden" aria-hidden="true">
                        {dots.map((e) => (
                          <span key={e._id} className={cn("size-1.5 rounded-full", TYPE_META[e.type].dot)} />
                        ))}
                      </div>
                    )}

                    {/* Desktop: event chips */}
                    <div className="mt-1 hidden flex-1 flex-col gap-1 sm:flex">
                      {dayEvents.length > 0 && dayStudyTime > 0 && (
                        <p className="type-mono text-[9px] font-semibold text-amber-300/70">
                          {formatDuration(dayStudyTime)}
                        </p>
                      )}
                      {dayEvents.slice(0, 3).map((event) => {
                        const Icon = TYPE_META[event.type].icon;
                        return (
                          <button
                            key={event._id}
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setDetailEvent(event); }}
                            className={cn(
                              "interactive-press w-full cursor-pointer rounded-lg border px-1.5 py-1 text-left",
                              TYPE_META[event.type].classes,
                            )}
                          >
                            <span className="flex items-center gap-1">
                              <Icon className="size-2.5 shrink-0 opacity-70" />
                              <span className="truncate text-[10px] font-bold leading-3">{event.title}</span>
                            </span>
                            <span className="mt-0.5 block font-mono text-[8.5px] opacity-80">
                              {formatTime(event.startAt)}
                              {event.endAt ? `–${formatTime(event.endAt)}` : ""}
                            </span>
                          </button>
                        );
                      })}
                      {dayEvents.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setAgendaDay(day)}
                          className="cursor-pointer text-left type-mono text-[9px] text-muted-foreground hover:text-foreground"
                        >
                          +{dayEvents.length - 3} {t("calendar:more", { defaultValue: "more" })}
                        </button>
                      )}
                    </div>

                    {/* Whole-cell tap target for mobile agenda */}
                    <button
                      type="button"
                      onClick={() => setAgendaDay(day)}
                      aria-label={t("calendar:aria.agenda", {
                        defaultValue: "{{count}} events on {{date}}",
                        count: dayEvents.length,
                        date: day.toLocaleDateString(),
                      })}
                      className="absolute inset-0 cursor-pointer sm:hidden"
                    />
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Today's mission list ── */}
        <AnimatePresence>
          {!isDesktop && todayEvents.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="glass-panel flex flex-col gap-2 rounded-2xl p-4"
            >
              <p className="type-mono text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">
                {t("calendar:mission.listTitle", { defaultValue: "Today's mission" })}
              </p>
              {todayEvents.slice(0, 4).map((event) => {
                const Icon = TYPE_META[event.type].icon;
                return (
                  <button
                    key={event._id}
                    type="button"
                    onClick={() => setDetailEvent(event)}
                    className="interactive-press flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-left"
                  >
                    <Icon className={cn("size-3.5 shrink-0", TYPE_META[event.type].dot.replace("bg-", "text-"))} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">{event.title}</span>
                      <span className="block text-[10px] text-muted-foreground">
                        {formatTime(event.startAt)}{event.endAt ? ` – ${formatTime(event.endAt)}` : ""}
                      </span>
                    </span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                  </button>
                );
              })}
              {todayEvents.length > 4 && (
                <p className="type-caption text-muted-foreground">
                  + {todayEvents.length - 4} {t("calendar:mission.more", { defaultValue: "more" })}
                </p>
              )}
            </motion.section>
          )}
        </AnimatePresence>

        <p className="type-caption text-muted-foreground">
          {t("calendar:footnote", {
            defaultValue:
              "Study blocks are generated when you create an AI plan. Regenerating a plan replaces its blocks automatically.",
          })}
        </p>
      </div>

      {/* ── Editor: bottom sheet on mobile, dialog on desktop ── */}
      {isDesktop ? (
        <Dialog open={creating} onOpenChange={(open) => !open && setCreating(false)}>
          <DialogContent className="glass-panel rounded-2xl">
            <DialogHeader>
              <DialogTitle>{t("calendar:editor.title", { defaultValue: "New event" })}</DialogTitle>
              <DialogDescription>
                {t("calendar:editor.description", { defaultValue: "Exam date, reminder, or your own study block." })}
              </DialogDescription>
            </DialogHeader>
            {editorForm}
            <DialogFooter>
              <Button variant="outline" className="interactive-press rounded-xl" onClick={() => setCreating(false)}>
                {t("calendar:editor.cancel", { defaultValue: "Cancel" })}
              </Button>
              <Button className="interactive-press rounded-xl" onClick={() => void handleSave()} disabled={saving}>
                <Plus className="size-4" /> {t("calendar:editor.save", { defaultValue: "Add event" })}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : (
        <Sheet open={creating} onOpenChange={(open) => !open && setCreating(false)}>
          <SheetContent
            side="bottom"
            className="max-h-[88dvh] rounded-t-3xl border-border/60 p-0 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
          >
            <SheetHeader className="border-b border-border/60 px-5 pb-3 pt-4 text-left">
              <SheetTitle className="type-h3">{t("calendar:editor.title", { defaultValue: "New event" })}</SheetTitle>
              <p className="type-caption text-muted-foreground">
                {t("calendar:editor.description", { defaultValue: "Exam date, reminder, or your own study block." })}
              </p>
            </SheetHeader>
            <div className="max-h-[60dvh] overflow-y-auto px-5 py-4">
              {editorForm}
            </div>
            <div className="flex items-center gap-2 px-5 pb-2 pt-1">
              <Button variant="outline" className="interactive-press min-h-11 flex-1 rounded-xl" onClick={() => setCreating(false)}>
                {t("calendar:editor.cancel", { defaultValue: "Cancel" })}
              </Button>
              <Button className="interactive-press min-h-11 flex-1 rounded-xl" onClick={() => void handleSave()} disabled={saving}>
                <Plus className="size-4" /> {t("calendar:editor.save", { defaultValue: "Add event" })}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}

      {/* ── Event detail: bottom sheet on mobile, dialog on desktop ── */}
      {isDesktop ? (
        <Dialog open={detailEvent !== null} onOpenChange={(open) => !open && setDetailEvent(null)}>
          <DialogContent className="glass-panel rounded-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {detailEvent && <span className={cn("size-2.5 rounded-full", TYPE_META[detailEvent.type].dot)} />}
                {detailEvent?.title}
              </DialogTitle>
              <DialogDescription>
                {detailEvent
                  ? `${new Date(detailEvent.startAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · ${formatTime(detailEvent.startAt)}${detailEvent.endAt ? ` – ${formatTime(detailEvent.endAt)}` : ""}`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            {detailBody}
            <DialogFooter>
              <Button
                variant="outline"
                className="interactive-press rounded-xl text-muted-foreground hover:text-destructive"
                disabled={deletingId === detailEvent?._id}
                onClick={() => detailEvent && void handleDelete(detailEvent)}
              >
                <Trash2 className="size-4" /> {t("calendar:detail.delete", { defaultValue: "Delete" })}
              </Button>
              <Button variant="outline" className="interactive-press rounded-xl" onClick={() => setDetailEvent(null)}>
                {t("calendar:detail.close", { defaultValue: "Close" })}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : (
        <Sheet open={detailEvent !== null} onOpenChange={(open) => !open && setDetailEvent(null)}>
          <SheetContent
            side="bottom"
            className="max-h-[88dvh] rounded-t-3xl border-border/60 p-0 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
          >
            <SheetHeader className="border-b border-border/60 px-5 pb-3 pt-4 text-left">
              <SheetTitle className="flex items-center gap-2">
                {detailEvent && <span className={cn("size-2.5 shrink-0 rounded-full", TYPE_META[detailEvent.type].dot)} />}
                <span className="min-w-0 truncate">{detailEvent?.title}</span>
              </SheetTitle>
              <p className="type-caption text-muted-foreground">
                {detailEvent
                  ? `${new Date(detailEvent.startAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · ${formatTime(detailEvent.startAt)}${detailEvent.endAt ? ` – ${formatTime(detailEvent.endAt)}` : ""}`
                  : ""}
              </p>
            </SheetHeader>
            <div className="max-h-[60dvh] overflow-y-auto px-5 py-4">
              {detailBody}
              <div className="mt-4 flex items-center gap-2">
                <Button
                  variant="outline"
                  className="interactive-press min-h-11 flex-1 rounded-xl text-muted-foreground hover:text-destructive"
                  disabled={deletingId === detailEvent?._id}
                  onClick={() => detailEvent && void handleDelete(detailEvent)}
                >
                  <Trash2 className="size-4" /> {t("calendar:detail.delete", { defaultValue: "Delete" })}
                </Button>
                <Button variant="outline" className="interactive-press min-h-11 flex-1 rounded-xl" onClick={() => setDetailEvent(null)}>
                  {t("calendar:detail.close", { defaultValue: "Close" })}
                </Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      )}

      {/* ── Mobile day agenda (bottom sheet) ── */}
      <Sheet open={agendaDay !== null} onOpenChange={(open) => !open && setAgendaDay(null)}>
        <SheetContent
          side="bottom"
          className="max-h-[80dvh] rounded-t-3xl border-border/60 p-0 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
        >
          <SheetHeader className="border-b border-border/60 px-5 pb-3 pt-4 text-left">
            <SheetTitle>
              {agendaDay?.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
            </SheetTitle>
            <p className="type-caption text-muted-foreground">
              {agendaDay && (eventsByDay.get(agendaDay.toDateString()) ?? []).length === 0
                ? t("calendar:agenda.empty", { defaultValue: "Nothing scheduled — a clear day." })
                : t("calendar:agenda.subtitle", { defaultValue: "Tap an event for details." })}
            </p>
          </SheetHeader>
          <div className="max-h-[56dvh] overflow-y-auto px-5 py-4">{agendaBody}</div>
        </SheetContent>
      </Sheet>
    </DashboardShell>
  );
}

/* ── editor form (shared by dialog + sheet) ────────────────────────────── */

function EventEditorForm({
  draft,
  subjects,
  onChange,
}: {
  draft: EventDraft;
  subjects: { _id: string; name: string }[];
  onChange: (draft: EventDraft) => void;
}) {
  const { t } = useTranslation(["calendar", "common"]);
  return (
    <div className="flex flex-col gap-3">
      <Input
        value={draft.title}
        onChange={(e) => onChange({ ...draft, title: e.target.value })}
        placeholder={t("calendar:editor.titlePlaceholder", { defaultValue: "e.g. Mock exam — Grade 12 Physics" })}
        className="h-11 rounded-xl font-mono text-sm"
        aria-label={t("calendar:editor.titleLabel", { defaultValue: "Event title" })}
      />
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="type-caption font-semibold text-muted-foreground">
            {t("calendar:editor.type", { defaultValue: "Type" })}
          </span>
          <Select value={draft.type} onValueChange={(value) => onChange({ ...draft, type: value as EventType })}>
            <SelectTrigger className="h-11 rounded-xl font-mono text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="study_block">{t("calendar:type.study_block", { defaultValue: "Study block" })}</SelectItem>
              <SelectItem value="exam">{t("calendar:type.exam", { defaultValue: "Exam" })}</SelectItem>
              <SelectItem value="reminder">{t("calendar:type.reminder", { defaultValue: "Reminder" })}</SelectItem>
              <SelectItem value="custom">{t("calendar:type.custom", { defaultValue: "Custom" })}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="type-caption font-semibold text-muted-foreground">
            {t("calendar:editor.subject", { defaultValue: "Subject" })}
          </span>
          <Select value={draft.subjectId || "none"} onValueChange={(value) => onChange({ ...draft, subjectId: value === "none" ? "" : value })}>
            <SelectTrigger className="h-11 rounded-xl font-mono text-xs">
              <SelectValue placeholder={t("calendar:editor.subjectOptional", { defaultValue: "Optional" })} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t("calendar:editor.subjectNone", { defaultValue: "None" })}</SelectItem>
              {subjects.map((s) => (
                <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="type-caption font-semibold text-muted-foreground">
            {t("calendar:editor.start", { defaultValue: "Start" })}
          </span>
          <Input
            type="datetime-local"
            value={draft.startAt}
            onChange={(e) => onChange({ ...draft, startAt: e.target.value })}
            className="h-11 rounded-xl font-mono text-xs"
            aria-label={t("calendar:editor.start", { defaultValue: "Start" })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="type-caption font-semibold text-muted-foreground">
            {t("calendar:editor.end", { defaultValue: "End" })}
          </span>
          <Input
            type="datetime-local"
            value={draft.endAt}
            onChange={(e) => onChange({ ...draft, endAt: e.target.value })}
            className="h-11 rounded-xl font-mono text-xs"
            aria-label={t("calendar:editor.end", { defaultValue: "End" })}
          />
        </div>
      </div>
    </div>
  );
}

/* ── event detail body (shared) ────────────────────────────────────────── */

function EventDetail({ event }: { event: EventRow }) {
  const { t } = useTranslation(["calendar", "common"]);
  return (
    <div className="flex flex-col gap-2 py-1">
      <p className="flex items-center gap-2 type-mono uppercase tracking-[0.22em] text-muted-foreground">
        {t("calendar:detail.type", { defaultValue: "type" })}: {t(`calendar:${TYPE_META[event.type].labelKey}`, { defaultValue: TYPE_META[event.type].labelDefault })}
      </p>
      {event.subjectName ? (
        <p className="flex items-center gap-2 type-mono uppercase tracking-[0.22em] text-muted-foreground">
          {t("calendar:detail.subject", { defaultValue: "subject" })}: {event.subjectName}
        </p>
      ) : null}
      {event.endAt ? (
        <p className="flex items-center gap-2 type-mono uppercase tracking-[0.22em] text-muted-foreground">
          {t("calendar:detail.duration", { defaultValue: "duration" })}: {formatDuration(event.endAt - event.startAt)}
        </p>
      ) : null}
      {event.sourceStudyPlanId ? (
        <Link
          to="/plans"
          className="interactive-press flex items-center gap-2 font-semibold uppercase tracking-[0.22em] text-amber-300 hover:underline"
        >
          <Link2 className="size-3 text-amber-300/60" /> {t("calendar:detail.fromPlan", { defaultValue: "generated from an AI study plan — open plans" })}
        </Link>
      ) : null}
      {event.type === "study_block" && event.subjectName ? (
        <Link
          to="/flashcards"
          className="interactive-press flex items-center gap-2 font-semibold uppercase tracking-[0.22em] text-violet-400 hover:underline"
        >
          <Flame className="size-3 text-violet-400/60" /> {t("calendar:detail.flashcards", { defaultValue: "study flashcards for {{subject}}", subject: event.subjectName })}
        </Link>
      ) : null}
    </div>
  );
}

/* ── mobile day agenda body ────────────────────────────────────────────── */

function DayAgenda({
  day,
  events,
  onPick,
  onAdd,
}: {
  day: Date;
  events: EventRow[];
  onPick: (event: EventRow) => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation(["calendar", "common"]);
  if (events.length === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title={t("calendar:agenda.emptyTitle", { defaultValue: "A clear day" })}
        body={t("calendar:agenda.emptyBody", { defaultValue: "Nothing scheduled — block some study time?" })}
        action={
          <Button className="interactive-press min-h-11 rounded-xl" onClick={onAdd}>
            <Plus className="size-4" /> {t("calendar:agenda.add", { defaultValue: "Add event" })}
          </Button>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {events.map((event) => {
        const Icon = TYPE_META[event.type].icon;
        return (
          <button
            key={event._id}
            type="button"
            onClick={() => onPick(event)}
            className={cn(
              "interactive-press flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-left",
              TYPE_META[event.type].classes,
            )}
          >
            <Icon className="size-3.5 shrink-0 opacity-70" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold">{event.title}</span>
              <span className="mt-0.5 flex items-center gap-1 font-mono text-[10px] opacity-80">
                <Clock className="size-2.5" />
                {formatTime(event.startAt)}{event.endAt ? `–${formatTime(event.endAt)}` : ""}
              </span>
            </span>
            <ChevronRight className="size-3.5 shrink-0 opacity-60" />
          </button>
        );
      })}
      <Button variant="outline" className="interactive-press mt-1 min-h-11 rounded-xl" onClick={onAdd}>
        <Plus className="size-4" /> {t("calendar:agenda.add", { defaultValue: "Add event" })}
      </Button>
      <p className="type-caption text-muted-foreground/60">
        {day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
      </p>
    </div>
  );
}

/* ── grid skeleton ─────────────────────────────────────────────────────── */

function SkeletonBlock6() {
  return (
    <div className="grid grid-cols-7 gap-1.5" aria-hidden>
      {Array.from({ length: 35 }).map((_, i) => (
        <SkeletonLine key={i} className="h-11 rounded-lg sm:h-24" />
      ))}
    </div>
  );
}
