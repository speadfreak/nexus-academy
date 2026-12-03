// ═══════════════════════════════════════════════════════════════════════
// TutorRoom — shared core (types · constants · helpers · micro-primitives)
//
// Wave-2 rebuild of the /tutor study room (src/pages/Tutor.tsx stays the
// live route until verification completes). This module holds everything
// the TutorRoom file cluster shares: the tutor modes, the Ethiopian
// curriculum starters, the subject glyph map, day-bucket helpers, the
// readiness model, the image downscaler and two tiny components (the ✦
// mark and the quiet message action buttons).
//
// NO Convex calls live here — queries/actions are lifted to TutorRoom.tsx
// and passed down (single-subscription discipline).
// ═══════════════════════════════════════════════════════════════════════

import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  Atom,
  Beaker,
  BookOpen,
  Brain,
  BrainCircuit,
  Calculator,
  Globe,
  GraduationCap,
  MessageCircle,
  PenLine,
  Search,
  Target,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ── Types ───────────────────────────────────────────────────────────────

export type MessageFileMeta = {
  name: string;
  mime: string;
  size: number;
  chars: number;
  pages?: number;
};

export type MessageDoc = {
  _id: string;
  role: "user" | "assistant";
  content: string;
  images?: string[];
  files?: MessageFileMeta[];
  createdAt: number;
};

export type TutorMode = "learn" | "practice" | "exam" | "revision" | "solve" | "quiz";

export type SubjectRow = { _id: string; name: string; stream: string; slug: string };

export type SearchResult = {
  messageId: string;
  conversationId: string;
  title: string;
  role: "user" | "assistant";
  snippet: string;
  createdAt: number;
};

export type QueueStatus = {
  status: string;
  position: number;
  etaSeconds: number;
  attempts?: number;
  createdAt?: number;
};

/** One row of ai.listConversations (fields the room consumes). */
export type ConversationRow = {
  _id: string;
  title?: string;
  subjectName: string | null;
  subjectId?: string;
  contentId?: string;
  contentTitle?: string | null;
  updatedAt: number;
};

// ── Tutor modes — each mode reshapes how the AI behaves (the system
// prompt block is injected server-side). Rendered as calm tabs with a
// sliding gold underline. ────────────────────────────────────────────────

export const MODES: {
  id: TutorMode;
  label: string;
  icon: React.ElementType;
  hint: string;
}[] = [
  {
    id: "learn",
    label: "Learn",
    icon: Brain,
    hint: "Concepts explained step by step, with a worked example.",
  },
  {
    id: "practice",
    label: "Practice",
    icon: PenLine,
    hint: "One exam-style question at a time — it grades your answers.",
  },
  {
    id: "exam",
    label: "Exam Mode",
    icon: GraduationCap,
    hint: "Strict national-exam simulation. No hints. Running score.",
  },
  {
    id: "revision",
    label: "Quick Revision",
    icon: Zap,
    hint: "Ultra-short key facts, formulas and exam traps.",
  },
  {
    id: "solve",
    label: "Solve With Me",
    icon: Search,
    hint: "Guided reasoning — you attempt each step before I reveal it.",
  },
  {
    id: "quiz",
    label: "Quiz Me",
    icon: Target,
    hint: "Adaptive 5-question quiz that finds your weak sub-topics.",
  },
];

export const MODE_STORAGE_KEY = "learnyx.tutor.mode";
export const GRADE_STORAGE_KEY = "learnyx.tutor.grade";
export const CONCISE_STORAGE_KEY = "learnyx.tutor.concise";
export const VOICE_OUT_STORAGE_KEY = "learnyx.tutor.voiceOut";
export const TOOLS_STORAGE_KEY = "learnyx.tutor.tools";
/** Desktop workspace — conversation-rail collapse preference. Unset falls
 * back to the viewport (expanded on xl+ desks, collapsed on narrower
 * laptops where chat readability wins). */
export const RAIL_STORAGE_KEY = "learnyx.tutor.railOpen";

// ── Starters — grounded in the Ethiopian curriculum + the student's
// stream (same prompts as the old room; they seed real sendMessage calls).
// ────────────────────────────────────────────────────────────────────────

