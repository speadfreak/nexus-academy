// ═══════════════════════════════════════════════════════════════════════
// NotesWorkspace — /notes (Wave 2 rebuild)
//
// The old single-column page becomes a fast two-pane workspace:
//   • list column — search, difficulty + subject filters, note cards
//   • editor pane — read / compose / edit in place (desktop)
//   • mobile      — list first; the editor slides in full-screen with a
//                   44px back control and a bottom sheet for note actions
//
// BACKEND CONTRACT (identical refs + arg shapes to src/pages/Notes.tsx):
//   subjects.getAll                      query  {}                    → Subject[]
//   notes.list                           query  { subjectId?: Id }    → NoteRow[]
//   notes.create                         mut    { subjectId, content, difficulty?, color? }
//   notes.update                         mut    { noteId, content, difficulty?, color? }
//   notes.remove                         mut    { noteId }
//   notes.enhanceNote                    action { content, subjectName? } → { enhanced }
//   notes.askMyNotes                     action { question, subjectId? } → { answer, relevantNotes }
//   flashcards.generateFromContent       action { contentId, subjectId, pageText, pageRange } → { cardCount }
//
// Subscription discipline: ONE notes.list subscription with stable args
// ({}); subject/difficulty/search filtering is client-side so the list
// re-filters instantly and per-subject counts stay honest. No polling.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAction, useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Brain,
  Camera,
  Pencil,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChipToggle, EmptyState, PageHeader, SkeletonLine } from "@/components/ds/app";
import { AiText, mathToPlainText } from "@/components/math";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { AskMyNotesPanel } from "./AskMyNotesPanel";
import { NoteCard } from "./NoteCard";
import { NoteEditorPane, type EditorMode } from "./NoteEditorPane";
import { OcrDialog } from "./OcrDialog";
import {
  EMPTY_DRAFT,
  type DifficultyFilter,
  type NoteDraft,
  type NoteRow,
  noteColor,
  stripMarkdown,
} from "./notesMeta";

/* Toast copy — same messages as the old page, i18n-wrapped. */
const COPIES = {
  pickSubject: "Pick a subject for the note.",
  writeSomething: "Write something first.",
} as const;

function NoteSkeleton() {
  return (
    <div className="glass-panel rounded-2xl p-4" aria-hidden>
      <SkeletonLine className="h-3 w-24" />
      <SkeletonLine className="mt-3 h-4 w-full" />
      <SkeletonLine className="mt-2 h-4 w-4/5" />
      <SkeletonLine className="mt-2 h-4 w-3/5" />
    </div>
  );
}

