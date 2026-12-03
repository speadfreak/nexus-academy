// NoteCard — one note in the workspace list column. Color bar + tint carry
// the note's identity, the stretched-button pattern makes the whole card a
// 44px-friendly select target, and the desktop action rail (edit / enhance /
// flashcards / delete) keeps every old-page affordance one tap away. On
// mobile the card opens the editor pane — actions live in the bottom sheet.

import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { Brain, Loader2, Pencil, Sparkles, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { DifficultyBadge } from "./bits";
import { COLOR_META, formatRelative, noteColor, type NoteRow } from "./notesMeta";

export function NoteCard({
  note,
  preview,
  active,
  enhancing,
  generatingFlashcards,
  deleting,
  onOpen,
  onEdit,
  onEnhance,
  onFlashcards,
  onDelete,
}: {
  note: NoteRow;
  /** mathToPlainText preview — honest text, cheap to render in the list. */
  preview: string;
  active: boolean;
  enhancing: boolean;
  generatingFlashcards: boolean;
  deleting: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onEnhance: () => void;
  onFlashcards: (() => void) | null;
  onDelete: () => void;
}) {
  const { t } = useTranslation("notes");
  const colorMeta = COLOR_META[noteColor(note.color)];
  const updated = formatRelative(note.updatedAt);

  const railBtn =
    "cursor-pointer rounded-lg p-1.5 transition-colors interactive-press disabled:opacity-50";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "glass-panel hover-lift relative overflow-hidden rounded-2xl p-4 pl-5",
        colorMeta.tint,
        active && "ring-1 ring-amber-400/60",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", colorMeta.bar)} aria-hidden />

      {/* Stretched select target — whole card opens the editor pane. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={t("openNoteAria", { defaultValue: "Open note" })}
        className="absolute inset-0 z-[2] cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />

      <div className="pointer-events-none flex items-start justify-between gap-2">
        <p className="type-caption min-w-0 truncate font-semibold text-muted-foreground">
          {note.subjectName || t("unknownSubject", { defaultValue: "Unknown" })}
        </p>
        <DifficultyBadge difficulty={note.difficulty} />
      </div>

      <p className="pointer-events-none mt-2 line-clamp-3 text-sm leading-6 text-foreground/90">
        {preview || note.content}
      </p>

      <div className="relative z-10 mt-3 flex items-center justify-between gap-2">
        <span className="type-mono text-[10px] text-muted-foreground">
          {updated ? t("updatedAgo", { defaultValue: "updated {{when}}", when: updated }) : ""}
        </span>

        {/* Desktop action rail — on mobile the editor's bottom sheet owns these. */}
        <div className="hidden items-center gap-0.5 lg:flex">
          <button
            type="button"
            aria-label={t("editAria", { defaultValue: "Edit note" })}
            title={t("editAria", { defaultValue: "Edit note" })}
            onClick={onEdit}
            className={cn(railBtn, "text-muted-foreground hover:text-foreground")}
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t("enhanceAria", { defaultValue: "Enhance with AI" })}
            title={t("enhanceAria", { defaultValue: "Enhance with AI" })}
            disabled={enhancing}
            onClick={onEnhance}
            className={cn(railBtn, "text-violet-400/80 hover:text-violet-300")}
          >
            {enhancing ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="size-3.5" aria-hidden />
            )}
          </button>
          {onFlashcards ? (
            <button
              type="button"
              aria-label={t("flashcardsAria", { defaultValue: "Generate flashcards from this note" })}
              title={t("flashcardsAria", { defaultValue: "Generate flashcards from this note" })}
              disabled={generatingFlashcards}
              onClick={onFlashcards}
              className={cn(railBtn, "text-amber-400/80 hover:text-amber-300")}
            >
              {generatingFlashcards ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Brain className="size-3.5" aria-hidden />
              )}
            </button>
          ) : null}
          <button
            type="button"
            aria-label={t("deleteAria", { defaultValue: "Delete note" })}
            title={t("deleteAria", { defaultValue: "Delete note" })}
            disabled={deleting}
            onClick={onDelete}
            className={cn(railBtn, "text-muted-foreground hover:text-destructive")}
          >
            {deleting ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Trash2 className="size-3.5" aria-hidden />
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
