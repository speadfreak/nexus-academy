// Notes workspace — tiny shared presentational bits (badge, color dots).

import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import {
  COLORS,
  COLOR_META,
  DIFFICULTY_META,
  type Difficulty,
  type NoteColor,
} from "./notesMeta";

/** The easy/medium/hard tag — the student's own pacing signal for the tutor. */
export function DifficultyBadge({ difficulty }: { difficulty?: Difficulty | null }) {
  const { t } = useTranslation("notes");
  if (!difficulty) return null;
  const meta = DIFFICULTY_META[difficulty];
  if (!meta) return null;
  return (
    <span
      className={cn(
        "type-mono inline-flex items-center rounded-md border px-1.5 py-0.5 uppercase tracking-wider",
        meta.classes,
      )}
    >
      {t(meta.label, { defaultValue: meta.label })}
    </span>
  );
}

/** The six note colors. Same identity mapping as the old page. */
export function ColorDots({
  value,
  onChange,
  namePrefix,
  className,
}: {
  value: NoteColor;
  onChange: (color: NoteColor) => void;
  /** aria-label prefix so screen readers know which picker this is. */
  namePrefix: string;
  className?: string;
}) {
  const { t } = useTranslation("notes");
  const labels: Record<NoteColor, string> = {
    default: t("colorDefault", { defaultValue: "parchment" }),
    blue: t("colorBlue", { defaultValue: "teal" }),
    green: t("colorGreen", { defaultValue: "forest" }),
    amber: t("colorAmber", { defaultValue: "gold" }),
    rose: t("colorRose", { defaultValue: "terracotta" }),
    violet: t("colorViolet", { defaultValue: "plum" }),
  };
  return (
    <div
      className={cn("flex items-center gap-1", className)}
      role="group"
      aria-label={t("colorGroup", { defaultValue: "Note color" })}
    >
      {COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`${namePrefix}: ${labels[color]}`}
          aria-pressed={value === color}
          onClick={() => onChange(color)}
          className={cn(
            "interactive-press flex size-7 cursor-pointer items-center justify-center rounded-full border transition-transform",
            value === color ? "border-foreground/50" : "border-transparent",
          )}
        >
          <span className={cn("block size-4 rounded-full ring-1 ring-black/10", COLOR_META[color].bar)} />
        </button>
      ))}
    </div>
  );
}
