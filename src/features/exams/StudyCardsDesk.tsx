// ═══════════════════════════════════════════════════════════════════════
// StudyCardsDesk — /study-cards (Wave 3-b rebuild)
//
// Bite-sized quick-reference cards per topic, rebuilt as a two-pane DESK:
// a sticky filter rail (grade + subject + browse mode + AI generate) and a
// focused card stage with prev/next + progress dots.
//
// Backend contract — IDENTICAL to the old page:
//   queries   subjects.getAll · studyCards.list({subjectId?, gradeLevel?})
//             subscriptions.getEntitlements · profile via AppBootstrap
//   mutations studyCards.toggleBookmark({studyCardId})
//   actions   studyCards.generateAI({subjectId, gradeLevel, topicName?})
// Semantics preserved:
//   • Browsing is FREE for everyone; AI GENERATION is premium-gated.
//   • Smart default grade: grade 12 sees the full 9–12 archive, other
//     grades default to their own grade (one-shot, on profile load).
//   • Sequential vs shuffled browse (Fisher–Yates, memo-stable).
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAppBootstrap } from "@/components/AppBootstrap";
import type { Id } from "@/convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import { useAction, useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  FileText,
  GraduationCap,
  Lightbulb,
  Loader2,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AiText } from "@/components/math";
import { EmptyState } from "@/components/ds/app";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";

type StudyCardRow = FunctionReturnType<typeof api.studyCards.list>[number];
type SubjectRow = FunctionReturnType<typeof api.subjects.getAll>[number];