export const STARTERS: Record<string, string[]> = {
  natural: [
    "Explain Newton's Third Law with an example from everyday life.",
    "Walk me through balancing a chemical equation step by step.",
    "What's the difference between mitosis and meiosis?",
  ],
  social: [
    "Summarise the causes of the 1974 Ethiopian revolution.",
    "Explain the difference between demand and quantity demanded.",
    "Describe Ethiopia's major climate regions in simple terms.",
  ],
  common: [
    "Walk me through solving a quadratic equation step by step.",
    "Explain when to use 'which' vs 'that', with examples.",
    "Give me a practice reasoning question like the SAT exam.",
  ],
};

export const GENERAL_STARTERS = [
  "Give me a 3-day revision plan for my stream's exams.",
  "How should I approach a past national exam paper?",
  "Quiz me on anything I've studied — keep it exam-style.",
];

// ── Subject icon map — every conversation gets a distinctive glyph ──────

const SUBJECT_ICONS: Record<string, React.ElementType> = {
  Physics: Atom,
  Chemistry: Beaker,
  Biology: BrainCircuit,
  Mathematics: Calculator,
  English: BookOpen,
  "English Language": BookOpen,
  History: Globe,
  Geography: Globe,
  Economics: GraduationCap,
  Civics: GraduationCap,
  "Civic and Ethical Education": GraduationCap,
  SAT: BrainCircuit,
  General: MessageCircle,
};

export function getSubjectIcon(name: string | null | undefined): React.ElementType {
  if (!name) return MessageCircle;
  if (SUBJECT_ICONS[name]) return SUBJECT_ICONS[name];
  for (const [key, icon] of Object.entries(SUBJECT_ICONS)) {
    if (name.toLowerCase().includes(key.toLowerCase())) return icon;
  }
  return MessageCircle;
}

// ── Guided Study Session — a coached 30-minute session in four timed
// phases that awards real focus XP at the end (prompts are sent verbatim
// through sendMessage). ──────────────────────────────────────────────────

export const SESSION_PHASES = [
  {
    id: "warmup",
    label: "Warm-up",
    minutes: 5,
    prompt: (s: string) =>
      `Phase 1 — Warm-up (5 min): ask me 3 quick recall questions on ${s} fundamentals to activate what I already know. One at a time.`,
  },
  {
    id: "learn",
    label: "Learn",
    minutes: 10,
    prompt: (s: string) =>
      `Phase 2 — Learn (10 min): teach me the most exam-important ${s} concepts step by step, one at a time, with worked examples.`,
  },
  {
    id: "practice",
    label: "Practice",
    minutes: 10,
    prompt: (s: string) =>
      `Phase 3 — Practice (10 min): exam-style questions on today's material, one at a time. Grade my answers honestly.`,
  },
  {
    id: "challenge",
    label: "Challenge",
    minutes: 5,
    prompt: (s: string) =>
      `Phase 4 — Challenge (5 min): give me your single hardest question on today's material.`,
  },
] as const;

export const SESSION_PHASE_STARTS = [0, 5, 15, 25]; // minute boundaries
export const SESSION_TOTAL_MINUTES = 30;

export type SessionState = {
  subjectId: string;
  subjectName: string;
  startedAt: number;
  phaseIndex: number;
  running: boolean;
  userMessages: number;
} | null;

// ── Helpers ─────────────────────────────────────────────────────────────

/** Downscale an image file to a compact JPEG data URL for vision upload.
 *  1600px / 0.82 keeps dense exam-page text legible for the vision model. */
