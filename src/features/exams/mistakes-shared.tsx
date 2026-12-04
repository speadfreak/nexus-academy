// ═══════════════════════════════════════════════════════════════════════
// MISTAKES SHARED — primitives for the Mistake Lab family
// (MistakeLab, MistakePracticeRunner). Wave 3-b, MERIDIAN.
//
// The honesty rules of this surface are visual too: provenance chips
// (official paper vs AI practice, teacher-verified) are ALWAYS rendered,
// and relTime speaks in deltas of real timestamps.
// ═══════════════════════════════════════════════════════════════════════

import { Check, FileText, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";

export type MistakeSource = "digital_paper" | "quiz" | "mock_exam" | "daily_challenge";

/** Relative-time formatter shared with the old pages ("in 3h" / "2d overdue"). */
export function relTime(ms: number): string {
  const diff = ms - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  const hours = Math.round(abs / 3600000);
  const days = Math.round(abs / 86400000);
  const unit = mins < 60 ? `${mins}m` : hours < 48 ? `${hours}h` : `${days}d`;
  return diff >= 0 ? `in ${unit}` : `${unit} overdue`;
}

export const SOURCE_LABEL: Record<MistakeSource, string> = {
  digital_paper: "Past paper",
  quiz: "Practice quiz",
  mock_exam: "Mock exam",
  daily_challenge: "Daily challenge",
};

export function useSourceLabel(): (source: MistakeSource) => string {
  const { t } = useTranslation("dashboard");
  return (source: MistakeSource) =>
    t(`mistakes.source.${source}`, { defaultValue: SOURCE_LABEL[source] ?? source });
}

/** Official past paper — the answer came from the paper's own key. */
export function OfficialChip({ label }: { label: string }) {
  return (
    <span className="type-caption inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
      <FileText className="size-3" aria-hidden /> {label}
    </span>
  );
}

/** AI practice set — generated practice, never an official key. */
export function PracticeSetChip({ label }: { label: string }) {
  return (
    <span className="type-caption inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
      <Sparkles className="size-3" aria-hidden /> {label}
    </span>
  );
}

/** Teacher-verified transcription / teacher-edited paper. */
export function VerifiedChip({ label }: { label: string }) {
  return (
    <span className="type-caption inline-flex items-center gap-1 rounded-full border border-teal-400/25 bg-teal-400/10 px-2 py-0.5 text-[10px] font-semibold text-teal-300">
      <Check className="size-3" aria-hidden /> {label}
    </span>
  );
}