export default function StudyCardsDesk() {
  const { t } = useTranslation("dashboard");
  const friendlyError = useFriendlyError();
  const subjects = useQuery(api.subjects.getAll);
  const { profile } = useAppBootstrap(); // shared single subscription
  const entitlements = useQuery(api.subscriptions.getEntitlements);
  const generateAI = useAction(api.studyCards.generateAI);
  const toggleBookmark = useMutation(api.studyCards.toggleBookmark);

  // Filters — grade smart default on profile load (one-shot).
  const [gradeFilter, setGradeFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [browseMode, setBrowseMode] = useState<"sequential" | "shuffled">("sequential");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [generateOpen, setGenerateOpen] = useState(false);

  const appliedDefaultRef = useRef(false);
  useEffect(() => {
    if (appliedDefaultRef.current) return;
    if (profile === undefined) return;
    appliedDefaultRef.current = true;
    if (!profile || profile.gradeLevel === null || profile.gradeLevel === undefined) return;
    // Grade 12 → leave "all" (shows 9–12 combined); other grades → filter.
    if (profile.gradeLevel !== 12) {
      setGradeFilter(String(profile.gradeLevel));
    }
  }, [profile]);

  const cards = useQuery(api.studyCards.list, {
    subjectId: subjectFilter !== "all" ? (subjectFilter as Id<"subjects">) : undefined,
    gradeLevel: gradeFilter !== "all" ? (Number(gradeFilter) as 9 | 10 | 11 | 12) : undefined,
  });

  // Fisher–Yates shuffle, stable per render via memo.
  const orderedCards = useMemo<StudyCardRow[]>(() => {
    if (!cards) return [];
    if (browseMode === "sequential") return cards;
    const shuffled = [...cards];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = shuffled[i]!;
      shuffled[i] = shuffled[j]!;
      shuffled[j] = a;
    }
    return shuffled;
  }, [cards, browseMode]);

  useEffect(() => {
    setCurrentIdx(0);
  }, [gradeFilter, subjectFilter, browseMode]);

  const currentCard = orderedCards[currentIdx] ?? null;
  const isPremium = entitlements?.premiumAccess ?? false;

  const goPrev = () => setCurrentIdx((i) => Math.max(0, i - 1));
  const goNext = () => setCurrentIdx((i) => Math.min(orderedCards.length - 1, i + 1));

  const handleBookmark = async (cardId: Id<"studyCards">) => {
    try {
      await toggleBookmark({ studyCardId: cardId });
    } catch (error) {
      toast.error(friendlyError(error, t("studyCards.toastBookmarkError", { defaultValue: "Could not save the card." })));
    }
  };

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
        {/* ── Editorial header ───────────────────────────────────────── */}
        <div>
          <p className="type-mono text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
            {"// "}
            {t("studyCards.eyebrow", { defaultValue: "quick reference" })}
          </p>
          <h1 className="hero-display mt-2 text-3xl sm:text-4xl">
            {t("studyCards.title", { defaultValue: "Study Cards" })}
          </h1>
          <p className="type-body mt-2 max-w-2xl text-muted-foreground">
            {t("studyCards.lede", {
              defaultValue:
                "Bite-sized reference cards for quick concept lookup — like a well-organized cheat sheet per topic. Browse any subject, save cards you want to revisit, and switch to shuffle mode for review sessions.",
            })}
          </p>
        </div>

        {/* ── Desk: filter rail + card stage ─────────────────────────── */}
        <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Filter rail */}
          <aside
            className="glass-panel flex flex-col gap-4 rounded-2xl p-4 lg:sticky lg:top-6 lg:self-start"
            aria-label={t("studyCards.filtersLabel", { defaultValue: "Filters" })}
          >
            <div className="flex flex-col gap-1.5">
              <span className="type-caption font-semibold text-muted-foreground">
                {t("studyCards.grade", { defaultValue: "Grade" })}
              </span>
              <Select value={gradeFilter} onValueChange={setGradeFilter}>
                <SelectTrigger className="h-9 rounded-xl bg-card" aria-label={t("studyCards.grade", { defaultValue: "Grade" })}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("studyCards.gradeAll", { defaultValue: "All grades" })}</SelectItem>
                  {[9, 10, 11, 12].map((g) => (
                    <SelectItem key={g} value={String(g)}>
                      {t("studyCards.gradeN", { defaultValue: "Grade {{g}}", g })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="type-caption font-semibold text-muted-foreground">
                {t("studyCards.subject", { defaultValue: "Subject" })}
              </span>
              <Select value={subjectFilter} onValueChange={setSubjectFilter}>
                <SelectTrigger className="h-9 rounded-xl bg-card" aria-label={t("studyCards.subject", { defaultValue: "Subject" })}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("studyCards.subjectAll", { defaultValue: "All subjects" })}</SelectItem>
                  {subjects?.map((s) => (
                    <SelectItem key={s._id} value={s._id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="type-caption font-semibold text-muted-foreground">
                {t("studyCards.browseMode", { defaultValue: "Browse mode" })}
              </span>
              <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
                <button
                  type="button"
                  onClick={() => setBrowseMode("sequential")}
                  className={cn(
                    "interactive-press flex-1 cursor-pointer rounded-lg px-2 py-1.5 type-caption font-bold uppercase tracking-wider transition-colors",
                    browseMode === "sequential" ? "bg-amber-400/15 text-amber-300" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t("studyCards.sequential", { defaultValue: "Sequential" })}
                </button>
                <button
                  type="button"
                  onClick={() => setBrowseMode("shuffled")}
                  className={cn(
                    "interactive-press flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 py-1.5 type-caption font-bold uppercase tracking-wider transition-colors",
                    browseMode === "shuffled" ? "bg-amber-400/15 text-amber-300" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Shuffle className="size-3" aria-hidden /> {t("studyCards.shuffle", { defaultValue: "Shuffle" })}
                </button>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="interactive-press cursor-pointer rounded-xl bg-card"
              onClick={() => setGenerateOpen(true)}
              disabled={!isPremium}
              title={
                isPremium
                  ? t("studyCards.generateTitlePremium", { defaultValue: "Generate a new study card with AI" })
                  : t("studyCards.generateTitleFree", { defaultValue: "Premium — upgrade to generate study cards with AI" })
              }
            >
              <Sparkles className="size-3.5" aria-hidden /> {t("studyCards.generate", { defaultValue: "Generate" })}
            </Button>
            {!isPremium ? (
              <p className="type-caption text-muted-foreground/70">
                <Sparkles className="mr-1 inline size-3 text-amber-300" aria-hidden />
                {t("studyCards.premiumNote", { defaultValue: "AI generation is a premium feature — browsing is free." })}
              </p>
            ) : null}
          </aside>

          {/* Card stage */}
          <main className="flex min-w-0 flex-col gap-4">
            {!cards ? (
              <div className="glass-panel flex h-64 items-center justify-center rounded-2xl">
                <Loader2 className="size-6 animate-spin text-amber-300/60" aria-hidden />
              </div>
            ) : orderedCards.length === 0 ? (
              <div className="glass-panel rounded-2xl">
                <EmptyState
                  icon={FileText}
                  title={t("studyCards.emptyTitle", { defaultValue: "No study cards yet" })}
                  body={
                    isPremium
                      ? t("studyCards.emptyBodyPremium", {
                          defaultValue:
                            "Be the first to generate a study card on this topic — your AI tutor will write a quick-reference card you can save and revisit anytime.",
                        })
                      : t("studyCards.emptyBodyFree", {
                          defaultValue:
                            "When admins or premium students generate study cards, they'll show up here. Browsing is free for everyone.",
                        })
                  }
                  action={
                    isPremium ? (
                      <Button className="interactive-press cursor-pointer rounded-xl" onClick={() => setGenerateOpen(true)}>
                        <Sparkles className="size-4" aria-hidden />{" "}
                        {t("studyCards.generateFirst", { defaultValue: "Generate the first card" })}
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <>
                {/* Counter + nav */}
                <div className="flex items-center justify-between">
                  <p className="type-caption text-muted-foreground">
                    {currentIdx + 1} {t("studyCards.ofCards", { defaultValue: "of {{count}} cards", count: orderedCards.length })}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="interactive-press cursor-pointer rounded-lg"
                      onClick={goPrev}
                      disabled={currentIdx === 0}
                    >
                      <ChevronLeft className="size-4" aria-hidden /> {t("studyCards.prev", { defaultValue: "Prev" })}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="interactive-press cursor-pointer rounded-lg"
                      onClick={goNext}
                      disabled={currentIdx === orderedCards.length - 1}
                    >
                      {t("studyCards.next", { defaultValue: "Next" })} <ChevronRight className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>

                {/* The card */}
                <AnimatePresence mode="wait">
                  {currentCard ? (
                    <motion.article
                      key={currentCard._id}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -14 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="glass-panel relative overflow-hidden rounded-3xl p-5 sm:p-7"
                    >
                      <div className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-amber-400/10 blur-[60px]" aria-hidden />
                      <div className="relative">
                        {/* Header — subject + grade + bookmark */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge className="border-amber-400/30 bg-amber-400/10 text-amber-300">
                              {currentCard.subjectName}
                            </Badge>
                            <Badge className="border-border bg-card text-muted-foreground">
                              <GraduationCap className="size-2.5" aria-hidden />{" "}
                              {t("studyCards.gradeN", { defaultValue: "Grade {{g}}", g: currentCard.gradeLevel })}
                            </Badge>
                            {currentCard.createdVia === "ai" ? (
                              <Badge className="border-violet-400/30 bg-violet-400/10 text-violet-300">
                                <Sparkles className="size-2.5" aria-hidden /> {t("studyCards.aiBadge", { defaultValue: "AI-generated" })}
                              </Badge>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleBookmark(currentCard._id)}
                            className={cn(
                              "interactive-press flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors",
                              currentCard.isBookmarked
                                ? "border-amber-400/30 bg-amber-400/15 text-amber-300"
                                : "border-border bg-card text-muted-foreground hover:text-foreground",
                            )}
                            title={
                              currentCard.isBookmarked
                                ? t("studyCards.saved", { defaultValue: "Saved" })
                                : t("studyCards.save", { defaultValue: "Save this card" })
                            }
                            aria-label={
                              currentCard.isBookmarked
                                ? t("studyCards.saved", { defaultValue: "Saved" })
                                : t("studyCards.save", { defaultValue: "Save this card" })
                            }
                          >
                            {currentCard.isBookmarked ? (
                              <BookmarkCheck className="size-4" aria-hidden />
                            ) : (
                              <Bookmark className="size-4" aria-hidden />
                            )}
                          </button>
                        </div>

                        {/* Title */}
                        <h2 className="hero-display mt-4 text-2xl sm:text-[1.75rem]">{currentCard.title}</h2>

                        {/* When to use it */}
                        <div className="mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.04] p-4">
                          <p className="type-mono flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            <Lightbulb className="size-3.5" aria-hidden />{" "}
                            {t("studyCards.whenToUse", { defaultValue: "When to use it" })}
                          </p>
                          <AiText text={currentCard.whenToUseIt} className="type-body mt-1.5 text-foreground/90" />
                        </div>

                        {/* Watch for — common mistake */}
                        <div className="mt-3 rounded-2xl border border-rose-400/20 bg-rose-400/[0.04] p-4">
                          <p className="type-mono flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-300">
                            <AlertTriangle className="size-3.5" aria-hidden />{" "}
                            {t("studyCards.watchFor", { defaultValue: "Watch for" })}
                          </p>
                          <AiText text={currentCard.commonMistake} className="type-body mt-1.5 text-foreground/90" />
                        </div>

                        {/* Reference body — paragraph breaks preserved */}
                        <div className="mt-5">
                          <p className="type-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
                            {t("studyCards.reference", { defaultValue: "Reference" })}
                          </p>
                          <div className="mt-2 flex flex-col gap-3">
                            {currentCard.bodyContent
                              .split(/\n\n+/)
                              .filter((p) => p.trim().length > 0)
                              .map((para, i) => (
                                <AiText key={i} text={para} className="type-body-lg text-foreground/90" />
                              ))}
                          </div>
                        </div>
                      </div>
                    </motion.article>
                  ) : null}
                </AnimatePresence>

                {/* Progress dots */}
                {orderedCards.length > 1 ? (
                  <div className="flex flex-wrap items-center justify-center gap-1">
                    {orderedCards.slice(0, 12).map((c, i) => (
                      <button
                        key={c._id}
                        type="button"
                        onClick={() => setCurrentIdx(i)}
                        className={cn(
                          "h-1.5 cursor-pointer rounded-full transition-all",
                          i === currentIdx ? "w-6 bg-amber-400" : "w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/60",
                        )}
                        aria-label={t("studyCards.goToCard", { defaultValue: "Go to card {{n}}", n: i + 1 })}
                      />
                    ))}
                    {orderedCards.length > 12 ? (
                      <span className="type-caption ml-1 text-muted-foreground/60">+{orderedCards.length - 12}</span>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </main>
        </div>
      </div>

      {/* ── AI GENERATE DIALOG (premium-gated) ───────────────────────── */}
      <GenerateDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        subjects={subjects ?? []}
        onSubmit={async (subjectId, gradeLevel, topicName) => {
          try {
            const result = await generateAI({ subjectId, gradeLevel, topicName });
            void result;
            toast.success(t("studyCards.toastGenerated", { defaultValue: "Study card generated! 🎉" }));
            setGenerateOpen(false);
          } catch (error) {
            toast.error(friendlyError(error, t("studyCards.toastGenerateError", { defaultValue: "Could not generate the card." })));
          }
        }}
        labels={{
          title: t("studyCards.genTitle", { defaultValue: "Generate a study card" }),
          description: t("studyCards.genDescription", {
            defaultValue:
              "The AI writes a quick-reference card grounded in the real Ethiopian curriculum for your chosen subject and grade. Original wording — never copied from any reference material.",
          }),
          subject: t("studyCards.subject", { defaultValue: "Subject" }),
          subjectPlaceholder: t("studyCards.genSubjectPlaceholder", { defaultValue: "Pick a subject" }),
          grade: t("studyCards.grade", { defaultValue: "Grade" }),
          gradePlaceholder: t("studyCards.genGradePlaceholder", { defaultValue: "Pick a grade" }),
          topic: t("studyCards.genTopic", { defaultValue: "Topic (optional — leave empty for a general card)" }),
          topicPlaceholder: t("studyCards.genTopicPlaceholder", {
            defaultValue: "e.g. Photosynthesis, Integration by substitution",
          }),
          cancel: t("studyCards.cancel", { defaultValue: "Cancel" }),
          submit: t("studyCards.genSubmit", { defaultValue: "Generate card" }),
          submitting: t("studyCards.genSubmitting", { defaultValue: "Generating…" }),
          pickError: t("studyCards.genPickError", { defaultValue: "Pick a subject and grade." }),
          gradeN: (g: number) => t("studyCards.gradeN", { defaultValue: "Grade {{g}}", g }),
        }}
      />
    </DashboardShell>
  );
}

// ── AI GENERATE DIALOG ──────────────────────────────────────────────────

function GenerateDialog({
  open,
  onOpenChange,
  subjects,
  onSubmit,
  labels,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  subjects: SubjectRow[];
  onSubmit: (subjectId: Id<"subjects">, gradeLevel: 9 | 10 | 11 | 12, topicName?: string) => Promise<void>;
  labels: {
    title: string;
    description: string;
    subject: string;
    subjectPlaceholder: string;
    grade: string;
    gradePlaceholder: string;
    topic: string;
    topicPlaceholder: string;
    cancel: string;
    submit: string;
    submitting: string;
    pickError: string;
    gradeN: (g: number) => string;
  };
}) {
  const [subjectId, setSubjectId] = useState<string>("");
  const [gradeLevel, setGradeLevel] = useState<string>("");
  const [topicName, setTopicName] = useState("");
  const [generating, setGenerating] = useState(false);

  const handleGenerate = async () => {
    if (!subjectId || !gradeLevel) {
      toast.error(labels.pickError);
      return;
    }
    setGenerating(true);
    try {
      await onSubmit(
        subjectId as Id<"subjects">,
        Number(gradeLevel) as 9 | 10 | 11 | 12,
        topicName.trim() || undefined,
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-amber-300" aria-hidden /> {labels.title}
          </DialogTitle>
          <DialogDescription>{labels.description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="type-caption font-semibold text-muted-foreground">{labels.subject}</span>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger className="h-10 rounded-xl bg-card">
                <SelectValue placeholder={labels.subjectPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((s) => (
                  <SelectItem key={s._id} value={s._id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="type-caption font-semibold text-muted-foreground">{labels.grade}</span>
            <Select value={gradeLevel} onValueChange={setGradeLevel}>
              <SelectTrigger className="h-10 rounded-xl bg-card">
                <SelectValue placeholder={labels.gradePlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {[9, 10, 11, 12].map((g) => (
                  <SelectItem key={g} value={String(g)}>
                    {labels.gradeN(g)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="type-caption font-semibold text-muted-foreground">{labels.topic}</span>
            <input
              type="text"
              value={topicName}
              onChange={(e) => setTopicName(e.target.value)}
              placeholder={labels.topicPlaceholder}
              className="h-10 w-full rounded-xl border border-border bg-card px-3 text-sm outline-none transition-colors focus:border-amber-400/40"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer rounded-xl bg-card" onClick={() => onOpenChange(false)}>
            {labels.cancel}
          </Button>
          <Button className="cursor-pointer rounded-xl" onClick={() => void handleGenerate()} disabled={generating}>
            {generating ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden /> {labels.submitting}
              </>
            ) : (
              <>
                <Sparkles className="size-4" aria-hidden /> {labels.submit}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
