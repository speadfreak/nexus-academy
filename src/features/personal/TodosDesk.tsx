// ═══════════════════════════════════════════════════════════════════════
// TodosDesk — /todos (Wave 4b rebuild)
//
// The old single list becomes a "desk": a quick-add composer on top, then
// the day sorted into honest sections (Overdue → Today → Upcoming →
// Someday) with a Done tray at the bottom. Filter chips jump between
// sections; everything else is the same task board.
//
// BACKEND CONTRACT (identical refs + arg shapes to src/pages/Todos.tsx):
//   todos.list      query  {} → (Doc<"todos"> & { subjectName })[]  — server-sorted
//   todos.create    mut    { text, subjectId?, priority?, dueDate?, contentId? }
//   todos.toggleDone mut   { todoId }
//   todos.remove    mut    { todoId }
//   todos.update    mut    { todoId, text?, priority?, dueDate?, contentId? }
//   subjects.getAll query  {} → Subject[]
//
// Subscription discipline: ONE todos.list subscription ({}); grouping,
// overdue math and filters are client-side. No polling. The timer never
// touches the server — todo state is realtime via the single subscription.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarClock,
  Check,
  ChevronDown,
  ListChecks,
  Plus,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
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
import {
  ChipToggle,
  EmptyState,
  PageHeader,
  SkeletonLine,
  StatCard,
} from "@/components/ds/app";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";

type TodoRow = Doc<"todos"> & { subjectName?: string | null };

/* ── priority (server allows low | medium | high; tolerate unknown) ───── */

const PRIORITIES = ["low", "medium", "high"] as const;
type Priority = (typeof PRIORITIES)[number];

function asPriority(value: string): Priority {
  return (PRIORITIES as readonly string[]).includes(value) ? (value as Priority) : "medium";
}

const PRIORITY_DOT: Record<Priority, string> = {
  low: "bg-muted-foreground/40",
  medium: "bg-amber-400",
  high: "bg-rose-400",
};

const PRIORITY_GLOW: Record<Priority, string> = {
  low: "",
  medium: "shadow-[0_0_8px_2px_rgb(251_191_36/0.35)]",
  high: "shadow-[0_0_8px_2px_rgb(251_113_133/0.4)]",
};

/* ── due-date helpers (local day math, i18n labels) ───────────────────── */

function startOfToday(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

type DueBucket = "overdue" | "today" | "upcoming" | "someday";

function dueBucketFor(dueMs: number, todayStart: number): DueBucket {
  const day = new Date(dueMs);
  day.setHours(0, 0, 0, 0);
  const diffDays = Math.round((day.getTime() - todayStart) / 86_400_000);
  if (diffDays < 0) return "overdue";
  if (diffDays === 0) return "today";
  return "upcoming";
}

/** Human due label — "today", "tomorrow", "3d overdue", "in 4d". */
function useDueLabel() {
  const { t } = useTranslation("todos");
  return useCallback(
    (dueMs: number): string => {
      const today = startOfToday();
      const due = new Date(dueMs);
      due.setHours(0, 0, 0, 0);
      const diffDays = Math.round((due.getTime() - today) / 86_400_000);
      if (diffDays === 0) return t("due.today", { defaultValue: "today" });
      if (diffDays === 1) return t("due.tomorrow", { defaultValue: "tomorrow" });
      if (diffDays < 0)
        return t("due.overdue", {
          defaultValue: "{{days}}d overdue",
          days: Math.abs(diffDays),
        });
      return t("due.inDays", { defaultValue: "in {{days}}d", days: diffDays });
    },
    [t],
  );
}

/* ── completion burst (kept from the old page) ────────────────────────── */

function CompletionBurst({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0.8, scale: 0.5 }}
          animate={{ opacity: 0, scale: 2.2 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 -m-2 rounded-full bg-amber-400/20"
        />
      )}
    </AnimatePresence>
  );
}

/* ── section meta ─────────────────────────────────────────────────────── */

const SECTIONS = ["overdue", "today", "upcoming", "someday", "done"] as const;
type SectionId = (typeof SECTIONS)[number];

/* ── page ─────────────────────────────────────────────────────────────── */

