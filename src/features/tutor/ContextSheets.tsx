// ═══════════════════════════════════════════════════════════════════════
// TutorRoom — overlays: academic context sheet + session-complete modal
//
// MOBILE 3.0 — the compact header chip opens the academic-context bottom
// sheet (grade · stream · subject · concise preference · textbook
// grounding) in one thumb-friendly, safe-area-aware place. The
// authoritative profile behavior is untouched — stream changes still
// persist through the same profile.updateProfile call (with an honest
// hint), grade changes write the same localStorage key + updateProfile.
// ═══════════════════════════════════════════════════════════════════════

import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Bot,
  Check,
  Globe,
  Rocket,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { TutorMark, getSubjectIcon, type SubjectRow } from "./tutorCore";

export function AcademicContextSheet({
  open,
  onOpenChange,
  grade,
  onGradeChange,
  stream,
  onStreamChange,
  subjects,
  scopeSubjectId,
  onSubjectPick,
  concise,
  onConciseChange,
  textbooks,
  activeTextbookId,
  onGroundTextbook,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  grade: number | null;
  onGradeChange: (grade: number | null) => void;
  stream: "natural" | "social";
  onStreamChange: (stream: "natural" | "social") => void;
  subjects: SubjectRow[];
  scopeSubjectId: string;
  onSubjectPick: (subjectId: string | null) => void;
  concise: boolean;
  onConciseChange: (concise: boolean) => void;
  textbooks: { _id: string; title: string; contentType: string; grade: number }[];
  activeTextbookId: string | null;
  onGroundTextbook: (book: { _id: string; title: string }) => void;
}) {
  const { t } = useTranslation("tutor");
  const labelCls =
    "px-0.5 pb-1.5 type-mono text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground/70";
  const chipCls = (active: boolean) =>
    cn(
      "flex min-h-9 cursor-pointer items-center justify-center rounded-xl border text-xs font-semibold transition-colors interactive-press",
      active
        ? "border-primary/50 bg-primary/15 text-primary"
        : "border-border/70 bg-foreground/[0.04] text-muted-foreground hover:text-foreground",
    );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[85dvh] rounded-t-3xl border-border/60 p-0 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))]"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Academic context</SheetTitle>
        </SheetHeader>

        {/* Grabber */}
        <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-foreground/15" aria-hidden="true" />

        <div
          className="flex max-h-[calc(85dvh-2.5rem)] flex-col gap-4 overflow-y-auto px-4 pb-1 pt-3"
          data-scroll-contain
        >
          {/* Identity */}
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary shadow-[0_0_24px_-10px_rgb(230_167_46/0.7)]">
              <Bot className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-bold tracking-tight">
                <TutorMark className="text-xs" />
                {t("tutor:title", { defaultValue: "LEARNYX TUTOR" })}
              </p>
              <p className="type-mono text-[10px] text-muted-foreground">
                {t("tutor:ctxSheetSub", {
                  defaultValue: "Your academic context — answers adapt to it",
                })}
              </p>
            </div>
          </div>

          {/* Grade */}
          <div>
            <p className={labelCls}>
              {t("tutor:ctxGradeLabel", { defaultValue: "Grade" })}
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                className={chipCls(grade === null)}
                onClick={() => onGradeChange(null)}
              >
                {t("tutor:ctxAll", { defaultValue: "All" })}
              </button>
              {[9, 10, 11, 12].map((g) => (
                <button
                  key={g}
                  type="button"
                  className={chipCls(grade === g)}
                  onClick={() => onGradeChange(g)}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Stream — honest note: this is the saved profile stream */}
          <div>
            <p className={labelCls}>
              {t("tutor:ctxStreamLabel", { defaultValue: "Stream" })}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                className={chipCls(stream === "natural")}
                onClick={() => onStreamChange("natural")}
              >
                {t("tutor:ctxNatural", { defaultValue: "Natural Science" })}
              </button>
              <button
                type="button"
                className={chipCls(stream === "social")}
                onClick={() => onStreamChange("social")}
              >
                {t("tutor:ctxSocial", { defaultValue: "Social Science" })}
              </button>
            </div>
            <p className="mt-1.5 px-0.5 type-mono text-[9px] leading-4 text-muted-foreground/60">
              {t("tutor:ctxStreamHint", {
                defaultValue:
                  "Switching updates your saved profile stream and refilters subjects.",
              })}
            </p>
          </div>

          {/* Subject */}
          <div>
            <p className={labelCls}>
              {t("tutor:ctxSubjectLabel", { defaultValue: "Subject" })}
            </p>
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => onSubjectPick(null)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors interactive-press",
                  !scopeSubjectId
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-foreground/[0.045] hover:text-foreground",
                )}
              >
                <Globe className="size-3.5 shrink-0 opacity-70" />
                <span className="flex-1">
                  {t("tutor:ctxAllSubjects", { defaultValue: "All subjects" })}
                </span>
                {!scopeSubjectId && <Check className="size-3.5 shrink-0 text-primary" />}
              </button>
              {subjects.map((subject) => {
                const Icon = getSubjectIcon(subject.name);
                const isActive = subject._id === scopeSubjectId;
                return (
                  <button
                    key={subject._id}
                    type="button"
                    onClick={() => onSubjectPick(subject._id)}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors interactive-press",
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-foreground/[0.045] hover:text-foreground",
                    )}
                  >
                    <Icon className="size-3.5 shrink-0 opacity-70" />
                    <span className="flex-1 truncate">{subject.name}</span>
                    {isActive && <Check className="size-3.5 shrink-0 text-primary" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Concise preference */}
          <button
            type="button"
            onClick={() => onConciseChange(!concise)}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors interactive-press",
              concise
                ? "bg-primary/15 text-primary"
                : "bg-foreground/[0.05] text-muted-foreground hover:text-foreground",
            )}
          >
            {t("tutor:memoryConcise", { defaultValue: "Prefers concise" })}
            <span
              className={cn(
                "flex h-4 w-7 items-center rounded-full p-0.5 transition-colors",
                concise ? "bg-primary/70" : "bg-foreground/15",
              )}
            >
              <span
                className={cn(
                  "size-3 rounded-full bg-background transition-transform",
                  concise && "translate-x-3",
                )}
              />
            </span>
          </button>

          {/* Textbook grounding */}
          {textbooks.length > 0 && (
            <div>
              <p className={labelCls}>
                📖 {t("tutor:ctxTextbookLabel", { defaultValue: "Textbook context" })}
              </p>
              <div className="flex flex-col gap-1">
                {textbooks.map((book) => (
                  <button
                    key={book._id}
                    type="button"
                    onClick={() => {
                      onGroundTextbook(book);
                      onOpenChange(false);
                    }}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition-colors interactive-press",
                      activeTextbookId === book._id
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-foreground/[0.045] hover:text-foreground",
                    )}
                  >
                    <BookOpen className="size-3.5 shrink-0 opacity-70" />
                    <span className="min-w-0 flex-1 truncate font-medium">{book.title}</span>
                    <span className="shrink-0 type-mono text-[9px] opacity-60">G{book.grade}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ── Session-complete modal — focus XP, turns coached, level-up badge ────

export function SessionCompleteModal({
  complete,
  onClose,
}: {
  complete: {
    xpAwarded: number;
    levelUp: boolean;
    userMessages: number;
    subjectName: string;
  } | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("tutor");
  return (
    <AnimatePresence>
      {complete && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="glass-panel w-full max-w-sm rounded-3xl p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-primary shadow-[0_0_40px_-12px_rgb(230_167_46/0.8)]">
              <Trophy className="size-6" />
            </div>
            <p className="type-h2 mt-4">
              {t("tutor:sessionCompleteTitle", { defaultValue: "Session Complete 🎉" })}
            </p>
            <p className="type-mono mt-1 text-[11px] text-muted-foreground">
              {complete.subjectName} · 30 min
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <div className="glass-soft rounded-xl p-3">
                <p className="type-h2 text-primary">+{complete.xpAwarded}</p>
                <p className="type-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
                  {t("tutor:sessionXp", { defaultValue: "focus XP" })}
                </p>
              </div>
              <div className="glass-soft rounded-xl p-3">
                <p className="type-h2 text-emerald-300">{complete.userMessages}</p>
                <p className="type-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
                  {t("tutor:sessionMsgs", { defaultValue: "turns coached" })}
                </p>
              </div>
            </div>
            {complete.levelUp && (
              <Badge className="mt-3 gap-1 border-violet-400/25 bg-violet-400/10 text-violet-300">
                <Rocket className="size-3" /> {t("tutor:sessionLevelUp", { defaultValue: "Level up!" })}
              </Badge>
            )}
            <p className="mt-4 type-body text-xs text-muted-foreground">
              {t("tutor:sessionNext", {
                defaultValue:
                  "Nice work. Come back tomorrow — spaced repetition beats cramming.",
              })}
            </p>
            <Button
              className="mt-4 w-full rounded-xl interactive-press"
              onClick={onClose}
            >
              {t("tutor:sessionClose", { defaultValue: "Done" })}
            </Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
