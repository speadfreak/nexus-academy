// NoteComposer — the shared note form used by BOTH the create flow ("pin a
// note") and the edit flow. Fields are exactly the old page's: content,
// subject, difficulty tag, color. The 2,000-char limit mirrors the backend
// (notes.create / notes.update) with an honest live counter.

import { useTranslation } from "react-i18next";
import { Check, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ColorDots } from "./bits";
import {
  MAX_NOTE_CHARS,
  type NoteColor,
  type NoteDraft,
  type SubjectRow,
} from "./notesMeta";

export function NoteComposer({
  mode,
  draft,
  subjects,
  busy,
  onChange,
  onSubmit,
  onCancel,
}: {
  mode: "create" | "edit";
  draft: NoteDraft;
  subjects: SubjectRow[] | undefined;
  busy: boolean;
  onChange: (patch: Partial<NoteDraft>) => void;
  onSubmit: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation("notes");
  const overLimit = draft.content.length > MAX_NOTE_CHARS;

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) onSubmit();
      }}
    >
      <Textarea
        value={draft.content}
        onChange={(e) => onChange({ content: e.target.value })}
        placeholder={t("contentPlaceholder", {
          defaultValue: "e.g. Newton's second law: F = ma — remember to convert grams to kilograms first…",
        })}
        rows={mode === "edit" ? 7 : 6}
        aria-label={t("contentLabel", { defaultValue: "Note text" })}
        className="type-body rounded-xl border-border bg-card font-mono"
      />

      <div className="flex items-center justify-between gap-3">
        <span
          className={`type-mono text-[10px] ${overLimit ? "font-bold text-rose-300" : "text-muted-foreground/60"}`}
          aria-live="polite"
        >
          {t("charCount", {
            defaultValue: "{{count}} / {{max}}",
            count: draft.content.length,
            max: MAX_NOTE_CHARS,
          })}
        </span>
        <span className="type-caption hidden text-muted-foreground/60 sm:block">
          {t("latexHint", { defaultValue: "Markdown + LaTeX ($…$ / $$…$$) render in the note." })}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Select
          value={draft.subjectId}
          onValueChange={(value) => onChange({ subjectId: value })}
        >
          <SelectTrigger
            className="h-9 w-[10.5rem] rounded-xl border-border bg-card text-xs"
            aria-label={t("subjectLabel", { defaultValue: "Subject" })}
          >
            <SelectValue placeholder={t("subjectPlaceholder", { defaultValue: "Subject" })} />
          </SelectTrigger>
          <SelectContent>
            {(subjects ?? []).map((subject) => (
              <SelectItem key={subject._id} value={subject._id}>
                {subject.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={draft.difficulty}
          onValueChange={(value) => onChange({ difficulty: value as NoteDraft["difficulty"] })}
        >
          <SelectTrigger
            className="h-9 w-[9rem] rounded-xl border-border bg-card text-xs"
            aria-label={t("difficulty", { defaultValue: "Difficulty" })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{t("noTag", { defaultValue: "No tag" })}</SelectItem>
            <SelectItem value="easy">{t("easy", { defaultValue: "Easy" })}</SelectItem>
            <SelectItem value="medium">{t("medium", { defaultValue: "Medium" })}</SelectItem>
            <SelectItem value="hard">{t("hard", { defaultValue: "Hard" })}</SelectItem>
          </SelectContent>
        </Select>

        <ColorDots
          value={draft.color}
          onChange={(color: NoteColor) => onChange({ color })}
          namePrefix={t("colorGroup", { defaultValue: "Note color" })}
        />
      </div>

      <div className="flex items-center gap-2 pt-1">
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-xl border-border bg-card interactive-press"
            onClick={onCancel}
            disabled={busy}
          >
            {t("cancel", { defaultValue: "Cancel" })}
          </Button>
        ) : null}
        <Button type="submit" className="ml-auto rounded-xl interactive-press" disabled={busy || overLimit}>
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : mode === "edit" ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Plus className="size-4" aria-hidden />
          )}
          {mode === "edit"
            ? t("save", { defaultValue: "Save" })
            : t("pinNote", { defaultValue: "Pin note" })}
        </Button>
      </div>
    </form>
  );
}
