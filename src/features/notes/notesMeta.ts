// Notes workspace — shared types, constants and pure helpers.
//
// The backend contract lives unchanged in src/convex/notes.ts; this module
// only mirrors the shapes the rebuilt page consumes (see the contract table
// in NotesWorkspace.tsx).

export type Difficulty = "easy" | "medium" | "hard";
export type NoteColor = "default" | "blue" | "green" | "amber" | "rose" | "violet";
/** "" = all notes. "untagged" = notes without a difficulty tag. */
export type DifficultyFilter = "" | Difficulty | "untagged";

/** One row of `notes.list` — Doc<"notes"> plus the resolved subject fields.
 * `color` is stored as a plain string in the notes table (see the Convex
 * schema) — cast to NoteColor at the render boundary, same as the old page. */
export interface NoteRow {
  _id: string;
  userId?: string;
  subjectId: string;
  content: string;
  difficulty?: Difficulty;
  topicId?: string;
  color: string;
  createdAt?: number;
  updatedAt?: number;
  subjectName?: string;
  subjectSlug?: string;
}

/** Safe color resolution — unknown strings fall back to the parchment tint. */
export function noteColor(color: string | undefined | null): NoteColor {
  return color && color in COLOR_META ? (color as NoteColor) : "default";
}

/** Strip common markdown syntax from a math-stripped string so the list
 * preview reads as plain prose (the editor pane renders the full AiText). */
export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/^[ \t]*[-*+][ \t]+/gm, "• ")
    .replace(/^[ \t]*>[ \t]?/gm, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
}

export interface SubjectRow {
  _id: string;
  name: string;
  slug?: string;
  stream?: string;
}

/** The note form shape shared by the composer (create) and edit mode. */
export interface NoteDraft {
  subjectId: string;
  content: string;
  difficulty: Difficulty | "none";
  color: NoteColor;
}

export const EMPTY_DRAFT: NoteDraft = {
  subjectId: "",
  content: "",
  difficulty: "none",
  color: "default",
};

/** Backend rejects content > 2000 chars (notes.create / notes.update). */
export const MAX_NOTE_CHARS = 2000;

export const DIFFICULTY_META: Record<Difficulty, { label: string; classes: string }> = {
  easy: { label: "easy", classes: "border-emerald-400/50 bg-emerald-400/10 text-emerald-300" },
  medium: { label: "medium", classes: "border-amber-400/50 bg-amber-400/10 text-amber-300" },
  hard: { label: "hard", classes: "border-rose-400/50 bg-rose-400/10 text-rose-300" },
};

/** Color identity of a note — same mapping as the old page (amber/blue→teal/green/amber/rose/violet). */
export const COLOR_META: Record<NoteColor, { bar: string; tint: string; dot: string }> = {
  default: { bar: "bg-amber-400/70", tint: "bg-amber-400/[0.04]", dot: "bg-amber-400" },
  blue: { bar: "bg-teal-400/70", tint: "bg-teal-400/[0.05]", dot: "bg-teal-400" },
  green: { bar: "bg-emerald-400/70", tint: "bg-emerald-400/[0.05]", dot: "bg-emerald-400" },
  amber: { bar: "bg-amber-400/70", tint: "bg-amber-400/[0.05]", dot: "bg-amber-400" },
  rose: { bar: "bg-rose-400/70", tint: "bg-rose-400/[0.05]", dot: "bg-rose-400" },
  violet: { bar: "bg-violet-400/70", tint: "bg-violet-400/[0.05]", dot: "bg-violet-400" },
};

export const COLORS: NoteColor[] = ["default", "blue", "green", "amber", "rose", "violet"];

/** Compact relative time for the honest `updatedAt` the backend returns. */
export function formatRelative(ts: number | undefined): string {
  if (!ts) return "";
  const diff = Date.now() - ts;
  if (diff < 60_000) return "just now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(ts).toLocaleDateString();
}
