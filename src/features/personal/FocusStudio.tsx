// ═══════════════════════════════════════════════════════════════════════
// FocusStudio — /focus (Wave 4b rebuild)
//
// NEW CHROME around the SAME FlowState engine. The timer/session engine is
// preserved 1:1 from src/pages/Focus.tsx — server-timed sessions, honest
// partials, exactly-once completion — with identical Convex refs and arg
// shapes. Only the visual shell, layout and copy wrappers changed.
//
// BACKEND CONTRACT (identical to src/pages/Focus.tsx):
//   subjects.getAll                 query  {}
//   studySessions.getHistory        query  {}
//   studySessions.getStreak         query  {}
//   studySessions.getRecentSessions query  { limit: 50 }
//   focusSessions.getActive         query  {} → { session, remainingMs, elapsedMs } | null
//   focusSessions.getOverview       query  { days: lastNDayWindows(84), subjectDays: 30 }
//   focusSessions.start             mut    { mode, plannedSeconds, breakSeconds?, clientSessionId, localDate, subjectId, taskId?, planId?, planWeek?, missionLabel? }
//   focusSessions.pause             mut    { focusSessionId }
//   focusSessions.resume            mut    { focusSessionId }
//   focusSessions.finish            mut    { focusSessionId, localDate }
//   focusSessions.abandon           mut    { focusSessionId, localDate }
//   focusSessions.addReflection     mut    { focusSessionId, reflection, distractions? }
//   todos.toggleDone                mut    { todoId }
//   recap.generateRecap             action { type: "focus_session" }
//
// Timer discipline: the countdown is derived CLIENT-SIDE from server
// timestamps (startedAt/pausedAt/pausedTotalMs/serverNow + measured clock
// offset) — one 1s interval while running, one while on break, no polling
// subscriptions. Reload recovery restores from focusSessions.getActive.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAction, useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AudioLines,
  CheckCircle2,
  Coffee,
  Flame,
  GraduationCap,
  History,
  ListTodo,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Star,
  StopCircle,
  Target,
  Timer,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { QuizFlow } from "@/components/QuizFlow";
import { FocusIntelligence } from "@/components/focus/FocusIntelligence";
import { MissionPicker, type MissionLink } from "@/components/focus/MissionPicker";
import { Badge } from "@/components/ui/badge";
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
import { Switch } from "@/components/ui/switch";
import { PageHeader, SkeletonLine, StatCard } from "@/components/ds/app";
import { formatClock, lastNDayWindows, localDateKey } from "@/lib/dates";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { SCENES, useMusic } from "@/components/music-player";
import type { FocusOverview, FocusSessionSnapshot } from "@/convex/focusSessions";

// ─── Session modes (preserved from the old page) ─────────────────────────
const MODES = [
  { id: "sprint", label: "Sprint", minutes: 15, breakMinutes: 0, tag: "15 min" },
  { id: "pomodoro", label: "Pomodoro", minutes: 25, breakMinutes: 5, tag: "25 + 5" },
  { id: "deep_work", label: "Deep Work", minutes: 50, breakMinutes: 10, tag: "50 + 10" },
  { id: "custom", label: "Custom", minutes: 25, breakMinutes: 0, tag: "your pace" },
] as const;

type ModeId = (typeof MODES)[number]["id"];
type Phase = "idle" | "running" | "paused" | "break" | "celebrating";