export default function TodosDesk() {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["todos", "common"]);
  const dueLabel = useDueLabel();
  const todayStart = useMemo(() => startOfToday(), []);

  // ── Backend (same refs/args as the old page) ──
  const todos = useQuery(api.todos.list);
  const create = useMutation(api.todos.create);
  const toggleDone = useMutation(api.todos.toggleDone);
  const remove = useMutation(api.todos.remove);
  const update = useMutation(api.todos.update);
  const subjects = useQuery(api.subjects.getAll);

  // ── Composer state ──
  const [text, setText] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [justCompleted, setJustCompleted] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "open" | "done">("all");
  const [doneOpen, setDoneOpen] = useState(false);

  const pending = useMemo(() => todos?.filter((t) => !t.isDone) ?? [], [todos]);
  const done = useMemo(() => todos?.filter((t) => t.isDone) ?? [], [todos]);

  const overdueCount = useMemo(
    () =>
      pending.filter((t) => t.dueDate && dueBucketFor(t.dueDate, todayStart) === "overdue").length,
    [pending, todayStart],
  );

  const sections = useMemo(() => {
    const buckets: Record<SectionId, TodoRow[]> = {
      overdue: [],
      today: [],
      upcoming: [],
      someday: [],
      done: [],
    };
    for (const todo of pending) {
      if (!todo.dueDate) buckets.someday.push(todo);
      else buckets[dueBucketFor(todo.dueDate, todayStart)].push(todo);
    }
    buckets.done = done;
    return buckets;
  }, [pending, done, todayStart]);

  const handleAdd = useCallback(async () => {
    const value = text.trim();
    if (!value) return;
    try {
      await create({
        text: value,
        subjectId: (subjectId || undefined) as never,
        priority: (priority || undefined) as never,
        dueDate: dueDate ? new Date(`${dueDate}T00:00:00`).getTime() : undefined,
      });
      setText("");
      setDueDate("");
      setPriority("medium");
    } catch (error) {
      toast.error(friendlyError(error));
    }
  }, [text, subjectId, dueDate, priority, create, friendlyError]);

  const handleToggle = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        const todo = todos?.find((t) => t._id === (id as never));
        await toggleDone({ todoId: id as never });
        if (todo && !todo.isDone) {
          setJustCompleted(id);
          setTimeout(() => setJustCompleted(null), 700);
        }
      } catch (error) {
        toast.error(friendlyError(error));
      } finally {
        setBusyId(null);
      }
    },
    [todos, toggleDone, friendlyError],
  );

  const handleCyclePriority = useCallback(
    async (id: string, current: Priority) => {
      const next = PRIORITIES[(PRIORITIES.indexOf(current) + 1) % PRIORITIES.length];
      try {
        await update({ todoId: id as never, priority: next });
      } catch (error) {
        toast.error(friendlyError(error));
      }
    },
    [update, friendlyError],
  );

  const handleRemove = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        await remove({ todoId: id as never });
      } catch (error) {
        toast.error(friendlyError(error));
      } finally {
        setBusyId(null);
      }
    },
    [remove, friendlyError],
  );

  const renderRow = (todo: TodoRow) => {
    const isBusy = busyId === (todo._id as string);
    const justDone = justCompleted === (todo._id as string);
    const todoPriority = asPriority(todo.priority);
    const bucket = todo.dueDate ? dueBucketFor(todo.dueDate, todayStart) : null;
    return (
      <motion.div
        key={todo._id}
        layout
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, x: 40, scale: 0.96, transition: { duration: 0.22 } }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "glass-soft group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 transition-colors sm:px-3.5 sm:py-3",
          todo.isDone && "opacity-50",
        )}
      >
        {/* Checkbox with completion burst — 44px hit area */}
        <div className="relative">
          <CompletionBurst show={!!justDone} />
          <button
            type="button"
            onClick={() => handleToggle(todo._id as string)}
            aria-label={
              todo.isDone
                ? t("todos:aria.markNotDone", { defaultValue: "Mark as not done" })
                : t("todos:aria.markDone", { defaultValue: "Mark as done" })
            }
            className="interactive-press flex size-11 cursor-pointer items-center justify-center rounded-lg sm:size-11"
          >
            <span
              className={cn(
                "relative flex size-5 shrink-0 items-center justify-center rounded-md border transition-all duration-200",
                todo.isDone
                  ? "border-primary bg-primary text-primary-foreground shadow-[0_0_12px_2px_rgb(251,191,36/0.25)]"
                  : "border-border bg-muted/40 hover:border-primary/60",
              )}
            >
              {isBusy ? (
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  className="size-3 rounded-full border-2 border-primary/30 border-t-primary"
                />
              ) : todo.isDone ? (
                <motion.div
                  initial={{ scale: 0, rotate: -90 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Check className="size-3.5" />
                </motion.div>
              ) : null}
            </span>
          </button>
        </div>

        {/* Priority dot — click to cycle */}
        <button
          type="button"
          onClick={() => handleCyclePriority(todo._id as string, todoPriority)}
          title={t("todos:priority.title", {
            defaultValue: "Priority: {{priority}} — click to cycle",
            priority: todoPriority,
          })}
          aria-label={t("todos:priority.aria", {
            defaultValue: "Cycle priority, currently {{priority}}",
            priority: todoPriority,
          })}
          className="group/dot relative hidden shrink-0 cursor-pointer p-1.5 sm:block"
        >
          <span
            className={cn(
              "block size-2.5 rounded-full transition-all duration-200",
              PRIORITY_DOT[todoPriority],
              PRIORITY_GLOW[todoPriority],
            )}
          />
          <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-1.5 py-0.5 type-mono text-[9px] text-muted-foreground opacity-0 transition-opacity group-hover/dot:opacity-100">
            {t(`todos:priority.${todoPriority}`, { defaultValue: todoPriority })}
          </span>
        </button>

        {/* Text */}
        <p
          className={cn(
            "min-w-0 flex-1 type-body leading-snug",
            todo.isDone && "text-muted-foreground line-through decoration-muted-foreground/40 decoration-2",
          )}
        >
          {todo.text}
        </p>

        {todo.subjectName ? (
          <span className="hidden shrink-0 rounded-lg border border-border bg-muted/30 px-2 py-0.5 type-mono text-[10px] text-muted-foreground sm:block">
            {todo.subjectName}
          </span>
        ) : null}
        {todo.dueDate ? (
          <span
            className={cn(
              "hidden shrink-0 type-mono text-[10px] sm:block",
              bucket === "overdue" ? "text-rose-400" : "text-muted-foreground",
            )}
          >
            {dueLabel(todo.dueDate)}
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => handleRemove(todo._id as string)}
          aria-label={t("todos:aria.delete", { defaultValue: "Delete todo" })}
          className="interactive-press flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground opacity-100 transition-all hover:bg-destructive/10 hover:text-destructive sm:size-8 sm:opacity-0 sm:group-hover:opacity-100"
        >
          <Trash2 className="size-3.5" />
        </button>
      </motion.div>
    );
  };

  const sectionMeta: Record<Exclude<SectionId, "someday"> | "someday", { label: string; tone: string }> = {
    overdue: { label: t("todos:section.overdue", { defaultValue: "Overdue" }), tone: "text-rose-400" },
    today: { label: t("todos:section.today", { defaultValue: "Today" }), tone: "text-amber-300" },
    upcoming: { label: t("todos:section.upcoming", { defaultValue: "Upcoming" }), tone: "text-muted-foreground" },
    someday: { label: t("todos:section.someday", { defaultValue: "No due date" }), tone: "text-muted-foreground" },
    done: { label: t("todos:section.done", { defaultValue: "Completed" }), tone: "text-muted-foreground" },
  };

  const visibleSections: SectionId[] =
    filter === "done" ? ["done"] : filter === "open" ? ["overdue", "today", "upcoming", "someday"] : [...SECTIONS];

  const loading = todos === undefined;

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <PageHeader
          eyebrow={t("todos:eyebrow", { defaultValue: "study tasks" })}
          eyebrowIcon={ListChecks}
          title={t("todos:title", { defaultValue: "Todos" })}
          lede={t("todos:lede", {
            defaultValue:
              "Small, specific promises to your future self — sort the day, tick things off, keep the streak honest.",
          })}
          actions={
            !loading ? (
              <span className="type-mono text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">{pending.length}</span>{" "}
                {t("todos:openCount", { defaultValue: "{{count}} open", count: pending.length })}
                {" · "}
                <span className="font-semibold text-amber-300">{done.length}</span>{" "}
                {t("todos:doneCount", { defaultValue: "{{count}} done", count: done.length })}
              </span>
            ) : null
          }
        />

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <StatCard
            icon={ListChecks}
            label={t("todos:stats.open", { defaultValue: "Open" })}
            value={loading ? <SkeletonLine className="h-6 w-10" /> : pending.length}
            sub={t("todos:stats.openSub", { defaultValue: "waiting on you" })}
          />
          <StatCard
            icon={TriangleAlert}
            tone="terracotta"
            label={t("todos:stats.overdue", { defaultValue: "Overdue" })}
            value={loading ? <SkeletonLine className="h-6 w-10" /> : overdueCount}
            sub={
              overdueCount > 0
                ? t("todos:stats.overdueSub", { defaultValue: "clear these first" })
                : t("todos:stats.noneOverdue", { defaultValue: "nothing past due" })
            }
          />
          <StatCard
            icon={Check}
            tone="forest"
            label={t("todos:stats.done", { defaultValue: "Done" })}
            value={loading ? <SkeletonLine className="h-6 w-10" /> : done.length}
            sub={t("todos:stats.doneSub", { defaultValue: "completed tasks" })}
          />
        </div>

        {/* Quick-add composer */}
        <div className="glass-panel flex flex-col gap-2.5 rounded-2xl p-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAdd();
                }
              }}
              placeholder={t("todos:addPlaceholder", {
                defaultValue: "Add a task — e.g. Finish Physics worksheet on forces",
              })}
              className="type-body h-11 flex-1 rounded-xl"
              aria-label={t("todos:addPlaceholder", { defaultValue: "Add a task" })}
            />
            <Button
              className="interactive-press h-11 shrink-0 rounded-xl px-5"
              onClick={() => void handleAdd()}
              disabled={!text.trim()}
              aria-label={t("todos:addButton", { defaultValue: "Add" })}
            >
              <Plus className="size-4" /> {t("todos:addButton", { defaultValue: "Add" })}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={subjectId} onValueChange={(v) => setSubjectId(v === "none" ? "" : v)}>
              <SelectTrigger className="type-caption h-11 w-full rounded-xl sm:w-40" aria-label={t("todos:subjectPlaceholder", { defaultValue: "Subject…" })}>
                <SelectValue placeholder={t("todos:subjectPlaceholder", { defaultValue: "Subject…" })} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("todos:noSubject", { defaultValue: "No subject" })}</SelectItem>
                {subjects?.map((subject) => (
                  <SelectItem key={subject._id} value={subject._id as string}>
                    {subject.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label={t("todos:aria.dueDate", { defaultValue: "Due date" })}
              className="type-caption h-11 w-full rounded-xl sm:w-40"
            />
            <div
              role="group"
              aria-label={t("todos:priority.groupAria", { defaultValue: "Priority" })}
              className="flex items-center gap-1.5 rounded-xl border border-border bg-muted/20 p-1"
            >
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  aria-pressed={priority === p}
                  className={cn(
                    "interactive-press flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 type-caption transition-colors",
                    priority === p
                      ? "bg-amber-400/15 text-amber-300"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className={cn("size-2 rounded-full", PRIORITY_DOT[p])} />
                  {t(`todos:priority.${p}`, { defaultValue: p })}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Filters */}
        {!loading && pending.length + done.length > 0 ? (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <ChipToggle active={filter === "all"} onClick={() => setFilter("all")} count={pending.length + done.length}>
              {t("todos:filter.all", { defaultValue: "All" })}
            </ChipToggle>
            <ChipToggle active={filter === "open"} onClick={() => setFilter("open")} count={pending.length}>
              {t("todos:filter.open", { defaultValue: "Open" })}
            </ChipToggle>
            <ChipToggle active={filter === "done"} onClick={() => setFilter("done")} count={done.length}>
              {t("todos:filter.done", { defaultValue: "Done" })}
            </ChipToggle>
            {overdueCount > 0 ? (
              <span className="ml-auto flex shrink-0 items-center gap-1.5 type-mono text-[11px] text-rose-400">
                <TriangleAlert className="size-3" />
                {overdueCount} {t("todos:filter.overdueShort", { defaultValue: "overdue" })}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Sections */}
        <div className="flex flex-col gap-5">
          {loading ? (
            <div className="flex flex-col gap-2" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <SkeletonLine key={i} className={cn("glass-soft h-14 rounded-xl", i % 2 ? "w-full" : "w-[92%]")} />
              ))}
            </div>
          ) : pending.length === 0 && done.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title={t("todos:empty", { defaultValue: "Your task board is clear" })}
              body={t("todos:emptySubtitle", {
                defaultValue:
                  "Add your first study task above — keep it specific so it's easy to tick off and track your progress.",
              })}
              className="glass-soft rounded-2xl py-14"
            />
          ) : (
            visibleSections.map((sectionId) => {
              const rows = sections[sectionId];
              if (rows.length === 0) return null;
              const meta = sectionMeta[sectionId];
              const isDoneTray = sectionId === "done";
              const collapsed = isDoneTray && !doneOpen;
              return (
                <motion.section
                  key={sectionId}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col gap-2"
                >
                  <button
                    type="button"
                    onClick={() => isDoneTray && setDoneOpen((v) => !v)}
                    disabled={!isDoneTray}
                    className={cn(
                      "flex items-center gap-2 px-1 text-left",
                      isDoneTray && "cursor-pointer",
                    )}
                    aria-expanded={isDoneTray ? doneOpen : undefined}
                  >
                    <span
                      className={cn(
                        "type-mono text-[10px] font-bold uppercase tracking-[0.18em]",
                        meta.tone,
                      )}
                    >
                      {meta.label}
                    </span>
                    <span className="flex size-5 items-center justify-center rounded-md bg-muted type-mono text-[10px] font-bold text-muted-foreground">
                      {rows.length}
                    </span>
                    {isDoneTray ? (
                      <ChevronDown
                        className={cn(
                          "size-3.5 text-muted-foreground transition-transform duration-200",
                          doneOpen && "rotate-180",
                        )}
                      />
                    ) : null}
                    {sectionId === "overdue" ? (
                      <CalendarClock className="size-3.5 text-rose-400/70" aria-hidden />
                    ) : null}
                  </button>
                  <AnimatePresence initial={false}>
                    {!collapsed && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <AnimatePresence mode="popLayout" initial={false}>
                          <div className="flex flex-col gap-2">{rows.map((todo) => renderRow(todo))}</div>
                        </AnimatePresence>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {isDoneTray && collapsed ? (
                    <p className="px-1 type-caption text-muted-foreground/60">
                      {t("todos:doneHidden", {
                        defaultValue: "{{count}} completed {{plural}} tucked away — tap to review.",
                        count: rows.length,
                        plural: rows.length === 1 ? t("todos:task", { defaultValue: "task" }) : t("todos:tasks", { defaultValue: "tasks" }),
                      })}
                    </p>
                  ) : null}
                </motion.section>
              );
            })
          )}

          {/* All caught up — celebratory (pending empty, some done) */}
          {!loading && pending.length === 0 && done.length > 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="glass-soft flex items-center gap-3 rounded-2xl border-primary/10 px-5 py-4"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                <Check className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="type-body font-semibold text-foreground">
                  {t("todos:allDoneTitle", { defaultValue: "All caught up" })}
                </p>
                <p className="type-caption text-muted-foreground">
                  {t("todos:allDoneBody", {
                    defaultValue: "{{count}} task(s) completed — nice work.",
                    count: done.length,
                  })}
                </p>
              </div>
              <Sparkles className="ml-auto size-4 shrink-0 text-amber-300/60" aria-hidden />
            </motion.div>
          ) : null}
        </div>
      </div>
    </DashboardShell>
  );
}