export default function NotesWorkspace() {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation("notes");
  const [searchParams, setSearchParams] = useSearchParams();
  const subjectParam = searchParams.get("subject") ?? "";

  // ── Backend contract ──────────────────────────────────────────────────
  const subjects = useQuery(api.subjects.getAll);
  const notes = useQuery(api.notes.list, {});
  const createNote = useMutation(api.notes.create);
  const updateNote = useMutation(api.notes.update);
  const deleteNote = useMutation(api.notes.remove);
  const enhanceNoteAction = useAction(api.notes.enhanceNote as never);
  const askMyNotesAction = useAction(api.notes.askMyNotes as never);
  const generateFlashcards = useAction(api.flashcards.generateFromContent as never);

  // ── List state ────────────────────────────────────────────────────────
  const [subjectFilter, setSubjectFilter] = useState(subjectParam);
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>("");
  const [searchQuery, setSearchQuery] = useState("");

  // ── Editor state ──────────────────────────────────────────────────────
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState<NoteDraft>(EMPTY_DRAFT);
  const [editDraft, setEditDraft] = useState<
    { id: string; content: string; difficulty: NoteDraft["difficulty"]; color: NoteDraft["color"] } | null
  >(null);
  const [creating, setCreating] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const [flashcardGenId, setFlashcardGenId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // ── Panels ────────────────────────────────────────────────────────────
  const [askOpen, setAskOpen] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [mobilePaneOpen, setMobilePaneOpen] = useState(false);
  const [actionsSheetNoteId, setActionsSheetNoteId] = useState<string | null>(null);

  // Keep the ?subject= deep link in sync (same behavior as the old page,
  // plus back/forward navigation now updates the chips too).
  useEffect(() => {
    setSubjectFilter(subjectParam);
  }, [subjectParam]);

  const applySubjectFilter = (id: string) => {
    setSubjectFilter(id);
    if (id) setSearchParams({ subject: id });
    else setSearchParams({});
  };

  // Escape closes the mobile action sheet.
  useEffect(() => {
    if (!actionsSheetNoteId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActionsSheetNoteId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actionsSheetNoteId]);

  // ── Derived data (single notes.list subscription, filtered client-side) ──
  const allNotes = useMemo(() => notes ?? [], [notes]);

  /** Full plain-text version of each note (search haystack + list preview). */
  const plainByNote = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of allNotes) {
      map.set(n._id, stripMarkdown(mathToPlainText(n.content)).replace(/\s+/g, " ").trim());
    }
    return map;
  }, [allNotes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allNotes.filter((n) => {
      if (subjectFilter && n.subjectId !== subjectFilter) return false;
      if (difficultyFilter === "untagged" && n.difficulty) return false;
      if (difficultyFilter && difficultyFilter !== "untagged" && n.difficulty !== difficultyFilter) return false;
      if (q) {
        const haystack = `${plainByNote.get(n._id) ?? n.content} ${n.subjectName ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allNotes, subjectFilter, difficultyFilter, searchQuery, plainByNote]);

  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of allNotes) map.set(n.subjectId, (map.get(n.subjectId) ?? 0) + 1);
    return map;
  }, [allNotes]);

  const difficultyCounts = useMemo(() => {
    const counts = { easy: 0, medium: 0, hard: 0, untagged: 0 };
    for (const n of allNotes) counts[n.difficulty ?? "untagged"] += 1;
    return counts;
  }, [allNotes]);

  const selectedNote = useMemo(
    () => allNotes.find((n) => n._id === selectedId) ?? null,
    [allNotes, selectedId],
  );
  const sheetNote = useMemo(
    () => allNotes.find((n) => n._id === actionsSheetNoteId) ?? null,
    [allNotes, actionsSheetNoteId],
  );

  const editorMode: EditorMode = editDraft
    ? "edit"
    : composing
      ? "create"
      : selectedNote
        ? "view"
        : "placeholder";

  const activeDraft: NoteDraft = editDraft
    ? { subjectId: selectedNote?.subjectId ?? "", content: editDraft.content, difficulty: editDraft.difficulty, color: editDraft.color }
    : draft;

  const changeDraft = (patch: Partial<NoteDraft>) => {
    if (editDraft) setEditDraft({ ...editDraft, ...patch });
    else setDraft((prev) => ({ ...prev, ...patch }));
  };

  const hasFilters = Boolean(searchQuery.trim() || subjectFilter || difficultyFilter);
  const resetFilters = () => {
    setSearchQuery("");
    setDifficultyFilter("");
    applySubjectFilter("");
  };

  // ── Handlers (old semantics, unchanged) ───────────────────────────────

  const startNewNote = () => {
    setEditDraft(null);
    setSelectedId(null);
    setComposing(true);
    setMobilePaneOpen(true);
  };

  const openNote = (note: NoteRow) => {
    setEditDraft(null);
    setComposing(false);
    setSelectedId(note._id);
    setMobilePaneOpen(true);
  };

  const startEdit = (note: NoteRow) => {
    setComposing(false);
    setSelectedId(note._id);
    setEditDraft({
      id: note._id,
      content: note.content,
      difficulty: note.difficulty ?? "none",
      color: noteColor(note.color),
    });
    setMobilePaneOpen(true);
  };

  const cancelDraft = () => {
    if (editDraft) {
      setEditDraft(null); // back to the read view of the same note
    } else {
      setComposing(false);
      setMobilePaneOpen(false);
    }
  };

  const backFromMobile = () => {
    if (editDraft) {
      setEditDraft(null);
      return;
    }
    if (composing) setComposing(false);
    setMobilePaneOpen(false);
  };

  const handleCreate = async () => {
    if (!draft.subjectId) {
      toast.error(t("pickSubject", { defaultValue: COPIES.pickSubject }));
      return;
    }
    if (!draft.content.trim()) {
      toast.error(t("writeSomething", { defaultValue: COPIES.writeSomething }));
      return;
    }
    setCreating(true);
    try {
      await createNote({
        subjectId: draft.subjectId as never,
        content: draft.content.trim(),
        difficulty: draft.difficulty === "none" ? undefined : draft.difficulty,
        color: draft.color,
      });
      setDraft(EMPTY_DRAFT);
      toast.success(t("noteCreated", { defaultValue: "Note pinned." }));
    } catch (error) {
      toast.error(friendlyError(error, t("createError", { defaultValue: "Could not create the note." })));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editDraft) return;
    setSavingEdit(true);
    try {
      await updateNote({
        noteId: editDraft.id as never,
        content: editDraft.content.trim(),
        difficulty: editDraft.difficulty === "none" ? undefined : editDraft.difficulty,
        color: editDraft.color,
      });
      setEditDraft(null);
      toast.success(t("noteUpdated", { defaultValue: "Note updated." }));
    } catch (error) {
      toast.error(friendlyError(error, t("updateError", { defaultValue: "Could not update the note." })));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteNote({ noteId: id as never });
      toast.success(t("noteDeleted", { defaultValue: "Note deleted." }));
      if (selectedId === id) {
        setSelectedId(null);
        setMobilePaneOpen(false);
      }
      setActionsSheetNoteId(null);
    } catch (error) {
      toast.error(friendlyError(error, t("deleteError", { defaultValue: "Could not delete the note." })));
    } finally {
      setDeletingId(null);
    }
  };

  const handleEnhance = async (note: NoteRow) => {
    setEnhancingId(note._id);
    try {
      const subjectName = subjects?.find((s) => s._id === note.subjectId)?.name;
      const result = (await enhanceNoteAction({
        content: note.content as never,
        subjectName: subjectName as never,
      })) as { enhanced: string };
      await updateNote({ noteId: note._id as never, content: result.enhanced as never });
      toast.success(t("enhanced", { defaultValue: "Note enhanced with AI!" }));
    } catch {
      toast.error(t("enhanceError", { defaultValue: "Could not enhance this note." }));
    } finally {
      setEnhancingId(null);
    }
  };

  const handleFlashcards = async (note: NoteRow) => {
    setFlashcardGenId(note._id);
    try {
      await generateFlashcards({
        contentId: note._id as never,
        subjectId: note.subjectId as never,
        pageText: note.content as never,
        pageRange: "from note" as never,
      }) as { cardCount: number };
      toast.success(t("flashcardsCreated", { defaultValue: "Flashcards created from this note!" }));
    } catch (err) {
      toast.error(
        err instanceof Error && err.message.includes("premium")
          ? t("premiumFeature", { defaultValue: "Premium feature." })
          : t("flashcardsError", { defaultValue: "Could not generate flashcards." }),
      );
    } finally {
      setFlashcardGenId(null);
    }
  };

  /** OCR "Load into note" / "Make flashcards" bridge — pre-fills the composer. */
  const handleOcrLoad = (text: string) => {
    setEditDraft(null);
    setSelectedId(null);
    setComposing(true);
    setDraft({ ...EMPTY_DRAFT, content: text });
    setMobilePaneOpen(true);
  };

  const runSheetAction = (fn: () => void) => {
    setActionsSheetNoteId(null);
    fn();
  };

  // ── Shared editor pane props (rendered in the desktop column AND the
  //    mobile slide-in — one source of truth for both). ────────────────────
  const editorPane = (
    <NoteEditorPane
      mode={editorMode}
      note={selectedNote}
      draft={activeDraft}
      subjects={subjects}
      creating={creating}
      savingEdit={savingEdit}
      enhancing={enhancingId !== null}
      generatingFlashcards={flashcardGenId !== null}
      deleting={deletingId !== null}
      onChange={changeDraft}
      onSubmitDraft={editDraft ? handleSaveEdit : handleCreate}
      onCancelDraft={cancelDraft}
      onEdit={() => selectedNote && startEdit(selectedNote)}
      onEnhance={() => selectedNote && handleEnhance(selectedNote)}
      onFlashcards={selectedNote?.subjectId ? () => handleFlashcards(selectedNote) : null}
      onDelete={() => selectedNote && handleDelete(selectedNote._id)}
      onNewNote={startNewNote}
      onOpenActionsSheet={() => selectedNote && setActionsSheetNoteId(selectedNote._id)}
    />
  );

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 sm:gap-7">
        <PageHeader
          eyebrow={t("eyebrow", { defaultValue: "study notes" })}
          eyebrowIcon={StickyNote}
          title={t("title", { defaultValue: "Notes" })}
          lede={
            <>
              {t("subtitle", {
                defaultValue: "Pin formulas, exam tricks, and your own explanations.",
              })}{" "}
              {notes !== undefined && allNotes.length > 0 ? (
                <span className="font-semibold text-foreground/75">
                  {t("ledeCount", { defaultValue: "{{count}} pinned.", count: allNotes.length })}
                </span>
              ) : null}
            </>
          }
          actions={
            <>
              <button
                type="button"
                onClick={() => setAskOpen((v) => !v)}
                aria-pressed={askOpen}
                className={cn(
                  "interactive-press inline-flex min-h-9 items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
                  askOpen
                    ? "border-violet-400/40 bg-violet-400/15 text-violet-300"
                    : "border-border bg-card text-muted-foreground hover:border-violet-400/30 hover:text-foreground",
                )}
              >
                <Brain className="size-3.5" aria-hidden />
                {t("askMyNotes", { defaultValue: "Ask My Notes" })}
              </button>
              <button
                type="button"
                onClick={() => setOcrOpen(true)}
                className="interactive-press inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-amber-400/40 hover:text-amber-300"
              >
                <Camera className="size-3.5" aria-hidden />
                {t("snapPhoto", { defaultValue: "Snap a photo" })}
              </button>
              <button
                type="button"
                onClick={startNewNote}
                className="interactive-press inline-flex min-h-9 items-center gap-2 rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-primary-foreground transition-[filter] hover:brightness-110"
              >
                <Plus className="size-3.5" aria-hidden />
                {t("newNote", { defaultValue: "New note" })}
              </button>
            </>
          }
        />

        {/* ── ASK MY NOTES PANEL ───────────────────────────────────────── */}
        <AnimatePresence initial={false}>
          {askOpen ? (
            <motion.div
              key="ask-panel"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <AskMyNotesPanel
                askAction={askMyNotesAction as unknown as (args: { question: string; subjectId?: string }) => Promise<unknown>}
                subjectId={subjectFilter}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* ── TWO-PANE WORKSPACE ───────────────────────────────────────── */}
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(320px,384px)_minmax(0,1fr)] lg:gap-5">
          {/* LIST COLUMN */}
          <div className="flex min-w-0 flex-col gap-3">
            {/* Search */}
            <div className="relative min-w-0">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("searchNotes", { defaultValue: "Search notes…" })}
                aria-label={t("searchNotes", { defaultValue: "Search notes…" })}
                className="h-11 rounded-2xl border-border bg-card pl-10 pr-10 text-sm"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label={t("clearSearch", { defaultValue: "Clear search" })}
                  className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            {/* Difficulty chips — wrap (only five), so nothing clips at the edge */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: "", label: t("filterAll", { defaultValue: "All" }), count: allNotes.length },
                  { key: "easy", label: t("easy", { defaultValue: "Easy" }), count: difficultyCounts.easy },
                  { key: "medium", label: t("medium", { defaultValue: "Medium" }), count: difficultyCounts.medium },
                  { key: "hard", label: t("hard", { defaultValue: "Hard" }), count: difficultyCounts.hard },
                  { key: "untagged", label: t("untagged", { defaultValue: "Untagged" }), count: difficultyCounts.untagged },
                ] as { key: DifficultyFilter; label: string; count: number }[]
              ).map((chip) => (
                <ChipToggle
                  key={chip.key || "all"}
                  active={difficultyFilter === chip.key}
                  count={notes === undefined ? undefined : chip.count}
                  onClick={() => setDifficultyFilter(difficultyFilter === chip.key ? "" : chip.key)}
                >
                  {chip.label}
                </ChipToggle>
              ))}
            </div>

            {/* Subject chips */}
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <ChipToggle active={subjectFilter === ""} onClick={() => applySubjectFilter("")}>
                {t("allSubjects", { defaultValue: "All subjects" })}
              </ChipToggle>
              {(subjects ?? []).map((subject) => (
                <ChipToggle
                  key={subject._id}
                  active={subjectFilter === subject._id}
                  count={notes === undefined ? undefined : (subjectCounts.get(subject._id) ?? 0)}
                  onClick={() => applySubjectFilter(subjectFilter === subject._id ? "" : subject._id)}
                >
                  {subject.name}
                </ChipToggle>
              ))}
            </div>

            {/* Count + clear */}
            <div className="flex min-h-9 items-center justify-between gap-2">
              <span className="type-caption text-muted-foreground" aria-live="polite">
                {notes === undefined
                  ? t("counting", { defaultValue: "Counting…" })
                  : `${filteredNotes.length} ${t("shown", { defaultValue: "shown" })}`}
              </span>
              <AnimatePresence>
                {hasFilters ? (
                  <motion.button
                    type="button"
                    onClick={resetFilters}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    className="interactive-press inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-400/10 px-3.5 py-1.5 text-xs font-semibold text-rose-300"
                  >
                    <XCircle className="size-3.5" aria-hidden />
                    {t("clearFilters", { defaultValue: "Clear filters" })}
                  </motion.button>
                ) : null}
              </AnimatePresence>
            </div>

            {/* Cards / states */}
            {notes === undefined ? (
              <div className="flex flex-col gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <NoteSkeleton key={i} />
                ))}
              </div>
            ) : allNotes.length === 0 ? (
              <div className="glass-panel rounded-2xl">
                <EmptyState
                  icon={StickyNote}
                  title={t("emptyTitle", { defaultValue: "No notes yet" })}
                  body={
                    <>
                      {t("emptyBody", {
                        defaultValue:
                          "Pin formulas, exam tricks or reminders. Notes marked hard make the tutor slow down on that subject.",
                      })}
                    </>
                  }
                  action={
                    <Button className="rounded-xl interactive-press" onClick={startNewNote}>
                      <Plus className="size-4" aria-hidden />
                      {t("emptyCta", { defaultValue: "Pin your first note" })}
                    </Button>
                  }
                />
              </div>
            ) : filteredNotes.length === 0 ? (
              <div className="glass-panel rounded-2xl">
                <EmptyState
                  icon={Search}
                  title={t("noMatchTitle", { defaultValue: "No notes match" })}
                  body={t("noMatchBody", {
                    defaultValue: "Try a different search word or clear the filters.",
                  })}
                  action={
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="interactive-press inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold hover:border-amber-400/40"
                    >
                      <XCircle className="size-4" aria-hidden />
                      {t("clearFilters", { defaultValue: "Clear filters" })}
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <AnimatePresence initial={false}>
                  {filteredNotes.map((note) => (
                    <NoteCard
                      key={note._id}
                      note={note}
                      preview={truncatePreview(plainByNote.get(note._id) ?? "")}
                      active={selectedId === note._id}
                      enhancing={enhancingId === note._id}
                      generatingFlashcards={flashcardGenId === note._id}
                      deleting={deletingId === note._id}
                      onOpen={() => openNote(note)}
                      onEdit={() => startEdit(note)}
                      onEnhance={() => handleEnhance(note)}
                      onFlashcards={note.subjectId ? () => handleFlashcards(note) : null}
                      onDelete={() => handleDelete(note._id)}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}

            {/* Honest footer tip (same advice the old empty state gave). */}
            {notes !== undefined && allNotes.length > 0 ? (
              <div className="glass-soft hidden items-center gap-2 rounded-xl px-4 py-2.5 lg:flex">
                <Pencil className="size-3.5 text-muted-foreground/50" aria-hidden />
                <span className="type-mono text-[11px] text-muted-foreground/60">
                  {t("emptyTip", { defaultValue: "tip: use difficulty tags to help the tutor adapt" })}
                </span>
              </div>
            ) : null}
          </div>

          {/* EDITOR COLUMN (desktop) */}
          <div className="hidden lg:sticky lg:top-6 lg:block">{editorPane}</div>
        </div>
      </div>

      {/* ── MOBILE EDITOR — full-screen slide-in ────────────────────────── */}
      <AnimatePresence>
        {mobilePaneOpen ? (
          <motion.div
            key="notes-editor-mobile"
            role="dialog"
            aria-modal="true"
            aria-label={t("title", { defaultValue: "Notes" })}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[9990] flex flex-col bg-background lg:hidden"
          >
            <div className="flex min-h-11 items-center gap-1.5 border-b border-border px-2 py-1">
              <button
                type="button"
                onClick={backFromMobile}
                aria-label={t("back", { defaultValue: "Back to notes" })}
                className="interactive-press flex size-11 cursor-pointer items-center justify-center rounded-xl text-foreground"
              >
                <ArrowLeft className="size-5" aria-hidden />
              </button>
              <p className="type-caption min-w-0 truncate font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {editorMode === "edit"
                  ? t("editingTitle", { defaultValue: "Editing note" })
                  : editorMode === "create"
                    ? t("newNote", { defaultValue: "New note" })
                    : (selectedNote?.subjectName ?? t("title", { defaultValue: "Notes" }))}
              </p>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              {editorPane}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* ── MOBILE ACTION SHEET ─────────────────────────────────────────── */}
      <AnimatePresence>
        {sheetNote ? (
          <>
            <motion.div
              key="sheet-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActionsSheetNoteId(null)}
              className="fixed inset-0 z-[9991] bg-black/60 lg:hidden"
              aria-hidden
            />
            <motion.div
              key="sheet"
              role="dialog"
              aria-modal="true"
              aria-label={t("actions", { defaultValue: "Actions" })}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-x-0 bottom-0 z-[9992] rounded-t-3xl border-t border-border bg-background pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl lg:hidden"
            >
              <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-muted" aria-hidden />
              <p className="type-caption truncate px-5 pt-3 font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {sheetNote.subjectName || t("unknownSubject", { defaultValue: "Unknown" })}
              </p>
              <div className="flex flex-col p-2">
                <SheetRow
                  icon={Pencil}
                  label={t("editAria", { defaultValue: "Edit note" })}
                  onClick={() => runSheetAction(() => startEdit(sheetNote))}
                />
                <SheetRow
                  icon={Sparkles}
                  label={
                    enhancingId === sheetNote._id
                      ? t("enhancing", { defaultValue: "Enhancing…" })
                      : t("enhanceRow", { defaultValue: "Enhance with AI" })
                  }
                  onClick={() => runSheetAction(() => handleEnhance(sheetNote))}
                  disabled={enhancingId === sheetNote._id}
                  tone="plum"
                />
                {sheetNote.subjectId ? (
                  <SheetRow
                    icon={Brain}
                    label={t("flashcardsRow", { defaultValue: "Make flashcards" })}
                    onClick={() => runSheetAction(() => handleFlashcards(sheetNote))}
                    disabled={flashcardGenId === sheetNote._id}
                    tone="gold"
                  />
                ) : null}
                <SheetRow
                  icon={Trash2}
                  label={t("deleteRow", { defaultValue: "Delete note" })}
                  onClick={() => handleDelete(sheetNote._id)}
                  disabled={deletingId === sheetNote._id}
                  tone="destructive"
                />
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>

      {/* ── OCR — snap handwritten notes (same flow as the old page) ────── */}
      <OcrDialog open={ocrOpen} onOpenChange={setOcrOpen} onLoadIntoNote={handleOcrLoad} />
    </DashboardShell>
  );
}

/* ── helpers ─────────────────────────────────────────────────────────── */

function truncatePreview(text: string, max = 220): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

function SheetRow({
  icon: Icon,
  label,
  onClick,
  disabled,
  tone = "default",
}: {
  icon: typeof Pencil;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "plum" | "gold" | "destructive";
}) {
  const tones = {
    default: "text-foreground",
    plum: "text-violet-300",
    gold: "text-amber-300",
    destructive: "text-rose-300",
  } as const;
  const iconTones = {
    default: "text-muted-foreground",
    plum: "text-violet-400",
    gold: "text-amber-400",
    destructive: "text-rose-400",
  } as const;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "interactive-press flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-muted disabled:opacity-50",
        tones[tone],
      )}
    >
      <Icon className={cn("size-4", iconTones[tone])} aria-hidden />
      {label}
    </button>
  );
}