const GOAL_KEY = "nexus-focus-daily-goal";
const NOTIF_KEY = "nexus-focus-notif";
const RING_RADIUS = 88;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// ─── Helpers (preserved) ─────────────────────────────────────────────────
function playChime() {
  try {
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    const o1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    o1.connect(g1); g1.connect(ctx.destination);
    o1.frequency.value = 880; o1.type = "sine";
    g1.gain.setValueAtTime(0.25, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    o1.start(now); o1.stop(now + 1.2);
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    o2.connect(g2); g2.connect(ctx.destination);
    o2.frequency.value = 1318.5; o2.type = "sine";
    g2.gain.setValueAtTime(0, now + 0.18);
    g2.gain.linearRampToValueAtTime(0.18, now + 0.22);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    o2.start(now + 0.18); o2.stop(now + 1.4);
    const o3 = ctx.createOscillator();
    const g3 = ctx.createGain();
    o3.connect(g3); g3.connect(ctx.destination);
    o3.frequency.value = 1760; o3.type = "sine";
    g3.gain.setValueAtTime(0, now + 0.4);
    g3.gain.linearRampToValueAtTime(0.1, now + 0.45);
    g3.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    o3.start(now + 0.4); o3.stop(now + 1.0);
    void ctx.close();
  } catch { /* audio blocked */ }
}

function sendNotification(title: string, body: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try { new Notification(title, { body, icon: "⚡" }); } catch { /* blocked */ }
}

function readGoal(): number {
  try { const v = localStorage.getItem(GOAL_KEY); return v ? Number(v) : 60; } catch { return 60; }
}
function saveGoal(m: number) {
  try { localStorage.setItem(GOAL_KEY, String(m)); } catch { /* ignore */ }
}

function newClientSessionId(): string {
  try {
    return `fs-${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  } catch {
    return `fs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

/** Remaining ms for a snapshot at the (offset-corrected) local clock. */
function remainingMsOfSnapshot(s: FocusSessionSnapshot, offsetMs: number): number {
  const reference = s.pausedAt ?? Date.now() + offsetMs;
  const elapsed = Math.max(0, reference - s.startedAt - s.pausedTotalMs);
  return Math.max(0, s.plannedSeconds * 1000 - elapsed);
}

/** Harness-safe restore payload: only a real snapshot object carries `.session`. */
function asRestorePayload(
  value: { session: FocusSessionSnapshot; remainingMs: number; elapsedMs: number } | null | undefined,
): { session: FocusSessionSnapshot; remainingMs: number } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (typeof value.session !== "object" || value.session === null) return null;
  return { session: value.session, remainingMs: value.remainingMs };
}

// ─── Component ───────────────────────────────────────────────────────────
export default function FocusStudio() {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["focus", "common"]);
  const music = useMusic();
  const { setFocusMode } = music;

  // ── Queries (same refs + args as the old page) ──
  const subjects = useQuery(api.subjects.getAll);
  const history = useQuery(api.studySessions.getHistory);
  const streak = useQuery(api.studySessions.getStreak);
  const recentSessions = useQuery(api.studySessions.getRecentSessions, { limit: 50 });
  const activeSession = useQuery(api.focusSessions.getActive);

  // ── Mutations / actions (same refs + args) ──
  const startSession = useMutation(api.focusSessions.start);
  const pauseSession = useMutation(api.focusSessions.pause);
  const resumeSession = useMutation(api.focusSessions.resume);
  const finishSession = useMutation(api.focusSessions.finish);
  const abandonSession = useMutation(api.focusSessions.abandon);
  const addReflection = useMutation(api.focusSessions.addReflection);
  const toggleTodo = useMutation(api.todos.toggleDone);
  const generateRecap = useAction(api.recap.generateRecap);

  // ── Analytics windows (client-local days; server buckets by them) ──
  const overviewDays = useMemo(() => lastNDayWindows(84), []);
  const overviewRaw = useQuery(api.focusSessions.getOverview, { days: overviewDays, subjectDays: 30 });
  // Harness-safe: the "empty" state resolves getOverview to a bare array —
  // only a real object carries the FocusOverview shape. Anything else is
  // treated as "no data yet" (FocusIntelligence shows its honest empty state).
  const overview = useMemo<FocusOverview | undefined>(() => {
    if (!overviewRaw || Array.isArray(overviewRaw) || typeof overviewRaw !== "object") return undefined;
    if (!overviewRaw.dailySeconds || !overviewRaw.totals) return undefined;
    return overviewRaw;
  }, [overviewRaw]);

  // ── Core state (engine, preserved) ──
  const [phase, setPhase] = useState<Phase>("idle");
  const [serverSession, setServerSession] = useState<FocusSessionSnapshot | null>(null);
  const [activeMode, setActiveMode] = useState<ModeId>("pomodoro");
  const [customMinutes, setCustomMinutes] = useState("");
  const [customBreak, setCustomBreak] = useState("");
  const [breakRemaining, setBreakRemaining] = useState(0);
  const [subjectId, setSubjectId] = useState("");
  const [mission, setMission] = useState<MissionLink | null>(null);
  const [missionPickerOpen, setMissionPickerOpen] = useState(false);
  const [displayRemaining, setDisplayRemaining] = useState(25 * 60);
  const [sessionResult, setSessionResult] = useState<{
    xpAwarded: number; levelUp: boolean; newLevel: number; completedMinutes: number;
    newAchievements: { name: string }[]; taskId?: string; reflectionSaved?: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [quizPromptOpen, setQuizPromptOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [recapText, setRecapText] = useState<string | null>(null);
  const [dailyGoal, setDailyGoal] = useState(readGoal);
  const [showGoalEdit, setShowGoalEdit] = useState(false);
  const [goalInput, setGoalInput] = useState("");

  const offsetRef = useRef(0);
  const serverSessionRef = useRef<FocusSessionSnapshot | null>(null);
  const restoredRef = useRef(false);
  const finishingRef = useRef(false);
  const lastFinishedIdRef = useRef<string | null>(null);
  const finishRef = useRef<(early: boolean) => Promise<void>>(async () => {});

  const setSession = useCallback((s: FocusSessionSnapshot | null) => {
    serverSessionRef.current = s;
    setServerSession(s);
  }, []);

  // ── Derived config ──
  const modeConfig = MODES.find((m) => m.id === activeMode)!;
  const plannedMinutes =
    activeMode === "custom"
      ? Math.max(1, Math.min(240, Number(customMinutes) || 25))
      : modeConfig.minutes;
  const breakMinutes =
    activeMode === "custom"
      ? Math.max(0, Math.min(30, Number(customBreak) || 0))
      : modeConfig.breakMinutes;

  const selectedSubject = subjects?.find((s) => s._id === (subjectId as never));
  const canStart = !!subjectId && phase === "idle" && !busy;
  const isLowTime = phase === "running" && displayRemaining <= 60 && displayRemaining > 0;
  const progress =
    serverSession && (phase === "running" || phase === "paused")
      ? Math.max(0, Math.min(1, 1 - displayRemaining / (serverSession.plannedSeconds || 1)))
      : 0;

  // ── Reload recovery (server-aware; harness-safe via asRestorePayload) ──
  useEffect(() => {
    if (restoredRef.current || activeSession === undefined) return;
    const restored = asRestorePayload(activeSession as never);
    if (!restored) return;
    restoredRef.current = true;
    offsetRef.current = restored.session.serverNow - Date.now();
    setSession(restored.session);
    setDisplayRemaining(Math.round(restored.remainingMs / 1000));
    setActiveMode(restored.session.mode);
    setPhase(restored.session.pausedAt ? "paused" : "running");
    setFocusMode("work");
    const mins = Math.round(restored.remainingMs / 60000);
    toast.info(t("focus:restoreToast.title", { defaultValue: "Welcome back — your session is still live." }), {
      description: t("focus:restoreToast.body", {
        defaultValue: "{{minutes}} min remaining, timed on Learnyx servers.",
        minutes: mins,
      }),
    });
  }, [activeSession, setSession, setFocusMode, t]);

  // Re-sync the local clock offset when the tab becomes visible again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && serverSessionRef.current) {
        offsetRef.current = serverSessionRef.current.serverNow - Date.now();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // ── Finish (timer rang → complete; Esc / End early → honest partial) ──
  const handleFinish = useCallback(
    async (early: boolean) => {
      const s = serverSessionRef.current;
      if (!s || finishingRef.current) return;
      finishingRef.current = true;
      setBusy(true);
      lastFinishedIdRef.current = s.focusSessionId;
      try {
        const result = early
          ? await abandonSession({ focusSessionId: s.focusSessionId as never, localDate: localDateKey() })
          : await finishSession({ focusSessionId: s.focusSessionId as never, localDate: localDateKey() });
        setSession(null);
        setFocusMode("idle");
        const completedMinutes = Math.round(result.completedSeconds / 60);
        if (result.status === "completed" && !result.alreadyDone) {
          setSessionResult({
            xpAwarded: result.xpAwarded,
            levelUp: result.levelUp,
            newLevel: result.newLevel,
            completedMinutes,
            newAchievements: result.newAchievements ?? [],
            taskId: mission?.taskId,
          });
          setPhase("celebrating");
          playChime();
          sendNotification(
            t("focus:notify.complete.title", { defaultValue: "Focus session complete!" }),
            t("focus:notify.complete.body", {
              defaultValue: "{{minutes}} min of {{subject}} logged{{xp}}",
              minutes: completedMinutes,
              subject: selectedSubject?.name ?? t("focus:notify.complete.studying", { defaultValue: "studying" }),
              xp: result.xpAwarded > 0 ? ` (+${result.xpAwarded} XP)` : "",
            }),
          );
          if (result.xpAwarded > 0) toast.success(t("focus:toast.xp", { defaultValue: "+{{xp}} XP earned.", xp: result.xpAwarded }));
          if (result.levelUp) toast.success(t("focus:toast.levelUp", { defaultValue: "Level up — you're now level {{level}}.", level: result.newLevel }));
          for (const a of result.newAchievements ?? [])
            toast.success(t("focus:toast.achievement", { defaultValue: "Achievement unlocked: {{name}}", name: a.name }));
          generateRecap({ type: "focus_session" })
            .then((r) => { if (r.text) setRecapText(r.text); })
            .catch(() => {});
        } else if (result.status === "completed" && result.alreadyDone) {
          // Sweeper or another device already completed it.
          toast.info(t("focus:toast.alreadyDone", { defaultValue: "This session was already completed on the server." }));
          setPhase("idle");
        } else {
          // Honest partial — minutes kept, no completion XP.
          if (completedMinutes > 0) {
            toast.info(t("focus:toast.partial", {
              defaultValue:
                "Session ended early — {{minutes}} min kept. Streaks and hours count; completion XP waits for a full run.",
              minutes: completedMinutes,
            }));
          } else {
            toast.info(t("focus:toast.underMinute", { defaultValue: "Session ended — under a minute, nothing logged." }));
          }
          setPhase("idle");
        }
      } catch (error) {
        toast.error(friendlyError(error, t("focus:error.finish", { defaultValue: "Could not complete the session." })));
        setPhase("idle");
        setSession(null);
      } finally {
        finishingRef.current = false;
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [abandonSession, finishSession, friendlyError, generateRecap, mission?.taskId, selectedSubject, setFocusMode, setSession, t],
  );

  // Keep the tick's reference fresh without re-arming the interval.
  useEffect(() => {
    finishRef.current = handleFinish;
  }, [handleFinish]);

  // ── Tick: derive remaining from SERVER timestamps (no drift) ──
  useEffect(() => {
    if (phase !== "running" || !serverSession) return;
    const tick = () => {
      const remaining = Math.round(remainingMsOfSnapshot(serverSession, offsetRef.current) / 1000);
      setDisplayRemaining(remaining);
      if (remaining <= 0) void finishRef.current(false);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [phase, serverSession]);

  // ── Break countdown (client-side — breaks are not study time) ──
  useEffect(() => {
    if (phase !== "break") return;
    setFocusMode("break");
    if (music.autoScene) {
      const sceneId = music.sceneForMode("break");
      if (sceneId) music.applyScene(sceneId);
    }
    const interval = setInterval(() => {
      setBreakRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    if (phase === "break" && breakRemaining === 0) {
      playChime();
      sendNotification(
        t("focus:notify.breakOver.title", { defaultValue: "Break over" }),
        t("focus:notify.breakOver.body", { defaultValue: "Ready for the next block when you are." }),
      );
      toast.success(t("focus:toast.breakDone", { defaultValue: "Break complete — ready for the next block?" }));
      setFocusMode("idle");
      setPhase("idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [breakRemaining, phase]);

  // ── Celebration → back to idle (+ quiz prompt) ──
  useEffect(() => {
    if (phase !== "celebrating" || !sessionResult) return;
    const timer = setTimeout(() => {
      setPhase("idle");
      if (sessionResult.xpAwarded > 0) setQuizPromptOpen(true);
    }, 8000);
    return () => clearTimeout(timer);
  }, [phase, sessionResult]);

  // ── Start (identical mutation args) ──
  const handleStart = useCallback(async () => {
    if (!subjectId) {
      toast.error(t("focus:error.noSubject", { defaultValue: "Choose a subject before starting." }));
      return;
    }
    setBusy(true);
    try {
      const result = await startSession({
        mode: activeMode,
        plannedSeconds: plannedMinutes * 60,
        breakSeconds: breakMinutes > 0 ? breakMinutes * 60 : undefined,
        clientSessionId: newClientSessionId(),
        localDate: localDateKey(),
        subjectId: subjectId as never,
        taskId: mission?.taskId,
        planId: mission?.planId,
        planWeek: mission?.planWeek,
        missionLabel: mission?.label,
      });
      if (result.replaced) {
        const keptMin = Math.round(result.replaced.completedSeconds / 60);
        if (keptMin > 0) {
          toast.info(t("focus:toast.replaced", {
            defaultValue: "Your previous session was ended — {{minutes}} min kept honestly (no completion XP).",
            minutes: keptMin,
          }));
        }
      }
      if (!result.session) throw new Error("Could not start the session.");
      offsetRef.current = result.session.serverNow - Date.now();
      setSession(result.session);
      setDisplayRemaining(result.session.plannedSeconds);
      setPhase("running");
      setFocusMode("work");
      // Audio ritual: apply the scene mapped to this mode — only if the
      // student enabled auto-scenes. The start click is a user gesture,
      // so autoplay policies are respected.
      if (music.autoScene) {
        const sceneId = music.sceneForMode(activeMode);
        if (sceneId) music.applyScene(sceneId);
      }
    } catch (error) {
      toast.error(friendlyError(error, t("focus:error.start", { defaultValue: "Could not start the session." })));
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId, activeMode, plannedMinutes, breakMinutes, mission, startSession, friendlyError, music.autoScene, music.sceneForMode, music.applyScene, setSession, setFocusMode, t]);

  // ── Pause / resume (identical mutation args) ──
  const handlePause = useCallback(async () => {
    const s = serverSessionRef.current;
    if (!s) return;
    if (phase === "running") {
      setPhase("paused");
      try {
        const r = await pauseSession({ focusSessionId: s.focusSessionId as never });
        if (r.session) {
          offsetRef.current = r.session.serverNow - Date.now();
          setSession(r.session);
          setDisplayRemaining(Math.round(remainingMsOfSnapshot(r.session, offsetRef.current) / 1000));
        }
      } catch (error) {
        setPhase("running");
        toast.error(friendlyError(error, t("focus:error.pause", { defaultValue: "Pause failed — still running." })));
      }
    } else if (phase === "paused") {
      setPhase("running");
      try {
        const r = await resumeSession({ focusSessionId: s.focusSessionId as never });
        if (r.session) {
          offsetRef.current = r.session.serverNow - Date.now();
          setSession(r.session);
        }
      } catch (error) {
        setPhase("paused");
        toast.error(friendlyError(error, t("focus:error.resume", { defaultValue: "Resume failed." })));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pauseSession, resumeSession, friendlyError, setSession, t]);

  // ── Reflection (optional, one tap; identical mutation args) ──
  const handleReflection = useCallback(
    async (reflection: "deep" | "solid" | "distracted", distractions?: number) => {
      const id = lastFinishedIdRef.current;
      if (!id) return;
      try {
        await addReflection({ focusSessionId: id as never, reflection, distractions });
        setSessionResult((prev) => (prev ? { ...prev, reflectionSaved: true } : prev));
        toast.success(t("focus:toast.reflection", { defaultValue: "Noted — this shapes your focus insights." }));
      } catch {
        /* reflection is optional; stay quiet on failure */
      }
    },
    [addReflection, t],
  );

  // ── Keyboard shortcuts (preserved) ──
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (phase === "idle" && canStart) void handleStart();
        else if (phase === "running" || phase === "paused") void handlePause();
      }
      if (e.code === "Escape" && (phase === "running" || phase === "paused")) {
        // Never silently discard: Esc ends early and keeps honest minutes.
        void handleFinish(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [phase, canStart, handleStart, handlePause, handleFinish]);

  // ── Notification permission ──
  useEffect(() => {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "default" && localStorage.getItem(NOTIF_KEY) !== "asked") {
      Notification.requestPermission().then((p) => { if (p === "granted") localStorage.setItem(NOTIF_KEY, "granted"); });
    }
  }, []);

  // ── Derived: today stats ──
  const todayKey = localDateKey();
  const todayData = useMemo(() => {
    const sessions =
      (recentSessions ?? []).filter((s) => new Date(s.startedAt).toISOString().slice(0, 10) === todayKey) ?? [];
    return {
      sessions: sessions.length,
      minutes: sessions.reduce((sum, s) => sum + Math.round(s.durationSeconds / 60), 0),
    };
  }, [recentSessions, todayKey]);

  const goalProgress = dailyGoal > 0 ? Math.min(todayData.minutes / dailyGoal, 1) : 0;
  const totalFocusMinutes = useMemo(
    () => history?.reduce((sum, e) => sum + Math.round(e.seconds / 60), 0) ?? 0,
    [history],
  );

  const weekDays = useMemo(() => lastNDayWindows(7), []);
  const weekData = overview?.dailySeconds?.slice(-7) ?? [];
  const weekMaxMin = useMemo(() => Math.max(1, ...weekData.map((d) => Math.round(d.seconds / 60))), [weekData]);
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const handleGoalSave = () => {
    const v = Number(goalInput);
    if (v >= 5 && v <= 480) { setDailyGoal(v); saveGoal(v); setShowGoalEdit(false); }
  };

  const statusLabel =
    phase === "running"
      ? t("focus:status.running", { defaultValue: "{{mode}} in progress", mode: modeConfig.label.toLowerCase() })
      : phase === "paused"
        ? t("focus:status.paused", { defaultValue: "paused — timer frozen on the server" })
        : phase === "break"
          ? t("focus:status.break", { defaultValue: "break — recharge" })
          : phase === "celebrating"
            ? t("focus:status.complete", { defaultValue: "session complete" })
            : t("focus:status.idle", { defaultValue: "ready when you are" });

  // ── JSX ──
  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <PageHeader
          eyebrow={t("focus:eyebrow", { defaultValue: "flowstate" })}
          eyebrowIcon={Timer}
          title={t("focus:title", { defaultValue: "Focus timer" })}
          lede={t("focus:lede", {
            defaultValue: "Deep work builds streaks, earns XP, and locks in knowledge.",
          })}
        />

        {/* ── Stats Bar ── */}
        <div className="grid grid-cols-3 gap-3">
          <StatCard
            icon={Flame}
            tone="terracotta"
            label={t("focus:stat.streak", { defaultValue: "Streak" })}
            value={
              streak == null ? ( // undefined (loading) and null (no data) both render the skeleton
                <SkeletonLine className="h-7 w-12" />
              ) : (
                <>
                  {streak.currentStreak}
                  <span className="text-muted-foreground/50 text-xs font-normal">
                    {" "}
                    {t("focus:stat.days", { defaultValue: "day(s)", count: streak.currentStreak })}
                  </span>
                </>
              )
            }
            sub={
              streak?.longestStreak
                ? t("focus:stat.longest", { defaultValue: "longest {{days}}", days: streak.longestStreak })
                : undefined
            }
          />
          <StatCard
            icon={Timer}
            tone="teal"
            label={t("focus:stat.today", { defaultValue: "Today" })}
            value={
              recentSessions === undefined ? (
                <SkeletonLine className="h-7 w-16" />
              ) : (
                <>
                  {todayData.minutes}
                  <span className="text-muted-foreground/50 text-xs font-normal"> min</span>
                </>
              )
            }
            sub={t("focus:stat.sessions", {
              defaultValue: "{{count}} session(s)",
              count: todayData.sessions,
            })}
          />
          <StatCard
            icon={Target}
            label={t("focus:stat.goal", { defaultValue: "Daily goal" })}
            value={
              <>
                <span className="text-2xl">{Math.round(goalProgress * 100)}%</span>
                <span className="ml-1.5 type-caption font-normal text-muted-foreground">
                  {todayData.minutes}/{dailyGoal} min
                </span>
              </>
            }
            sub={
              <button
                type="button"
                onClick={() => { setGoalInput(String(dailyGoal)); setShowGoalEdit(true); }}
                className="focus-ring rounded-sm text-left underline decoration-dotted underline-offset-2 hover:text-foreground"
              >
                {t("focus:stat.goalEdit", { defaultValue: "edit goal" })}
              </button>
            }
          />
        </div>

        {/* Daily goal inline editor */}
        <AnimatePresence>
          {showGoalEdit && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="glass-soft flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
                <Target className="size-4 shrink-0 text-amber-300" />
                <Input
                  type="number"
                  min={5}
                  max={480}
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  className="type-mono h-9 w-24 rounded-lg px-2"
                  placeholder="min"
                  aria-label={t("focus:stat.goalInputAria", { defaultValue: "Daily goal in minutes" })}
                  onKeyDown={(e) => e.key === "Enter" && handleGoalSave()}
                />
                <span className="type-caption text-muted-foreground">
                  {t("focus:stat.goalHint", { defaultValue: "5–480 minutes per day" })}
                </span>
                <Button size="sm" className="ml-auto h-9 rounded-lg" onClick={handleGoalSave}>
                  {t("focus:stat.goalSave", { defaultValue: "Save" })}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-lg"
                  onClick={() => setShowGoalEdit(false)}
                >
                  {t("focus:stat.goalCancel", { defaultValue: "Cancel" })}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Main Grid ── */}
        <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
          {/* ───── Timer stage ───── */}
          <div className="glass-panel relative flex flex-col items-center rounded-2xl p-6 sm:p-8">
            <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
              <div
                className="absolute left-1/2 top-1/3 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400/[0.06] blur-3xl transition-opacity duration-500"
                style={{ opacity: phase === "running" || phase === "break" ? 1 : 0.3 }}
              />
            </div>

            <div className="relative z-10 flex w-full flex-col items-center">
              {/* Status label */}
              <div className="flex items-center gap-2 type-mono text-[11px] text-muted-foreground">
                {phase === "break" ? <Coffee className="size-3.5 text-teal-300" /> : <Timer className="size-3.5 text-amber-300" />}
                {statusLabel}
                {serverSession && (phase === "running" || phase === "paused") && (
                  <span className="ml-1 hidden rounded border border-teal-400/25 bg-teal-400/[0.07] px-1.5 py-px font-mono text-[9px] text-teal-300 sm:inline">
                    {t("focus:badge.serverTimed", { defaultValue: "server-timed" })}
                  </span>
                )}
              </div>

              {/* Ring */}
              <div className="relative mt-6 flex size-56 items-center justify-center sm:size-60">
                <svg className="size-full -rotate-90" viewBox="0 0 200 200" aria-hidden="true">
                  <defs>
                    <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="oklch(0.76 0.13 255)" />
                      <stop offset="100%" stopColor="oklch(0.83 0.1 195)" />
                    </linearGradient>
                    <filter id="ringGlow"><feGaussianBlur stdDeviation="3" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
                  </defs>
                  <circle cx="100" cy="100" r={RING_RADIUS} fill="none" strokeWidth="5" className="stroke-white/10" />
                  <motion.circle cx="100" cy="100" r={RING_RADIUS} fill="none" strokeWidth="5" strokeLinecap="round"
                    stroke="url(#ringGradient)" strokeDasharray={RING_CIRCUMFERENCE}
                    animate={{ strokeDashoffset: RING_CIRCUMFERENCE * (1 - (phase === "break" ? (breakRemaining / Math.max(1, breakMinutes * 60)) : progress)) }}
                    transition={{ duration: 1, ease: "linear" }}
                    className={cn(isLowTime && "low-time-glow")}
                    style={{ filter: phase === "running" ? "url(#ringGlow)" : undefined }} />
                  <AnimatePresence>
                    {isLowTime && (
                      <motion.circle cx="100" cy="100" r={RING_RADIUS} fill="none" strokeWidth="2"
                        stroke="oklch(0.74 0.15 232 / 0.3)" initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: [0, 0.6, 0], scale: [0.98, 1.02, 0.98] }}
                        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} exit={{ opacity: 0 }}
                        style={{ transformOrigin: "center" }} />
                    )}
                  </AnimatePresence>
                </svg>

                {/* Ring center */}
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
                  <AnimatePresence mode="wait">
                    {phase === "celebrating" && sessionResult ? (
                      <motion.div key="celebration" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                        className="flex flex-col items-center gap-2">
                        <motion.div initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }}
                          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
                          className="flex size-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 shadow-[0_0_40px_-8px_rgb(251,191,36/0.7)]">
                          <CheckCircle2 className="size-7" />
                        </motion.div>
                        <p className="type-mono text-[10px] uppercase tracking-[0.2em] text-amber-300">
                          {t("focus:ring.complete", { defaultValue: "complete" })}
                        </p>
                        {sessionResult.xpAwarded > 0 && (
                          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
                            className="flex items-center gap-1.5 rounded-xl bg-premium/10 border border-premium/20 px-3 py-1.5">
                            <Zap className="size-3.5 text-premium" />
                            <span className="type-mono text-sm font-bold text-premium">+{sessionResult.xpAwarded} XP</span>
                          </motion.div>
                        )}
                        {sessionResult.levelUp && (
                          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
                            className="flex items-center gap-1.5 type-mono text-[11px] text-amber-300">
                            <Star className="size-3" /> {t("focus:ring.level", { defaultValue: "Level {{level}}", level: sessionResult.newLevel })}
                          </motion.div>
                        )}
                      </motion.div>
                    ) : (
                      <motion.div key="clock" initial={false} className="flex flex-col items-center gap-1">
                        <span className={cn("font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-5xl",
                          phase === "break" ? "text-teal-300" : isLowTime ? "text-primary" : phase === "running" ? "text-foreground" : "text-muted-foreground")}>
                          {formatClock(phase === "break" ? breakRemaining : displayRemaining)}
                        </span>
                        <span className="type-caption uppercase tracking-[0.2em] text-muted-foreground">
                          {phase === "running"
                            ? (isLowTime
                              ? t("focus:ring.finalMinute", { defaultValue: "final minute" })
                              : t("focus:ring.inProgress", { defaultValue: "in progress" }))
                            : phase === "paused"
                              ? t("focus:ring.paused", { defaultValue: "paused" })
                              : phase === "break"
                                ? t("focus:ring.breathe", { defaultValue: "breathe" })
                                : phase === "celebrating"
                                  ? t("focus:ring.complete", { defaultValue: "complete" })
                                  : t("focus:ring.ready", { defaultValue: "ready" })}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Controls */}
              <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                {(phase === "running" || phase === "paused") ? (
                  <>
                    <Button size="lg" className="rounded-xl interactive-press" onClick={() => void handlePause()}>
                      {phase === "running"
                        ? <><Pause className="size-4" /> {t("focus:btn.pause", { defaultValue: "Pause" })}</>
                        : <><Play className="size-4" /> {t("focus:btn.resume", { defaultValue: "Resume" })}</>}
                    </Button>
                    <Button size="lg" variant="outline" className="rounded-xl interactive-press"
                      onClick={() => void handleFinish(true)} disabled={busy}>
                      <StopCircle className="size-4" /> {t("focus:btn.endEarly", { defaultValue: "End early" })}
                    </Button>
                  </>
                ) : (
                  <Button size="lg" className="rounded-xl interactive-press" onClick={() => void handleStart()}
                    disabled={!subjectId || busy || phase === "celebrating"}>
                    {busy ? (
                      <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                        className="size-4 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                    ) : <Play className="size-4" />}
                    {phase === "break"
                      ? t("focus:btn.skipBreak", { defaultValue: "Skip break · start next" })
                      : t("focus:btn.start", { defaultValue: "Start session" })}
                  </Button>
                )}
                <Button size="lg" variant="outline" className="rounded-xl interactive-press"
                  onClick={() => { setPhase("idle"); setSession(null); setFocusMode("idle"); }}
                  disabled={phase === "running" || phase === "paused" || phase === "celebrating" || busy}>
                  <RotateCcw className="size-4" /> {t("focus:btn.reset", { defaultValue: "Reset" })}
                </Button>
              </div>

              {/* Reflection (celebrating) */}
              <AnimatePresence>
                {phase === "celebrating" && sessionResult && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className="mt-4 flex flex-col items-center gap-2">
                    {sessionResult.taskId && (
                      <Button size="sm" variant="outline" className="rounded-lg"
                        onClick={() => {
                          void toggleTodo({ todoId: sessionResult.taskId as never })
                            .then(() => toast.success(t("focus:toast.taskDone", { defaultValue: "Task marked done — nice." })))
                            .catch(() => toast.error(t("focus:error.task", { defaultValue: "Could not update the task." })));
                        }}>
                        <ListTodo className="size-3.5" /> {t("focus:btn.markTaskDone", { defaultValue: "Mark linked task done" })}
                      </Button>
                    )}
                    {sessionResult.reflectionSaved ? (
                      <p className="type-caption text-teal-300">{t("focus:reflection.saved", { defaultValue: "Reflection saved ✓" })}</p>
                    ) : (
                      <>
                        <p className="type-caption text-muted-foreground">{t("focus:reflection.prompt", { defaultValue: "How did it go?" })}</p>
                        <div className="flex items-center gap-1.5">
                          {([
                            { id: "deep", label: t("focus:reflection.deep", { defaultValue: "Went deep" }) },
                            { id: "solid", label: t("focus:reflection.solid", { defaultValue: "Solid" }) },
                            { id: "distracted", label: t("focus:reflection.distracted", { defaultValue: "Got distracted" }) },
                          ] as const).map((r) => (
                            <button key={r.id} type="button"
                              onClick={() => void handleReflection(r.id, r.id === "distracted" ? 2 : undefined)}
                              className="focus-ring interactive-press min-h-9 cursor-pointer rounded-lg border border-border px-2.5 text-[11px] font-medium text-muted-foreground transition hover:border-teal-400/30 hover:text-foreground">
                              {r.label}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Config */}
              <div className="mt-7 flex w-full flex-col items-center gap-3 border-t border-border pt-6">
                {/* Mode chips */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {MODES.map((m) => (
                    <button key={m.id} type="button" onClick={() => setActiveMode(m.id)} disabled={phase !== "idle"}
                      className={cn("focus-ring interactive-press cursor-pointer rounded-xl border px-3 py-2 type-mono text-[11px] transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50",
                        activeMode === m.id
                          ? "border-amber-400/40 bg-amber-400/10 text-amber-300 shadow-[0_0_16px_-6px_rgb(251,191,36/0.6)]"
                          : "border-border bg-muted/20 text-muted-foreground hover:text-foreground")}>
                      {m.label}
                      <span className="ml-1 opacity-40">{m.id === "custom" ? m.tag : m.breakMinutes > 0 ? `${m.minutes}+${m.breakMinutes}` : `${m.minutes}`}</span>
                    </button>
                  ))}
                </div>

                {/* Custom inputs */}
                {activeMode === "custom" && (
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <Input type="number" min={1} max={240} value={customMinutes} onChange={(e) => {
                        setCustomMinutes(e.target.value);
                      }} disabled={phase !== "idle"} placeholder="25" aria-label={t("focus:custom.minutesAria", { defaultValue: "Custom session minutes" })}
                        className="type-caption h-9 w-20 rounded-xl disabled:opacity-50" />
                      <span className="type-caption text-muted-foreground">{t("focus:custom.minFocus", { defaultValue: "min focus" })}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input type="number" min={0} max={30} value={customBreak} onChange={(e) => {
                        setCustomBreak(e.target.value);
                      }} disabled={phase !== "idle"} placeholder="0" aria-label={t("focus:custom.breakAria", { defaultValue: "Custom break minutes" })}
                        className="type-caption h-9 w-16 rounded-xl disabled:opacity-50" />
                      <span className="type-caption text-muted-foreground">{t("focus:custom.minBreak", { defaultValue: "min break" })}</span>
                    </div>
                  </div>
                )}

                {/* Subject + mission row */}
                <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
                  <div className="min-w-0 flex-1">
                    <Select value={subjectId} onValueChange={setSubjectId} disabled={phase !== "idle"}>
                      <SelectTrigger className="type-caption h-11 w-full rounded-xl" aria-label={t("focus:select.subject", { defaultValue: "Subject for this session..." })}>
                        <SelectValue placeholder={t("focus:select.subject", { defaultValue: "Subject for this session..." })} />
                      </SelectTrigger>
                      <SelectContent>
                        {subjects?.map((subject) => (
                          <SelectItem key={subject._id} value={subject._id as string}>{subject.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button variant="outline" className="h-11 shrink-0 rounded-xl"
                    onClick={() => setMissionPickerOpen(true)} disabled={phase !== "idle"}>
                    {mission ? (
                      <span className="flex min-w-0 items-center gap-1.5">
                        {mission.kind === "task" ? <ListTodo className="size-3.5 shrink-0 text-amber-300" /> : <GraduationCap className="size-3.5 shrink-0 text-amber-300" />}
                        <span className="max-w-36 truncate">{mission.label}</span>
                      </span>
                    ) : (
                      <><Target className="size-3.5" /> {t("focus:btn.mission", { defaultValue: "Mission" })}</>
                    )}
                  </Button>
                </div>

                {/* Sound + ritual row */}
                <div className="flex w-full max-w-md flex-col gap-2">
                  <div className="flex w-full items-center gap-2 rounded-xl border border-border px-3 py-2.5">
                    <button onClick={music.toggle} aria-label={music.playing ? t("focus:sound.pauseAria", { defaultValue: "Pause ambient sound" }) : t("focus:sound.playAria", { defaultValue: "Play ambient sound" })}
                      className={cn("focus-ring interactive-press flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors sm:size-9",
                        music.playing ? "bg-primary/15 text-primary" : "bg-muted/30 text-muted-foreground/60")}>
                      {music.playing ? <Volume2 className="size-3.5 animate-pulse" /> : <VolumeX className="size-3.5" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="type-caption font-semibold text-foreground/80">{t("focus:sound.title", { defaultValue: "Atmosphere" })}</p>
                      <p className="type-caption text-muted-foreground/60">
                        {music.playing ? music.track.label : t("focus:sound.hint", { defaultValue: "Play to focus" })}
                      </p>
                    </div>
                    <button onClick={() => music.cycleTrack(1)} aria-label={t("focus:sound.nextAria", { defaultValue: "Next track" })}
                      className="focus-ring interactive-press flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted/30 text-muted-foreground/60 transition-colors hover:text-foreground sm:size-9">
                      <SkipForward className="size-3.5" />
                    </button>
                    <AudioLines className="hidden size-3.5 text-muted-foreground/40 sm:block" aria-hidden />
                  </div>

                  {/* Auto scenes */}
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                    <div className="min-w-0">
                      <p className="type-caption font-semibold text-foreground/80">{t("focus:scenes.title", { defaultValue: "Auto scenes" })}</p>
                      <p className="type-caption text-muted-foreground/60">
                        {music.autoScene
                          ? t("focus:scenes.on", {
                              defaultValue: "Each mode starts its own atmosphere{{scene}}",
                              scene: music.sceneForMode(activeMode)
                                ? ` · ${SCENES.find((s) => s.id === music.sceneForMode(activeMode))?.label ?? ""}`
                                : " · —",
                            })
                          : t("focus:scenes.off", { defaultValue: "Off — you choose the sound" })}
                      </p>
                    </div>
                    <Switch checked={music.autoScene} onCheckedChange={music.setAutoScene}
                      aria-label={t("focus:scenes.switchAria", { defaultValue: "Automatically apply an audio scene when a session starts" })} />
                  </div>
                </div>

                {/* Keyboard hint */}
                <p className="type-caption text-muted-foreground/40">
                  <kbd className="rounded border border-border bg-muted/30 px-1.5 py-0.5 text-[10px]">Space</kbd> {t("focus:kbd.space", { defaultValue: "start / pause" })}
                  &nbsp;&middot;&nbsp;
                  <kbd className="rounded border border-border bg-muted/30 px-1.5 py-0.5 text-[10px]">Esc</kbd> {t("focus:kbd.esc", { defaultValue: "end early (keeps minutes)" })}
                </p>
              </div>
            </div>

            {/* Active session badge */}
            {selectedSubject && (phase === "running" || phase === "paused") && (
              <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="absolute bottom-4 left-4">
                <Badge className="gap-1 border-amber-400/15 bg-amber-400/10 font-mono text-[10px] text-amber-300">
                  {t("focus:badge.loggingTo", {
                    defaultValue: "logging to: {{subject}}{{mission}}",
                    subject: selectedSubject.name,
                    mission: mission ? ` · ${mission.label.slice(0, 24)}` : "",
                  })}
                </Badge>
              </motion.div>
            )}
          </div>

          {/* ───── Right rail ───── */}
          <div className="flex flex-col gap-4">
            {/* Week activity chart */}
            <div className="glass-panel flex flex-col rounded-2xl p-5">
              <p className="type-mono text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                {t("focus:thisWeek", { defaultValue: "// this week" })}
              </p>
              <div className="mt-4 flex items-end justify-between gap-1.5" style={{ height: 80 }}>
                {weekDays.map((day, i) => {
                  const entry = weekData[i];
                  const mins = entry ? Math.round(entry.seconds / 60) : 0;
                  const height = weekMaxMin > 0 ? Math.max(4, (mins / weekMaxMin) * 100) : 4;
                  const isToday = day.date === todayKey;
                  const d = new Date(day.date + "T12:00:00");
                  return (
                    <div key={day.date} className="flex flex-1 flex-col items-center gap-1.5">
                      <span className="type-caption text-[10px] tabular-nums text-muted-foreground/60">{mins > 0 ? `${mins}m` : ""}</span>
                      <div className="flex w-full flex-1 items-end">
                        <motion.div
                          initial={{ height: 4 }} animate={{ height: `${height}%` }}
                          transition={{ duration: 0.4, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                          className={cn("w-full rounded-t-md transition-colors",
                            isToday ? "bg-amber-400/60" : mins > 0 ? "bg-primary/40" : "bg-muted/40")} />
                      </div>
                      <span className={cn("type-caption text-[10px]", isToday ? "font-bold text-amber-300" : "text-muted-foreground/50")}>
                        {dayLabels[d.getDay()]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Focus intelligence (preserved component — same props) */}
            <FocusIntelligence
              overview={overview}
              streak={streak ? { currentStreak: streak.currentStreak, longestStreak: streak.longestStreak } : undefined}
              dailyGoal={dailyGoal}
              todayMinutes={todayData.minutes}
            />

            {/* Recent sessions */}
            <div className="glass-panel flex flex-col rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <p className="type-mono text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                  {t("focus:recentSessions", { defaultValue: "// recent sessions" })}
                </p>
                <div className="flex items-center gap-2">
                  {totalFocusMinutes > 0 && (
                    <span className="type-mono text-[10px] text-muted-foreground">
                      <span className="font-semibold text-foreground">{totalFocusMinutes}</span>{" "}
                      {t("focus:minTotal", { defaultValue: "min total" })}
                    </span>
                  )}
                  <History className="size-4 text-muted-foreground" />
                </div>
              </div>

              {recentSessions === undefined ? (
                <div className="flex flex-col gap-2 py-6" aria-hidden>
                  <SkeletonLine className="h-11 rounded-xl" />
                  <SkeletonLine className="h-11 rounded-xl" />
                  <SkeletonLine className="h-11 rounded-xl" />
                </div>
              ) : recentSessions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <div className="flex size-12 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300/60">
                    <Flame className="size-6" />
                  </div>
                  <p className="type-h3 mt-4 text-foreground/80">{t("focus:noSessionsTitle", { defaultValue: "No sessions yet" })}</p>
                  <p className="type-body mt-1 max-w-xs text-muted-foreground">
                    {t("focus:noSessionsBody", { defaultValue: "Complete a focus session and your history appears here." })}
                  </p>
                </div>
              ) : (
                <div className="mt-3 max-h-[280px] space-y-2 overflow-y-auto pr-1" data-scroll-contain>
                  {recentSessions.slice(0, 12).map((s, i) => {
                    const d = new Date(s.startedAt);
                    const timeStr = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                    const dateStr = d.toLocaleDateString([], { month: "short", day: "numeric" });
                    return (
                      <motion.div key={s._id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.3, delay: 0.03 * i, ease: [0.22, 1, 0.36, 1] }}
                        className="glass-soft flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 hover-lift">
                        <div className="min-w-0">
                          <p className="type-body truncate text-sm font-semibold">{s.subjectName}</p>
                          <p className="type-caption text-muted-foreground/60">{dateStr} · {timeStr}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="type-mono text-sm font-bold tabular-nums">{Math.round(s.durationSeconds / 60)}<span className="text-xs font-normal text-muted-foreground/50">m</span></p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Per-subject breakdown */}
            {history && history.length > 0 && (
              <div className="glass-panel flex flex-col rounded-2xl p-5">
                <p className="type-mono text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                  {t("focus:bySubject", { defaultValue: "// by subject" })}
                </p>
                <div className="mt-3 space-y-2">
                  {history.slice(0, 6).map((entry, i) => (
                    <motion.div key={entry.subjectId} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.04 * i, ease: [0.22, 1, 0.36, 1] }}
                      className="glass-soft flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 hover-lift">
                      <div className="min-w-0">
                        <p className="type-body truncate font-semibold">{entry.subjectName}</p>
                        <p className="type-caption text-muted-foreground">
                          {t("focus:sessionCount", { defaultValue: "{{count}} session(s)", count: entry.count })}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="type-mono text-sm font-bold tabular-nums">{entry.hours} h</p>
                        <p className="type-caption text-muted-foreground">{Math.round(entry.seconds / 60)} min</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* AI recap */}
        <AnimatePresence>
          {recapText && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
              className="glass-panel mx-auto flex w-full max-w-5xl items-start gap-3 rounded-2xl p-5">
              <Sparkles className="mt-0.5 size-5 shrink-0 text-amber-300" />
              <div className="min-w-0 flex-1">
                <p className="type-mono mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
                  {t("focus:recapTitle", { defaultValue: "// study recap" })}
                </p>
                <p className="type-body leading-relaxed text-muted-foreground">{recapText}</p>
              </div>
              <button onClick={() => setRecapText(null)} aria-label={t("focus:recapDismiss", { defaultValue: "Dismiss recap" })}
                className="focus-ring interactive-press shrink-0 cursor-pointer rounded-lg p-1 text-muted-foreground/50 transition-colors hover:text-foreground">
                <XCircle className="size-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mission picker dialog (preserved component) */}
        <MissionPicker
          open={missionPickerOpen}
          onOpenChange={setMissionPickerOpen}
          subjectId={subjectId}
          current={mission}
          onPick={setMission}
        />

        {/* Quiz prompt (preserved flow) */}
        <Dialog open={quizPromptOpen} onOpenChange={setQuizPromptOpen}>
          <DialogContent className="glass-panel rounded-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 type-h3"><Sparkles className="size-4 text-amber-300" /> {t("focus:quizPrompt.title", { defaultValue: "Nice work" })}</DialogTitle>
              <DialogDescription className="type-body">
                {selectedSubject
                  ? t("focus:quizPrompt.body", {
                      defaultValue: "You just logged {{minutes}} min of {{subject}}. Want a quick check to lock it in?",
                      minutes: sessionResult?.completedMinutes ?? 0,
                      subject: selectedSubject.name,
                    })
                  : t("focus:quizPrompt.bodyPlain", { defaultValue: "Great session! Want a quick quiz?" })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" className="interactive-press rounded-xl" onClick={() => setQuizPromptOpen(false)}>
                {t("focus:quizPrompt.notNow", { defaultValue: "Not now" })}
              </Button>
              <Button className="interactive-press rounded-xl" onClick={() => { setQuizPromptOpen(false); setQuizOpen(true); }} disabled={!subjectId}>
                <Sparkles className="size-4" /> {t("focus:quizPrompt.start", { defaultValue: "Start quiz" })}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <QuizFlow open={quizOpen} onOpenChange={setQuizOpen} initialSubjectId={subjectId || undefined} title={t("focus:quiz.title", { defaultValue: "Quick check" })} />
    </DashboardShell>
  );
}
