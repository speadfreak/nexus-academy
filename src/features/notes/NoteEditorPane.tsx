// NoteEditorPane — the right-hand pane of the two-pane workspace.
//
//   placeholder — nothing selected: honest "select a note" hint
//   view        — the note, rendered with the same AiText renderer the old
//                 page used (markdown + KaTeX), plus the full action rail
//   create      — the composer (was the old always-visible quick-create panel)
//   edit        — the composer pre-filled, saving via notes.update
//
// The SAME component renders inside the desktop grid column and inside the
// mobile full-screen slide-in — only the header action affordances differ
// (inline rail on desktop, ellipsis → bottom sheet on mobile).

import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  Brain,
  Loader2,
  MoreHorizontal,
  MousePointerClick,
  Pencil,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionCard, EmptyState } from "@/components/ds/app";
import { AiText } from "@/components/math";
import { cn } from "@/lib/utils";
import { DifficultyBadge } from "./bits";
import { NoteComposer } from "./NoteComposer";
import {
  formatRelative,
  MAX_NOTE_CHARS,
  type NoteDraft,
  type NoteRow,
  type SubjectRow,
} from "./notesMeta";

export type EditorMode = "placeholder" | "view" | "create" | "edit";

export function NoteEditorPane({
  mode,
  note,
  draft,
  subjects,
  creating,
  savingEdit,
  enhancing,
  generatingFlashcards,
  deleting,
  onChange,
  onSubmitDraft,
  onCancelDraft,
  onEdit,
  onEnhance,
  onFlashcards,
  onDelete,
  onNewNote,
  onOpenActionsSheet,
}: {
  mode: EditorMode;
  note: NoteRow | null;
  draft: NoteDraft;
  subjects: SubjectRow[] | undefined;
  creating: boolean;
  savingEdit: boolean;
  enhancing: boolean;
  generatingFlashcards: boolean;
  deleting: boolean;
  onChange: (patch: Partial<NoteDraft>) => void;
  onSubmitDraft: () => void;
  onCancelDraft: () => void;
  onEdit: () => void;
  onEnhance: () => void;
  onFlashcards: (() => void) | null;
  onDelete: () => void;
  onNewNote: () => void;
  onOpenActionsSheet: () => void;
}) {
  const { t } = useTranslation("notes");

  if (mode === "placeholder") {
    const tips = [
      { icon: Pencil, text: t("tipPin", { defaultValue: "Pin formulas, exam tricks or reminders per subject." }) },
      { icon: Sparkles, text: t("tipEnhance", { defaultValue: "Enhance tidies a messy note with AI — one tap." }) },
      { icon: Brain, text: t("tipAsk", { defaultValue: "Ask My Notes searches everything you've pinned." }) },
      { icon: StickyNote, text: t("tipTag", { defaultValue: "Mark subjects easy or hard — the tutor reads those tags." }) },
    ];
    return (
      <SectionCard className="lg:min-h-[540px]" bodyClassName="flex flex-col justify-center">
        <EmptyState
          icon={MousePointerClick}
          title={t("selectNoteTitle", { defaultValue: "Select a note" })}
          body={t("selectNoteBody", {
            defaultValue: "Pick a note from the list to read it here — or pin a new one.",
          })}
          action={
            <Button className="rounded-xl interactive-press" onClick={onNewNote}>
              <Plus className="size-4" aria-hidden />
              {t("newNote", { defaultValue: "New note" })}
            </Button>
          }
          className="pb-6"
        />
        <div className="glass-soft mx-auto mt-2 flex w-full max-w-sm flex-col gap-2.5 rounded-2xl p-4">
          {tips.map((tip) => (
            <div key={tip.text} className="flex items-start gap-2.5">
              <tip.icon className="mt-0.5 size-3.5 shrink-0 text-amber-300/80" aria-hidden />
              <span className="type-caption leading-relaxed text-muted-foreground">{tip.text}</span>
            </div>
          ))}
        </div>
      </SectionCard>
    );
  }

  if (mode === "create" || mode === "edit") {
    return (
      <SectionCard
        title={
          mode === "create"
            ? t("newNote", { defaultValue: "New note" })
            : t("editingTitle", { defaultValue: "Editing note" })
        }
        icon={Pencil}
        className="lg:min-h-[540px]"
        bodyClassName="flex flex-col"
      >
        <NoteComposer
          mode={mode}
          draft={draft}
          subjects={subjects}
          busy={mode === "edit" ? savingEdit : creating}
          onChange={onChange}
          onSubmit={onSubmitDraft}
          onCancel={onCancelDraft}
        />
      </SectionCard>
    );
  }

  // ── VIEW ──────────────────────────────────────────────────────────────
  const colorBar = note && (note.color ?? "default");
  const updated = formatRelative(note?.updatedAt);
  const created = formatRelative(note?.createdAt);

  return (
    <SectionCard
      className="lg:min-h-[540px]"
      bodyClassName="flex flex-col"
      title={
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{note?.subjectName || t("unknownSubject", { defaultValue: "Unknown" })}</span>
          <DifficultyBadge difficulty={note?.difficulty} />
        </span>
      }
      actions={
        <>
          {/* Desktop rail — identical affordances to the old note cards. */}
          <div className="hidden items-center gap-0.5 lg:flex">
            <button
              type="button"
              aria-label={t("editAria", { defaultValue: "Edit note" })}
              title={t("editAria", { defaultValue: "Edit note" })}
              onClick={onEdit}
              className="interactive-press cursor-pointer rounded-lg p-1.5 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
            >
              <Pencil className="size-3.5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label={t("enhanceAria", { defaultValue: "Enhance with AI" })}
              title={t("enhanceAria", { defaultValue: "Enhance with AI" })}
              disabled={enhancing}
              onClick={onEnhance}
              className="interactive-press cursor-pointer rounded-lg p-1.5 text-violet-400/80 transition-colors hover:text-violet-300 disabled:opacity-50"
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
                className="interactive-press cursor-pointer rounded-lg p-1.5 text-amber-400/80 transition-colors hover:text-amber-300 disabled:opacity-50"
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
              className="interactive-press cursor-pointer rounded-lg p-1.5 text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
            >
              {deleting ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="size-3.5" aria-hidden />
              )}
            </button>
          </div>

          {/* Mobile: actions live in the bottom sheet. */}
          <button
            type="button"
            aria-label={t("actions", { defaultValue: "Actions" })}
            onClick={onOpenActionsSheet}
            className="interactive-press flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground lg:hidden"
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </button>
        </>
      }
    >
      <motion.div
        key={note?._id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="flex min-h-0 flex-1 flex-col"
      >
        {colorBar === "default" ? null : (
          <span
            aria-hidden
            className={cn(
              "mb-3 h-1 w-10 rounded-full",
              colorBar === "blue" && "bg-teal-400/70",
              colorBar === "green" && "bg-emerald-400/70",
              colorBar === "amber" && "bg-amber-400/70",
              colorBar === "rose" && "bg-rose-400/70",
              colorBar === "violet" && "bg-violet-400/70",
            )}
          />
        )}
        <AiText text={note?.content ?? ""} className="type-body leading-7 text-foreground/90" />
        <div className="type-mono mt-auto pt-6 text-[10px] text-muted-foreground">
          {[
            updated ? t("updatedAgo", { defaultValue: "updated {{when}}", when: updated }) : "",
            created ? t("createdAgo", { defaultValue: "created {{when}}", when: created }) : "",
            note ? t("charCount", { defaultValue: "{{count}} / {{max}}", count: note.content.length, max: MAX_NOTE_CHARS }) : "",
          ]
            .filter(Boolean)
            .join("  ·  ")}
        </div>
      </motion.div>
    </SectionCard>
  );
}