export async function fileToDownscaledDataUrl(
  file: File,
  maxDim = 1600,
  quality = 0.82,
): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) {
    // Fallback: raw data URL. The backend cap may reject oversized files.
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

/** Readiness model — merges every completed result (paper exams, mock
 * exams, quizzes) into a per-subject readiness score. Recent results weigh
 * more (5,4,3,2,1), so improvement shows up fast. */
export function computeReadiness(
  rows: { subjectName: string | null; scorePct: number | null; status: string; date: number }[],
): { per: Map<string, number>; overall: number | null } {
  const bySubject = new Map<string, { score: number; date: number }[]>();
  for (const row of rows) {
    if (!row.subjectName || row.scorePct === null || row.status !== "completed") continue;
    const list = bySubject.get(row.subjectName) ?? [];
    list.push({ score: row.scorePct, date: row.date });
    bySubject.set(row.subjectName, list);
  }
  const per = new Map<string, number>();
  for (const [name, entries] of bySubject) {
    const recent = entries.sort((a, b) => b.date - a.date).slice(0, 5);
    const weights = [5, 4, 3, 2, 1].slice(0, recent.length);
    const wsum = weights.reduce((a, b) => a + b, 0);
    per.set(
      name,
      Math.round(
        recent.reduce((acc, e, i) => acc + e.score * weights[i], 0) / wsum,
      ),
    );
  }
  const values = [...per.values()];
  const overall = values.length
    ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
    : null;
  return { per, overall };
}

export function readinessColor(pct: number): string {
  if (pct >= 70) return "bg-emerald-400";
  if (pct >= 50) return "bg-amber-400";
  return "bg-rose-400";
}

/** Day buckets for the conversation directory — Today / Yesterday / This
 * week / Earlier. The study room reads like a study journal. */
export function conversationBucket(updatedAt: number): "today" | "yesterday" | "week" | "earlier" {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (updatedAt >= startOfToday) return "today";
  if (updatedAt >= startOfToday - 86_400_000) return "yesterday";
  if (updatedAt >= startOfToday - 6 * 86_400_000) return "week";
  return "earlier";
}

export const BUCKET_TKEYS: Record<string, string> = {
  today: "tutor:bucketToday",
  yesterday: "tutor:bucketYesterday",
  week: "tutor:bucketWeek",
  earlier: "tutor:bucketEarlier",
};

export const BUCKET_DEFAULTS: Record<string, string> = {
  today: "Today",
  yesterday: "Yesterday",
  week: "Previous 7 days",
  earlier: "Earlier",
};

/** DEV HARNESS ONLY — window.__REBUILD_STATE__ is set by the rebuild
 * harness (undefined in production). In harness "default" state the room
 * auto-opens the most recent conversation so screenshots exercise the real
 * message pipeline (math/table rendering). Production never auto-opens. */
export function isHarnessDefaultState(): boolean {
  if (typeof window === "undefined") return false;
  return (window as { __REBUILD_STATE__?: string }).__REBUILD_STATE__ === "default";
}

// ── Micro-primitives ────────────────────────────────────────────────────

/** The ✦ Learnyx mark — a single glyph, used sparingly. */
export function TutorMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block leading-none text-primary", className)}
    >
      ✦
    </span>
  );
}

/** Message action buttons — tiny, quiet, revealed on hover. Actions exist
 * everywhere but never shout (premium rule kept from the old room). */
export function MsgAction({
  icon: Icon,
  label,
  onClick,
  disabled,
  spinning,
  active,
}: {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  spinning?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 type-mono text-[10px] transition-colors sm:py-1",
        "text-muted-foreground/60 hover:bg-primary/10 hover:text-foreground",
        active && "text-primary hover:text-primary",
        disabled && "cursor-not-allowed opacity-40 hover:bg-transparent",
      )}
    >
      <motion.span
        animate={spinning ? { rotate: 360 } : { rotate: 0 }}
        transition={spinning ? { duration: 1.1, repeat: Infinity, ease: "linear" } : { duration: 0.2 }}
        className="flex"
      >
        <Icon className="size-3" />
      </motion.span>
      {label}
    </button>
  );
}

/** Copy action pair — shared by both message kinds. */
export function useCopyLabel() {
  const { t } = useTranslation("tutor");
  return {
    copy: t("tutor:copy", { defaultValue: "Copy" }),
    copied: t("tutor:copied", { defaultValue: "Copied" }),
  };
}

/** Tiny inline branch glyph — kept next to the mark for cohesion. */
export function GitBranchGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("size-3", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="6" cy="6" r="2.4" />
      <circle cx="6" cy="18" r="2.4" />
      <circle cx="18" cy="6" r="2.4" />
      <path d="M6 8.4v7.2M18 8.4c0 4-4 5.6-8 5.6" />
    </svg>
  );
}
