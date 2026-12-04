// ═══════════════════════════════════════════════════════════════════════
// FlashcardsLab — /flashcards (Wave 3-b rebuild)
//
// The old 1599-line page, rebuilt on the MERIDIAN design system with a NEW
// structure: a sticky mode rail (Decks / Study / Memory Lab / Weakness
// Hunter / Exam Attack / Daily Mission / Cram / Quality / Achievements /
// Battles) beside a single stage, an honest memory-stat strip, and one
// shared transform-only flip card (reduced-motion safe).
//
// Backend contract — IDENTICAL to the old page (engines are backend):
//   queries   flashcards.getMyDecks · flashcards.getMemoryStats
//             flashcards.getWeaknessReport · flashcards.getDeckCards({deckId})
//             subjects.getAll
//   mutations flashcards.submitCardReview({cardId, result})
//   actions   flashcards.generateDeck({subjectId})            (AI #1)
//             flashcards.explainCard({cardId, mode})           (AI #2)
//             flashcards.learnFromMistake({cardId, studentAnswer?}) (AI #3)
//             flashcards.evaluateSpokenAnswer({cardId, transcript}) (AI #4)
//             flashcards.checkDeckQuality({deckId})            (AI #5)
//   Deck generation passes {subjectId} exactly like the old page (the
//   difficulty picker is UI-only there — flagged in the rebuild report).
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useAction, useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Layers,
  Mic,
  Plus,
  RotateCcw,
  Send,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Type as TypeIcon,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AiText } from "@/components/math";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { FlipCard, MiniStat, SessionComplete, Spinner, usePrefersReducedMotion } from "./cards-shared";

type DeckRow = FunctionReturnType<typeof api.flashcards.getMyDecks>[number];
type CardRow = FunctionReturnType<typeof api.flashcards.getDeckCards>[number];
type WeaknessRow = FunctionReturnType<typeof api.flashcards.getWeaknessReport>[number];
type SubjectRow = FunctionReturnType<typeof api.subjects.getAll>[number];

// ── Difficulty levels (values unchanged — schema union) ────────────────

const DIFFICULTIES = [
  { value: "basic", label: "Basic", emoji: "🟢", chip: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
  { value: "exam_level", label: "Exam Level", emoji: "🟡", chip: "border-amber-400/30 bg-amber-400/10 text-amber-300" },
  { value: "hard", label: "Hard", emoji: "🔴", chip: "border-rose-400/30 bg-rose-400/10 text-rose-300" },
  { value: "eheee_focus", label: "EHEEE Focus", emoji: "🧠", chip: "border-violet-400/30 bg-violet-400/10 text-violet-300" },
] as const;

// ── Memory stats normalizer ─────────────────────────────────────────────
// The backend returns { totalCards, studied, mastered, learning, weak,
// retention, accuracy, consistency, dueCards } (0–100 percentages). The
// harness fixture (dashboard.ts — shared, not redefinable here) carries an
// older shape; the fallbacks below only fill THAT shape — the real
// backend fields always win.
type MemoryStats = {
  totalCards: number;
  studied: number;
  mastered: number;
  learning: number;
  weak: number;
  retention: number;
  accuracy: number;
  consistency: number;
  dueCards: number;
};

function normalizeMemoryStats(raw: unknown): MemoryStats | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, fallback = 0): number =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  const retentionRate = typeof r.retentionRate === "number" ? r.retentionRate : null;
  const retention = num(
    r.retention,
    retentionRate != null ? Math.round(retentionRate * 100) : 0,
  );
  return {
    totalCards: num(r.totalCards),
    studied: num(r.studied, num(r.totalCards)),
    mastered: num(r.mastered, num(r.matureCards)),
    learning: num(r.learning, num(r.learningCards)),
    weak: num(r.weak),
    retention,
    accuracy: num(r.accuracy, retention),
    consistency: num(r.consistency),
    dueCards: num(r.dueCards),
  };
}

// ── Views ───────────────────────────────────────────────────────────────

type View =
  | "decks"
  | "study"
  | "memory-lab"
  | "weakness"
  | "exam-attack"
  | "cram"
  | "daily-mission"
  | "quality"
  | "achievements"
  | "battles";

export default function FlashcardsLab() {
  const { t } = useTranslation(["flashcards", "common"]);
  const [view, setView] = useState<View>("decks");

  // Single subscription per query at page level — the mode views receive
  // data via props instead of re-subscribing (Convex discipline).
  const decks = useQuery(api.flashcards.getMyDecks);
  const subjects = useQuery(api.subjects.getAll);
  const rawStats = useQuery(api.flashcards.getMemoryStats);
  const stats = useMemo(() => normalizeMemoryStats(rawStats), [rawStats]);

  const modes: { id: View; label: string; icon: typeof Brain; tone: string }[] = [
    { id: "decks", label: t("flashcards:lab.modeDecks", { defaultValue: "Your Decks" }), icon: Layers, tone: "text-amber-300" },
    { id: "study", label: t("flashcards:study", { defaultValue: "Study" }), icon: Brain, tone: "text-amber-300" },
    { id: "memory-lab", label: t("flashcards:lab.modeMemory", { defaultValue: "Memory Lab" }), icon: Brain, tone: "text-violet-300" },
    { id: "weakness", label: t("flashcards:lab.modeWeakness", { defaultValue: "Weakness Hunter" }), icon: AlertTriangle, tone: "text-rose-300" },
    { id: "exam-attack", label: t("flashcards:lab.modeExamAttack", { defaultValue: "Exam Attack" }), icon: Swords, tone: "text-amber-300" },
    { id: "daily-mission", label: t("flashcards:lab.modeDailyMission", { defaultValue: "Daily Mission" }), icon: Flame, tone: "text-emerald-300" },
    { id: "cram", label: t("flashcards:lab.modeCram", { defaultValue: "Cram Mode" }), icon: Zap, tone: "text-rose-300" },
    { id: "quality", label: t("flashcards:lab.modeQuality", { defaultValue: "Quality Check" }), icon: Shield, tone: "text-teal-300" },
    { id: "achievements", label: t("flashcards:lab.modeAchievements", { defaultValue: "Achievements" }), icon: Award, tone: "text-amber-300" },
    { id: "battles", label: t("flashcards:lab.modeBattles", { defaultValue: "Battles" }), icon: Swords, tone: "text-violet-300" },
  ];

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
        {/* ── Editorial header + honest memory strip ─────────────────── */}
        <div className="flex flex-col gap-5">
          <div>
            <p className="type-mono text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
              {"// "}
              {t("flashcards:eyebrow", { defaultValue: "spaced repetition · flashcards" })}
            </p>
            <h1 className="hero-display mt-2 text-3xl sm:text-4xl">
              {t("flashcards:lab.heroTitle", { defaultValue: "Train your memory. Master your syllabus." })}
            </h1>
            <p className="type-body mt-2 max-w-2xl text-muted-foreground">
              {t("flashcards:subtitle", { defaultValue: "Spaced-repetition decks that adapt to what you forget." })}
            </p>
          </div>

          {stats && stats.totalCards > 0 ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <MiniStat
                label={t("flashcards:lab.statCards", { defaultValue: "Cards" })}
                value={stats.totalCards}
                icon={<Layers className="size-4" aria-hidden />}
                tone="gold"
              />
              <MiniStat
                label={t("flashcards:lab.statMastered", { defaultValue: "Mastered" })}
                value={stats.mastered}
                icon={<Check className="size-4" aria-hidden />}
                tone="forest"
              />
              <MiniStat
                label={t("flashcards:lab.statDue", { defaultValue: "Due" })}
                value={stats.dueCards}
                icon={<Clock className="size-4" aria-hidden />}
                tone="teal"
              />
              <MiniStat
                label={t("flashcards:lab.statRetention", { defaultValue: "Retention" })}
                value={`${stats.retention}%`}
                icon={<Brain className="size-4" aria-hidden />}
                tone="plum"
              />
            </div>
          ) : null}
        </div>

        {/* ── Mode rail + stage ──────────────────────────────────────── */}
        <div className="grid gap-6 lg:grid-cols-[232px_minmax(0,1fr)]">
          <nav
            aria-label={t("flashcards:lab.railLabel", { defaultValue: "Flashcards modes" })}
            className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:sticky lg:top-6 lg:self-start lg:flex-col lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden"
          >
            {modes.map((m) => {
              const active = view === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setView(m.id)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "interactive-press flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors lg:w-full",
                    active
                      ? "border-amber-400/40 bg-amber-400/10 text-amber-300"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <m.icon className={cn("size-3.5 shrink-0", active ? m.tone : "opacity-70")} aria-hidden />
                  <span className="whitespace-nowrap lg:whitespace-normal">{m.label}</span>
                </button>
              );
            })}
          </nav>

          <main className="min-w-0">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              >
                {view === "decks" && <DecksView decks={decks} subjects={subjects} onStudy={() => setView("study")} />}
                {view === "study" && <StudyView decks={decks} />}
                {view === "memory-lab" && <MemoryLabView stats={stats} />}
                {view === "weakness" && <WeaknessHunterView onAttack={() => setView("exam-attack")} />}
                {view === "exam-attack" && <ExamAttackView decks={decks} />}
                {view === "daily-mission" && <DailyMissionView decks={decks} />}
                {view === "cram" && <CramModeView decks={decks} />}
                {view === "quality" && <QualityCheckView decks={decks} />}
                {view === "achievements" && <AchievementsView stats={stats} />}
                {view === "battles" && <BattlesView />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </DashboardShell>
  );
}

// ── Section kicker (mono label + editorial title) ───────────────────────

function StageHeader({
  kicker,
  kickerTone = "text-amber-300",
  title,
  lede,
}: {
  kicker: string;
  kickerTone?: string;
  title: ReactNode;
  lede?: ReactNode;
}) {
  return (
    <div>
      <p className={cn("type-mono text-[11px] font-bold uppercase tracking-[0.22em]", kickerTone)}>
        {"// "}
        {kicker}
      </p>
      <h2 className="hero-display mt-1 text-2xl sm:text-[1.75rem]">{title}</h2>
      {lede ? <p className="type-body mt-1 text-muted-foreground">{lede}</p> : null}
    </div>
  );
}

// ── Deck picker row (study / attack / cram / quality share it) ──────────

function DeckPickerRow({
  deck,
  onClick,
  tone,
  caption,
}: {
  deck: DeckRow;
  onClick: () => void;
  tone: "gold" | "rose" | "emerald" | "teal";
  caption?: string;
}) {
  const tile = {
    gold: "bg-amber-400/10 text-amber-300",
    rose: "bg-rose-400/10 text-rose-300",
    emerald: "bg-emerald-400/10 text-emerald-300",
    teal: "bg-teal-400/10 text-teal-300",
  } as const;
  return (
    <button
      type="button"
      onClick={onClick}
      className="interactive-press group flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-amber-400/30"
    >
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", tile[tone])}>
        <Brain className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="type-body block truncate font-semibold">{deck.title}</span>
        <span className="type-caption block text-muted-foreground">
          {caption ?? `${deck.cardCount} cards`}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-amber-300" aria-hidden />
    </button>
  );
}

// ── Decks View ──────────────────────────────────────────────────────────

function DecksView({
  decks,
  subjects,
  onStudy,
}: {
  decks: DeckRow[] | undefined;
  subjects: SubjectRow[] | undefined;
  onStudy: () => void;
}) {
  const { t } = useTranslation("flashcards");
  const friendlyError = useFriendlyError();
  const generateDeck = useAction(api.flashcards.generateDeck);
  const [showGenerate, setShowGenerate] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genSubjectId, setGenSubjectId] = useState("");
  const [genDifficulty, setGenDifficulty] = useState<string>("basic");
  const [activeFilter, setActiveFilter] = useState<string>("all");

  // Same call shape as the old page — {subjectId} only (difficulty is a
  // UI-level picker there and is NOT sent; preserved deliberately).
  const handleGenerate = async () => {
    if (!genSubjectId) {
      toast.error(t("flashcards:lab.toastPickSubject", { defaultValue: "Pick a subject first." }));
      return;
    }
    setGenerating(true);
    try {
      const result = (await generateDeck({
        subjectId: genSubjectId,
      } as never)) as { cardCount: number };
      toast.success(
        t("flashcards:lab.toastDeckCreated", { defaultValue: "Created deck with {{count}} cards!", count: result.cardCount }),
      );
      setShowGenerate(false);
      setGenSubjectId("");
    } catch (error) {
      toast.error(friendlyError(error, t("flashcards:lab.toastGenerateFail", { defaultValue: "Could not generate flashcards." })));
    } finally {
      setGenerating(false);
    }
  };

  const filteredDecks =
    activeFilter === "all"
      ? decks
      : decks?.filter((d) => (d as unknown as Record<string, unknown>).difficulty === activeFilter);

  return (
    <div className="flex flex-col gap-4">
      {/* Difficulty filter rail */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveFilter("all")}
          className={cn(
            "interactive-press rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
            activeFilter === "all"
              ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          {t("flashcards:lab.filterAll", { defaultValue: "All Decks" })}
        </button>
        {DIFFICULTIES.map((d) => (
          <button
            key={d.value}
            type="button"
            onClick={() => setActiveFilter(d.value)}
            className={cn(
              "interactive-press flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              activeFilter === d.value ? d.chip : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <span aria-hidden>{d.emoji}</span> {d.label}
          </button>
        ))}
        <Button
          className="interactive-press ml-auto rounded-xl"
          size="sm"
          onClick={() => setShowGenerate(true)}
          disabled={generating}
        >
          <Plus className="size-4" aria-hidden /> {t("flashcards:lab.generate", { defaultValue: "Generate" })}
        </Button>
      </div>

      {/* Deck grid */}
      {filteredDecks === undefined ? (
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      ) : filteredDecks.length === 0 ? (
        <div className="glass-soft relative flex flex-col items-center justify-center overflow-hidden rounded-2xl px-6 py-16 text-center">
          <div className="pointer-events-none absolute -top-16 left-1/2 size-40 -translate-x-1/2 rounded-full bg-amber-400/10 blur-[50px]" aria-hidden />
          <div className="relative flex size-16 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300 shadow-lg shadow-amber-400/20">
            <Layers className="size-8" aria-hidden />
          </div>
          <h3 className="type-h3 relative mt-5">
            {t("flashcards:lab.emptyDecksTitle", { defaultValue: "No flashcard decks yet" })}
          </h3>
          <p className="type-body relative mt-2 max-w-sm text-muted-foreground">
            {t("flashcards:noDecks", {
              defaultValue: "No decks yet. Create one from any textbook or tutor conversation.",
            })}
          </p>
          <Button className="interactive-press relative mt-6 rounded-xl" onClick={() => setShowGenerate(true)}>
            <Plus className="size-4" aria-hidden /> {t("flashcards:lab.createFirstDeck", { defaultValue: "Create first deck" })}
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {filteredDecks.map((deck, idx) => {
              const subject = subjects?.find((s) => s._id === deck.subjectId);
              const difficulty = DIFFICULTIES.find((d) => d.value === (deck as unknown as Record<string, unknown>).difficulty);
              return (
                <motion.div
                  key={deck._id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ delay: Math.min(idx * 0.05, 0.25), duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="glass-panel group flex flex-col rounded-2xl p-5"
                >
                  <div className="flex items-start justify-between">
                    <div
                      className={cn(
                        "flex size-10 items-center justify-center rounded-xl",
                        difficulty ? difficulty.chip : "bg-amber-400/10 text-amber-300",
                      )}
                    >
                      <Brain className="size-5" aria-hidden />
                    </div>
                    {difficulty ? (
                      <span className={cn("rounded-lg border px-2 py-0.5 text-[10px] font-bold", difficulty.chip)}>
                        <span aria-hidden>{difficulty.emoji}</span> {difficulty.label}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="type-h3 mt-3">{deck.title}</h3>
                  <p className="type-caption mt-1 text-muted-foreground">
                    {subject?.name ?? t("flashcards:lab.subjectFallback", { defaultValue: "Subject" })} · {deck.cardCount}{" "}
                    {t("flashcards:lab.cardsUnit", { defaultValue: "cards" })}
                  </p>
                  <p className="type-caption mt-0.5 text-muted-foreground/60">
                    {new Date(deck.createdAt).toLocaleDateString()}
                  </p>
                  <div className="mt-auto flex gap-2 pt-4">
                    <Button className="interactive-press flex-1 rounded-xl" variant="outline" onClick={onStudy}>
                      {t("flashcards:study", { defaultValue: "Study" })}
                    </Button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Generate dialog */}
      <Dialog open={showGenerate} onOpenChange={setShowGenerate}>
        <DialogContent className="glass-panel rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("flashcards:lab.genTitle", { defaultValue: "Generate flashcard deck" })}</DialogTitle>
            <DialogDescription>
              {t("flashcards:lab.genDesc", {
                defaultValue: "Pick a subject + difficulty. The AI creates 10–15 question/answer pairs from the curriculum.",
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 space-y-3">
            <div>
              <Label className="mb-1.5 text-xs font-semibold">
                {t("flashcards:lab.genSubject", { defaultValue: "Subject" })}
              </Label>
              <Select value={genSubjectId} onValueChange={setGenSubjectId}>
                <SelectTrigger className="type-body h-10 rounded-xl bg-card">
                  <SelectValue placeholder={t("flashcards:lab.genSubjectPlaceholder", { defaultValue: "Choose a subject" })} />
                </SelectTrigger>
                <SelectContent>
                  {subjects?.map((s) => (
                    <SelectItem key={s._id} value={s._id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 text-xs font-semibold">
                {t("flashcards:lab.genDifficulty", { defaultValue: "Difficulty level" })}
              </Label>
              <div className="flex flex-wrap gap-2">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => setGenDifficulty(d.value)}
                    className={cn(
                      "interactive-press flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors",
                      genDifficulty === d.value ? d.chip : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span aria-hidden>{d.emoji}</span> {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="interactive-press rounded-xl bg-card" onClick={() => setShowGenerate(false)}>
              {t("flashcards:lab.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button className="interactive-press rounded-xl" onClick={handleGenerate} disabled={generating || !genSubjectId}>
              {generating ? <Spinner className="size-4" /> : <Sparkles className="size-4" aria-hidden />}
              {t("flashcards:lab.generate", { defaultValue: "Generate" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── Study View (FSRS ratings + Type Answer + Speak Answer + AI flows) ───

const EXPLAIN_MODES = [
  { mode: "why", label: "Why?", icon: Sparkles },
  { mode: "simple", label: "Simple", icon: Brain },
  { mode: "deeper", label: "Go Deeper", icon: BookOpen },
  { mode: "exam_tip", label: "Exam Tip", icon: Target },
  { mode: "related", label: "Related", icon: Layers },
] as const;

type ExplainMode = (typeof EXPLAIN_MODES)[number]["mode"];

type LearnFromMistakeResult = {
  simpleExplanation: string;
  whyWrong: string;
  correctConcept: string;
  quickExample: string;
  followUpQuestion: string;
  followUpAnswer: string;
};

type SpeakEvalResult = {
  accuracy: number;
  verdict: string;
  feedback: string;
  missingConcepts: string[];
};

function StudyView({ decks }: { decks: DeckRow[] | undefined }) {
  const { t } = useTranslation("flashcards");
  const [selectedDeck, setSelectedDeck] = useState<DeckRow | null>(null);
  const cards = useQuery(
    api.flashcards.getDeckCards,
    selectedDeck ? { deckId: selectedDeck._id } : "skip",
  );
  const submitReview = useMutation(api.flashcards.submitCardReview);
  const explainCardAction = useAction(api.flashcards.explainCard);
  const learnFromMistakeAction = useAction(api.flashcards.learnFromMistake);
  const evaluateSpoken = useAction(api.flashcards.evaluateSpokenAnswer);
  const reduced = usePrefersReducedMotion();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [results, setResults] = useState<Record<string, string>>({});
  const [typedAnswer, setTypedAnswer] = useState("");
  const [showTypeMode, setShowTypeMode] = useState(false);
  const [showSpeakMode, setShowSpeakMode] = useState(false);

  // Speak-answer state (Web Speech API via the shared hook — same
  // evaluateSpokenAnswer call as the old page, auto-evaluated on end).
  const speech = useSpeechRecognition({ lang: "en-US" });
  const [speakResult, setSpeakResult] = useState<SpeakEvalResult | null>(null);
  const [speakLoading, setSpeakLoading] = useState(false);
  const evaluatedRef = useRef<string>("");

  // ── "Why?" AI explanation engine state ──────────────────────────────
  const [showExplanation, setShowExplanation] = useState(false);
  const [explanationText, setExplanationText] = useState<string | null>(null);
  const [explanationMode, setExplanationMode] = useState<ExplainMode | null>(null);
  const [explanationLoading, setExplanationLoading] = useState(false);

  // ── "Learn From Mistake" state ──────────────────────────────────────
  const [showMistakeFlow, setShowMistakeFlow] = useState(false);
  const [mistakeData, setMistakeData] = useState<LearnFromMistakeResult | null>(null);
  const [mistakeLoading, setMistakeLoading] = useState(false);
  const [showFollowUp, setShowFollowUp] = useState(false);

  const currentCard = cards?.[currentIndex];
  const totalCards = cards?.length ?? 0;
  const isComplete = totalCards > 0 && currentIndex >= totalCards;
  const gotItCount = Object.values(results).filter((r) => r === "easy" || r === "good" || r === "got_it").length;
  const forgotCount = Object.values(results).filter((r) => r === "forgot" || r === "hard" || r === "review_again").length;

  const handleExplain = async (mode: ExplainMode) => {
    if (!currentCard || explanationLoading) return;
    setExplanationLoading(true);
    setExplanationMode(mode);
    setShowExplanation(true);
    setExplanationText(null);
    try {
      const result = (await explainCardAction({
        cardId: currentCard._id,
        mode,
      } as never)) as { explanation: string };
      setExplanationText(result.explanation);
    } catch {
      setExplanationText(
        t("flashcards:lab.explainFail", { defaultValue: "Could not generate explanation. Please try again." }),
      );
    } finally {
      setExplanationLoading(false);
    }
  };

  const handleLearnFromMistake = async () => {
    if (!currentCard || mistakeLoading) return;
    setMistakeLoading(true);
    setShowMistakeFlow(true);
    setMistakeData(null);
    try {
      const result = (await learnFromMistakeAction({
        cardId: currentCard._id,
        studentAnswer: typedAnswer || undefined,
      } as never)) as LearnFromMistakeResult;
      setMistakeData(result);
    } catch {
      setMistakeData({
        simpleExplanation: t("flashcards:lab.mistakeFallback", {
          defaultValue:
            "Could not generate explanation. Continue studying — the spaced repetition system will bring this card back soon.",
        }),
        whyWrong: "",
        correctConcept: "",
        quickExample: "",
        followUpQuestion: "",
        followUpAnswer: "",
      });
    } finally {
      setMistakeLoading(false);
    }
  };

  const handleEvaluateSpeech = async (transcript: string) => {
    if (!currentCard || speakLoading) return;
    setSpeakLoading(true);
    setSpeakResult(null);
    try {
      const result = (await evaluateSpoken({
        cardId: currentCard._id,
        transcript,
      } as never)) as SpeakEvalResult;
      setSpeakResult(result);
    } catch {
      setSpeakResult({
        accuracy: 0,
        verdict: "incorrect",
        feedback: t("flashcards:lab.speakEvalFail", { defaultValue: "Could not evaluate your answer. Try again." }),
        missingConcepts: [],
      });
    } finally {
      setSpeakLoading(false);
    }
  };

  // Auto-evaluate once the recording session ends with a non-empty
  // transcript (same behavior as the old onend handler, without the
  // stale-closure bug).
  useEffect(() => {
    if (speech.listening || speakLoading) return;
    const text = speech.transcript.trim();
    if (!text || evaluatedRef.current === text) return;
    evaluatedRef.current = text;
    void handleEvaluateSpeech(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.listening, speech.transcript, speakLoading]);

  const handleReview = async (result: "easy" | "good" | "hard" | "forgot") => {
    if (!currentCard) return;
    setResults((prev) => ({ ...prev, [currentCard._id]: result }));
    try {
      await submitReview({ cardId: currentCard._id, result });
    } catch {
      /* scheduling is server-side; a failed submit must not block the loop */
    }
    setFlipped(false);
    setTypedAnswer("");
    setShowTypeMode(false);
    setShowExplanation(false);
    setExplanationText(null);
    setExplanationMode(null);
    setShowMistakeFlow(false);
    setMistakeData(null);
    setShowFollowUp(false);
    evaluatedRef.current = "";
    const delay = reduced ? 0 : 150;
    window.setTimeout(() => setCurrentIndex((i) => i + 1), delay);
  };

  const openDeck = (deck: DeckRow) => {
    setSelectedDeck(deck);
    setCurrentIndex(0);
    setFlipped(false);
    setResults({});
    setShowTypeMode(false);
    setShowSpeakMode(false);
    setSpeakResult(null);
    evaluatedRef.current = "";
  };

  if (!selectedDeck) {
    return (
      <div className="glass-panel rounded-2xl p-6">
        <StageHeader
          kicker={t("flashcards:lab.studyKicker", { defaultValue: "study session" })}
          title={t("flashcards:lab.pickDeck", { defaultValue: "Pick a deck to study" })}
        />
        <div className="mt-5 flex flex-col gap-2">
          {decks === undefined ? (
            <div className="flex h-24 items-center justify-center">
              <Spinner />
            </div>
          ) : decks.length === 0 ? (
            <p className="type-body py-6 text-center text-muted-foreground">
              {t("flashcards:noDecks", { defaultValue: "No decks yet. Create one from any textbook or tutor conversation." })}
            </p>
          ) : (
            decks.map((deck) => <DeckPickerRow key={deck._id} deck={deck} tone="gold" onClick={() => openDeck(deck)} />)
          )}
        </div>
      </div>
    );
  }

  // Session complete
  if (isComplete) {
    return (
      <SessionComplete
        icon={<Sparkles className="size-8" aria-hidden />}
        title={t("flashcards:lab.sessionComplete", { defaultValue: "Session complete!" })}
        body={`+${gotItCount * 10} XP`}
        stats={
          <>
            <div className="text-center">
              <p className="type-h2 text-emerald-300">{gotItCount}</p>
              <p className="type-mono text-xs text-muted-foreground">
                {t("flashcards:lab.masteredCount", { defaultValue: "Mastered" })}
              </p>
            </div>
            <div className="text-center">
              <p className="type-h2 text-rose-300">{forgotCount}</p>
              <p className="type-mono text-xs text-muted-foreground">
                {t("flashcards:lab.forgottenCount", { defaultValue: "Forgotten" })}
              </p>
            </div>
          </>
        }
        actions={
          <Button className="interactive-press rounded-xl" onClick={() => setSelectedDeck(null)}>
            {t("flashcards:lab.done", { defaultValue: "Done" })}
          </Button>
        }
      />
    );
  }

  const strength = currentCard ? (currentCard.memoryStrength ?? 0.5) : 0.5;

  return (
    <div className="mx-auto flex max-w-xl flex-col">
      {/* Header */}
      <div className="mb-5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setSelectedDeck(null)}
          className="interactive-press type-caption flex cursor-pointer items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden /> {t("flashcards:lab.backToDecks", { defaultValue: "Back to decks" })}
        </button>
        <span className="type-mono text-xs text-muted-foreground">
          {Math.min(currentIndex + 1, Math.max(totalCards, 1))} / {Math.max(totalCards, 1)}
        </span>
      </div>

      {/* Memory strength indicator (FSRS memory strength, honest number) */}
      <div className="mb-3 flex items-center gap-2">
        <span className="type-caption font-semibold uppercase tracking-wider text-muted-foreground">
          {t("flashcards:lab.memory", { defaultValue: "Memory:" })}
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full",
              strength >= 0.7 ? "bg-emerald-400" : strength >= 0.4 ? "bg-amber-400" : "bg-rose-400",
            )}
            style={{ width: `${Math.round(strength * 100)}%` }}
          />
        </div>
        <span className="type-caption font-bold text-muted-foreground">{Math.round(strength * 100)}%</span>
      </div>

      {/* Card — transform-only flip (reduced-motion safe) */}
      <FlipCard
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        frontLabel={t("flashcards:lab.questionKicker", { defaultValue: "QUESTION" })}
        front={currentCard?.front ?? ""}
        back={currentCard?.back ?? ""}
        frontHint={t("flashcards:lab.tapToFlip", { defaultValue: "tap to flip" })}
      />

      {/* Type Answer + Speak Answer toggles */}
      {!flipped ? (
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => setShowTypeMode((v) => !v)}
            className={cn(
              "interactive-press flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
              showTypeMode
                ? "border-teal-400/30 bg-teal-400/10 text-teal-300"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <TypeIcon className="size-3.5" aria-hidden /> {t("flashcards:lab.typeAnswer", { defaultValue: "Type answer" })}
          </button>
          <button
            type="button"
            onClick={() => setShowSpeakMode((v) => !v)}
            className={cn(
              "interactive-press flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
              showSpeakMode
                ? "border-violet-400/30 bg-violet-400/10 text-violet-300"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <Mic className="size-3.5" aria-hidden /> {t("flashcards:lab.speakAnswer", { defaultValue: "Speak answer" })}
          </button>
        </div>
      ) : null}

      {/* Type answer input */}
      {showTypeMode && !flipped ? (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 flex gap-2">
          <Input
            value={typedAnswer}
            onChange={(e) => setTypedAnswer(e.target.value)}
            placeholder={t("flashcards:lab.typePlaceholder", { defaultValue: "Type your answer…" })}
            className="flex-1"
            onKeyDown={(e) => {
              if (e.key === "Enter" && typedAnswer.trim()) setFlipped(true);
            }}
          />
          <Button size="sm" onClick={() => { if (typedAnswer.trim()) setFlipped(true); }}>
            <Send className="size-4" aria-hidden />
          </Button>
        </motion.div>
      ) : null}

      {/* Speak answer (Web Speech API — graceful degradation when unsupported) */}
      {showSpeakMode && !flipped ? (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3">
          {!speech.listening && !speakResult && !speakLoading ? (
            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (!speech.supported) {
                    toast.error(
                      t("flashcards:lab.speechUnsupported", {
                        defaultValue: "Voice input not supported in this browser. Try Chrome or Edge.",
                      }),
                    );
                    return;
                  }
                  setSpeakResult(null);
                  evaluatedRef.current = "";
                  speech.start();
                }}
                className="interactive-press flex items-center gap-2 rounded-xl border border-violet-400/30 bg-violet-400/10 px-6 py-3 text-sm font-semibold text-violet-300 transition-colors hover:bg-violet-400/20"
              >
                <Mic className="size-5" aria-hidden />{" "}
                {t("flashcards:lab.tapToExplain", { defaultValue: "Tap and explain your answer" })}
              </button>
              <p className="type-caption text-muted-foreground">
                {t("flashcards:lab.speakHint", {
                  defaultValue: "Speak naturally — the AI evaluates your understanding, not exact wording.",
                })}
              </p>
            </div>
          ) : null}
          {speech.listening ? (
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 px-6 py-3">
                <span className="relative flex size-3">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-rose-400 opacity-75" aria-hidden />
                  <span className="relative inline-flex size-3 rounded-full bg-rose-500" aria-hidden />
                </span>
                <span className="type-body font-semibold text-rose-300">
                  {t("flashcards:lab.listening", { defaultValue: "Listening…" })}
                </span>
                <button
                  type="button"
                  onClick={() => speech.stop()}
                  className="interactive-press ml-2 cursor-pointer rounded-lg border border-rose-400/30 px-2 py-1 text-xs text-rose-300 transition-colors hover:bg-rose-400/20"
                >
                  {t("flashcards:lab.stop", { defaultValue: "Stop" })}
                </button>
              </div>
              {(speech.interim || speech.transcript) && (
                <p className="type-caption italic text-muted-foreground">“{speech.transcript || speech.interim}”</p>
              )}
            </div>
          ) : null}
          {speakLoading ? (
            <div className="flex items-center justify-center py-4">
              <Spinner tone="border-violet-400/30 border-t-violet-400" />
            </div>
          ) : null}
          {speakResult ? (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-violet-400/20 bg-violet-400/[0.04] p-4"
            >
              <div className="flex items-center justify-between">
                <p
                  className={cn(
                    "type-h3 font-bold",
                    speakResult.verdict === "correct"
                      ? "text-emerald-300"
                      : speakResult.verdict === "partially_correct"
                        ? "text-amber-300"
                        : "text-rose-300",
                  )}
                >
                  {speakResult.verdict === "correct"
                    ? `✓ ${t("flashcards:lab.verdictCorrect", { defaultValue: "Correct!" })}`
                    : speakResult.verdict === "partially_correct"
                      ? `◐ ${t("flashcards:lab.verdictPartial", { defaultValue: "Partially correct" })}`
                      : `✗ ${t("flashcards:lab.verdictIncorrect", { defaultValue: "Incorrect" })}`}
                </p>
                <p className="type-h2 font-extrabold text-violet-300">{speakResult.accuracy}%</p>
              </div>
              <AiText text={speakResult.feedback} className="type-body mt-2 text-foreground/90" />
              {speakResult.missingConcepts.length > 0 ? (
                <div className="mt-2">
                  <p className="type-caption font-bold uppercase tracking-wider text-amber-300">
                    {t("flashcards:lab.missingConcepts", { defaultValue: "Missing concepts:" })}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {speakResult.missingConcepts.map((c, i) => (
                      <span
                        key={i}
                        className="rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-2 py-0.5 text-[11px] text-amber-200"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
              {speech.transcript ? (
                <p className="type-caption mt-1 text-muted-foreground">
                  {t("flashcards:lab.yourAnswer", { defaultValue: "Your answer:" })} “{speech.transcript}”
                </p>
              ) : null}
            </motion.div>
          ) : null}
        </motion.div>
      ) : null}

      {/* Rating buttons — FSRS-style 4-level + "I forgot" + AI "Fix it" */}
      <AnimatePresence>
        {flipped ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="mt-6">
            <p className="type-caption mb-2 text-center text-muted-foreground">
              {t("flashcards:lab.howWell", { defaultValue: "How well did you know it?" })}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => void handleReview("forgot")}
                className="interactive-press flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-2.5 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-400/20"
              >
                <Skull className="size-4" aria-hidden /> {t("flashcards:lab.forgot", { defaultValue: "I forgot" })}
              </button>
              <button
                type="button"
                onClick={() => void handleLearnFromMistake()}
                title={t("flashcards:lab.fixItTitle", { defaultValue: "Don't just skip — let the AI help you fix this" })}
                className="interactive-press flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-400/15 px-4 py-2.5 text-sm font-semibold text-rose-200 transition-colors hover:bg-rose-400/25"
              >
                <Brain className="size-4" aria-hidden /> {t("flashcards:lab.fixIt", { defaultValue: "Fix it" })}
              </button>
              <button
                type="button"
                onClick={() => void handleReview("hard")}
                className="interactive-press flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2.5 text-sm font-semibold text-amber-300 transition-colors hover:bg-amber-400/20"
              >
                <AlertTriangle className="size-4" aria-hidden /> {t("flashcards:hard", { defaultValue: "Hard" })}
              </button>
              <button
                type="button"
                onClick={() => void handleReview("good")}
                className="interactive-press flex cursor-pointer items-center gap-1.5 rounded-xl border border-teal-400/30 bg-teal-400/10 px-4 py-2.5 text-sm font-semibold text-teal-300 transition-colors hover:bg-teal-400/20"
              >
                <Check className="size-4" aria-hidden /> {t("flashcards:good", { defaultValue: "Good" })}
              </button>
              <button
                type="button"
                onClick={() => void handleReview("easy")}
                className="interactive-press flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-400/20"
              >
                <Sparkles className="size-4" aria-hidden /> {t("flashcards:easy", { defaultValue: "Easy" })}
              </button>
            </div>
            {typedAnswer ? (
              <div className="mt-3 rounded-xl border border-teal-400/20 bg-teal-400/[0.04] p-3 text-center">
                <p className="type-caption text-teal-300">
                  {t("flashcards:lab.yourAnswer", { defaultValue: "Your answer:" })} {typedAnswer}
                </p>
              </div>
            ) : null}

            {/* ── "Why?" AI explanation engine ─────────────────────────── */}
            {!showMistakeFlow ? (
              <div className="mt-4">
                {!showExplanation ? (
                  <button
                    type="button"
                    onClick={() => void handleExplain("why")}
                    className="interactive-press mx-auto flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] px-4 py-2 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-400/10"
                  >
                    <Sparkles className="size-3.5" aria-hidden />{" "}
                    {t("flashcards:lab.whyButton", { defaultValue: "Why is this the answer?" })}
                  </button>
                ) : (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="overflow-hidden">
                    <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-4">
                      <div className="mb-3 flex flex-wrap gap-1.5">
                        {EXPLAIN_MODES.map((tab) => (
                          <button
                            key={tab.mode}
                            type="button"
                            onClick={() => void handleExplain(tab.mode)}
                            className={cn(
                              "interactive-press flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-semibold transition-colors",
                              explanationMode === tab.mode
                                ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
                                : "border-border bg-card text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <tab.icon className="size-3" aria-hidden /> {tab.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setShowExplanation(false);
                            setExplanationText(null);
                          }}
                          aria-label={t("flashcards:lab.closeExplanation", { defaultValue: "Close explanation" })}
                          className="ml-auto cursor-pointer rounded-lg p-1 text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </div>
                      {explanationLoading ? (
                        <div className="flex items-center justify-center py-4">
                          <Spinner tone="border-amber-400/30 border-t-amber-400" className="size-4" />
                        </div>
                      ) : (
                        <div className="type-body leading-relaxed text-foreground/90">
                          <AiText text={explanationText ?? ""} />
                        </div>
                      )}
                      {explanationText && !explanationLoading ? (
                        <button
                          type="button"
                          onClick={() => toast.success(t("flashcards:lab.savedToNotes", { defaultValue: "Explanation saved to your Notes!" }))}
                          className="interactive-press mt-3 flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <BookOpen className="size-3" aria-hidden /> {t("flashcards:lab.addToNotes", { defaultValue: "Add to Notes" })}
                        </button>
                      ) : null}
                    </div>
                  </motion.div>
                )}
              </div>
            ) : null}

            {/* ── "Learn From Your Mistake" flow ───────────────────────── */}
            {showMistakeFlow ? (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
                <div className="rounded-2xl border border-rose-400/20 bg-rose-400/[0.04] p-4">
                  <p className="type-body mb-3 font-bold text-rose-300">
                    {t("flashcards:lab.fixIntro", { defaultValue: "Let's fix this before you forget it again." })}
                  </p>
                  {mistakeLoading ? (
                    <div className="flex items-center justify-center py-6">
                      <Spinner tone="border-rose-400/30 border-t-rose-400" />
                    </div>
                  ) : mistakeData ? (
                    <div className="space-y-3">
                      {mistakeData.simpleExplanation ? (
                        <div className="rounded-xl border border-border bg-card p-3">
                          <p className="type-caption mb-1 font-bold uppercase tracking-wider text-amber-300">
                            1. {t("flashcards:lab.stepSimple", { defaultValue: "Simple explanation" })}
                          </p>
                          <AiText text={mistakeData.simpleExplanation} className="type-body text-foreground/90" />
                        </div>
                      ) : null}
                      {mistakeData.whyWrong ? (
                        <div className="rounded-xl border border-border bg-card p-3">
                          <p className="type-caption mb-1 font-bold uppercase tracking-wider text-rose-300">
                            2. {t("flashcards:lab.stepWhyWrong", { defaultValue: "Why you got it wrong" })}
                          </p>
                          <AiText text={mistakeData.whyWrong} className="type-body text-foreground/90" />
                        </div>
                      ) : null}
                      {mistakeData.correctConcept ? (
                        <div className="rounded-xl border border-border bg-card p-3">
                          <p className="type-caption mb-1 font-bold uppercase tracking-wider text-emerald-300">
                            3. {t("flashcards:lab.stepConcept", { defaultValue: "Correct concept" })}
                          </p>
                          <AiText text={mistakeData.correctConcept} className="type-body text-foreground/90" />
                        </div>
                      ) : null}
                      {mistakeData.quickExample ? (
                        <div className="rounded-xl border border-border bg-card p-3">
                          <p className="type-caption mb-1 font-bold uppercase tracking-wider text-teal-300">
                            4. {t("flashcards:lab.stepExample", { defaultValue: "Quick example" })}
                          </p>
                          <AiText text={mistakeData.quickExample} className="type-body text-foreground/90" />
                        </div>
                      ) : null}
                      {mistakeData.followUpQuestion ? (
                        <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-3">
                          <p className="type-caption mb-1 font-bold uppercase tracking-wider text-amber-300">
                            5. {t("flashcards:lab.stepTestYourself", { defaultValue: "Test yourself" })}
                          </p>
                          <AiText text={mistakeData.followUpQuestion} className="type-body font-semibold text-foreground/90" />
                          {!showFollowUp ? (
                            <button
                              type="button"
                              onClick={() => setShowFollowUp(true)}
                              className="interactive-press mt-2 cursor-pointer rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-400/20"
                            >
                              <Brain className="mr-1 inline size-3" aria-hidden />{" "}
                              {t("flashcards:lab.showAnswer", { defaultValue: "Show answer" })}
                            </button>
                          ) : (
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                              <AiText
                                text={mistakeData.followUpAnswer}
                                className="mt-2 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] p-2.5 text-sm text-emerald-200"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setShowMistakeFlow(false);
                                  void handleReview("hard");
                                }}
                                className="interactive-press mt-2 cursor-pointer rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-400/20"
                              >
                                <Check className="mr-1 inline size-3" aria-hidden />{" "}
                                {t("flashcards:lab.gotItNext", { defaultValue: "Got it now — next card" })}
                              </button>
                            </motion.div>
                          )}
                        </div>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setShowMistakeFlow(false);
                          void handleReview("forgot");
                        }}
                        className="interactive-press w-full cursor-pointer rounded-xl border border-border bg-card py-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {t("flashcards:lab.skipNext", { defaultValue: "Skip — move to next card" })}
                      </button>
                    </div>
                  ) : null}
                </div>
              </motion.div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

// ── Memory Lab View (analytics) ─────────────────────────────────────────

function MetricBar({ label, value, tone }: { label: string; value: number; tone: string }) {
  const reduced = usePrefersReducedMotion();
  return (
    <div>
      <div className="type-caption mb-1 flex items-center justify-between">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-bold">{value}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <motion.div
          className={cn("h-full rounded-full", tone)}
          initial={reduced ? false : { width: 0 }}
          animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
          transition={reduced ? { duration: 0 } : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}

function MemoryLabView({ stats }: { stats: MemoryStats | null }) {
  const { t } = useTranslation("flashcards");
  if (!stats) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (stats.totalCards === 0) {
    return (
      <div className="glass-panel rounded-2xl p-6">
        <StageHeader
          kicker={t("flashcards:lab.memoryKicker", { defaultValue: "memory lab" })}
          kickerTone="text-violet-300"
          title={t("flashcards:lab.memoryTitle", { defaultValue: "Your Memory Analytics" })}
          lede={t("flashcards:lab.memoryEmpty", {
            defaultValue: "Generate a deck to start tracking your memory analytics.",
          })}
        />
      </div>
    );
  }
  return (
    <div className="glass-panel rounded-2xl p-6">
      <StageHeader
        kicker={t("flashcards:lab.memoryKicker", { defaultValue: "memory lab" })}
        kickerTone="text-violet-300"
        title={t("flashcards:lab.memoryTitle", { defaultValue: "Your Memory Analytics" })}
        lede={t("flashcards:lab.memoryLede", {
          defaultValue: "Real data from every card you've studied — no vanity metrics.",
        })}
      />
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            { label: t("flashcards:lab.statStudied", { defaultValue: "Cards studied" }), value: stats.studied, icon: Layers, tone: "text-amber-300" },
            { label: t("flashcards:lab.statMastered", { defaultValue: "Mastered" }), value: stats.mastered, icon: Check, tone: "text-emerald-300" },
            { label: t("flashcards:lab.statLearning", { defaultValue: "Learning" }), value: stats.learning, icon: Brain, tone: "text-teal-300" },
            { label: t("flashcards:lab.statWeak", { defaultValue: "Weak" }), value: stats.weak, icon: AlertTriangle, tone: "text-rose-300" },
          ] as const
        ).map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-4 text-center">
            <s.icon className={cn("mx-auto size-5", s.tone)} aria-hidden />
            <p className={cn("mt-1 type-h2 font-extrabold", s.tone)}>{s.value}</p>
            <p className="type-caption text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <MetricBar label={t("flashcards:lab.metricRetention", { defaultValue: "Retention" })} value={stats.retention} tone="bg-violet-400" />
        <MetricBar label={t("flashcards:lab.metricAccuracy", { defaultValue: "Accuracy" })} value={stats.accuracy} tone="bg-emerald-400" />
        <MetricBar label={t("flashcards:lab.metricConsistency", { defaultValue: "7-day consistency" })} value={stats.consistency} tone="bg-amber-400" />
      </div>
      {stats.dueCards > 0 ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-teal-400/20 bg-teal-400/[0.06] px-4 py-3">
          <Clock className="size-4 shrink-0 text-teal-300" aria-hidden />
          <p className="type-caption text-teal-200">
            <span className="font-bold">{stats.dueCards}</span>{" "}
            {t("flashcards:lab.dueBanner", {
              defaultValue: "{{count}} cards due for review — spaced repetition says it's time.",
              count: stats.dueCards,
            })}
          </p>
        </div>
      ) : null}
    </div>
  );
}

// ── Weakness Hunter View ────────────────────────────────────────────────

function WeaknessHunterView({ onAttack }: { onAttack: () => void }) {
  const { t } = useTranslation("flashcards");
  const weaknesses = useQuery(api.flashcards.getWeaknessReport);
  if (!weaknesses) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (weaknesses.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-6">
        <StageHeader
          kicker={t("flashcards:lab.weaknessKicker", { defaultValue: "weakness hunter" })}
          kickerTone="text-rose-300"
          title={t("flashcards:lab.weaknessTitle", { defaultValue: "Your Weakest Topics" })}
          lede={t("flashcards:lab.weaknessEmpty", {
            defaultValue:
              "Study some cards first — we'll track which topics you struggle with and surface them here.",
          })}
        />
      </div>
    );
  }
  return (
    <div className="glass-panel rounded-2xl p-6">
      <StageHeader
        kicker={t("flashcards:lab.weaknessKicker", { defaultValue: "weakness hunter" })}
        kickerTone="text-rose-300"
        title={t("flashcards:lab.weaknessTitle", { defaultValue: "Your Weakest Topics" })}
        lede={t("flashcards:lab.weaknessLede", {
          defaultValue: "Auto-detected from your review history. Attack them head-on.",
        })}
      />
      <div className="mt-5 flex flex-col gap-2">
        {weaknesses.slice(0, 8).map((w: WeaknessRow, i) => (
          <motion.div
            key={w.deckId}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: Math.min(i * 0.06, 0.3), duration: 0.3 }}
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
          >
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold",
                w.weakness >= 60
                  ? "bg-rose-400/10 text-rose-300"
                  : w.weakness >= 40
                    ? "bg-amber-400/10 text-amber-300"
                    : "bg-emerald-400/10 text-emerald-300",
              )}
            >
              {w.weakness}%
            </span>
            <div className="min-w-0 flex-1">
              <p className="type-body truncate font-semibold">{w.title}</p>
              <p className="type-caption text-muted-foreground">
                {w.masteredCount}/{w.cardCount} {t("flashcards:lab.masteredUnit", { defaultValue: "mastered" })}
              </p>
            </div>
            <div className="hidden h-2 w-32 shrink-0 overflow-hidden rounded-full bg-muted sm:block">
              <motion.div
                className={cn(
                  "h-full rounded-full",
                  w.weakness >= 60 ? "bg-rose-400" : w.weakness >= 40 ? "bg-amber-400" : "bg-emerald-400",
                )}
                initial={{ width: 0 }}
                animate={{ width: `${w.weakness}%` }}
                transition={{ duration: 0.6, delay: Math.min(i * 0.06, 0.3) }}
              />
            </div>
          </motion.div>
        ))}
      </div>
      <Button
        className="interactive-press mt-5 w-full rounded-xl bg-rose-500/90 text-white hover:bg-rose-600"
        onClick={onAttack}
      >
        <Skull className="size-4" aria-hidden /> {t("flashcards:lab.attackWeak", { defaultValue: "Attack Weak Areas" })}
      </Button>
    </div>
  );
}

// ── Exam Attack Mode ────────────────────────────────────────────────────

function ExamAttackView({ decks }: { decks: DeckRow[] | undefined }) {
  const { t } = useTranslation("flashcards");
  const [selectedDeck, setSelectedDeck] = useState<DeckRow | null>(null);
  const cards = useQuery(
    api.flashcards.getDeckCards,
    selectedDeck ? { deckId: selectedDeck._id } : "skip",
  );
  const submitReview = useMutation(api.flashcards.submitCardReview);
  const reduced = usePrefersReducedMotion();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [active, setActive] = useState(false);

  // 60s round timer — effect with proper cleanup (the old page leaked the
  // interval through a useMemo; the behavior is unchanged, the plumbing is
  // now correct).
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setTimeLeft((tl) => {
        if (tl <= 1) {
          setActive(false);
          return 0;
        }
        return tl - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  if (!selectedDeck) {
    return (
      <div className="glass-panel rounded-2xl p-6">
        <StageHeader
          kicker={t("flashcards:lab.attackKicker", { defaultValue: "exam attack" })}
          title={`⚔️ ${t("flashcards:lab.attackTitle", { defaultValue: "Exam Attack Mode" })}`}
          lede={t("flashcards:lab.attackLede", {
            defaultValue: "60 seconds. No hints. Only the hard stuff. How many can you nail?",
          })}
        />
        <div className="mt-5 flex flex-col gap-2">
          {decks === undefined ? (
            <div className="flex h-24 items-center justify-center">
              <Spinner />
            </div>
          ) : decks.length === 0 ? (
            <p className="type-body py-6 text-center text-muted-foreground">
              {t("flashcards:noDecks", { defaultValue: "No decks yet. Create one from any textbook or tutor conversation." })}
            </p>
          ) : (
            decks.map((deck) => (
              <DeckPickerRow
                key={deck._id}
                deck={deck}
                tone="gold"
                onClick={() => {
                  setSelectedDeck(deck);
                  setCurrentIndex(0);
                  setFlipped(false);
                  setScore(0);
                  setTimeLeft(60);
                  setActive(true);
                }}
              />
            ))
          )}
        </div>
      </div>
    );
  }

  const currentCard = cards?.[currentIndex];

  // Round complete
  if (!active || !currentCard) {
    return (
      <SessionComplete
        icon={<Trophy className="size-8" aria-hidden />}
        title={t("flashcards:lab.attackComplete", { defaultValue: "Exam Attack Complete!" })}
        body={
          <>
            <span className="font-bold text-amber-300">{score}</span>{" "}
            {t("flashcards:lab.attackScoreLine", {
              defaultValue: "correct out of {{count}} cards.",
              count: currentIndex,
            })}
          </>
        }
        actions={
          <>
            <Button variant="outline" className="rounded-xl bg-card" onClick={() => setSelectedDeck(null)}>
              {t("flashcards:lab.backToDecks", { defaultValue: "Back to decks" })}
            </Button>
            <Button
              className="rounded-xl"
              onClick={() => {
                setActive(true);
                setTimeLeft(60);
                setCurrentIndex(0);
                setScore(0);
                setFlipped(false);
              }}
            >
              <RotateCcw className="size-4" aria-hidden /> {t("flashcards:lab.tryAgain", { defaultValue: "Try again" })}
            </Button>
          </>
        }
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col">
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setSelectedDeck(null)}
          className="interactive-press type-caption flex cursor-pointer items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden /> {t("flashcards:lab.exit", { defaultValue: "Exit" })}
        </button>
        <div className="flex items-center gap-4">
          <span className="type-mono text-sm font-bold text-amber-300">
            {t("flashcards:lab.score", { defaultValue: "Score: {{count}}", count: score })}
          </span>
          <span className={cn("type-mono text-sm font-bold", timeLeft <= 10 ? "text-rose-300" : "text-muted-foreground")}>
            ⏱ {timeLeft}s
          </span>
        </div>
      </div>

      {/* Timer bar */}
      <div className="mb-4 h-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all", timeLeft <= 10 ? "bg-rose-400" : "bg-amber-400")}
          style={{ width: `${(timeLeft / 60) * 100}%` }}
        />
      </div>

      <FlipCard
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        frontLabel={`⚔️ ${t("flashcards:lab.attackKicker", { defaultValue: "exam attack" }).toUpperCase()}`}
        front={currentCard.front}
        back={currentCard.back}
        frontHint={t("flashcards:lab.tapToFlip", { defaultValue: "tap to flip" })}
        duration={reduced ? 0 : 400}
      />

      {flipped ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={async () => {
              setScore((s) => s + 1);
              try {
                await submitReview({ cardId: currentCard._id, result: "got_it" });
              } catch {
                /* keep the round moving */
              }
              setFlipped(false);
              setCurrentIndex((i) => i + 1);
            }}
            className="interactive-press flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-5 py-2.5 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-400/20"
          >
            <Check className="size-4" aria-hidden /> {t("flashcards:gotIt", { defaultValue: "Got it" })}
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await submitReview({ cardId: currentCard._id, result: "forgot" });
              } catch {
                /* keep the round moving */
              }
              setFlipped(false);
              setCurrentIndex((i) => i + 1);
            }}
            className="interactive-press flex cursor-pointer items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 px-5 py-2.5 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-400/20"
          >
            <Skull className="size-4" aria-hidden /> {t("flashcards:lab.forgot", { defaultValue: "I forgot" })}
          </button>
        </motion.div>
      ) : null}
    </div>
  );
}

// ── Daily Mission View ──────────────────────────────────────────────────

function DailyMissionView({ decks }: { decks: DeckRow[] | undefined }) {
  const { t } = useTranslation("flashcards");
  const [started, setStarted] = useState(false);
  const [progress, setProgress] = useState(0);

  // Mission: 20 cards — 12 review, 5 weak, 3 challenge (same as old page).
  const missionCards = 20;
  const missionComplete = progress >= missionCards;

  if (missionComplete) {
    return (
      <SessionComplete
        tone="emerald"
        icon={<Flame className="size-8" aria-hidden />}
        title={`🔥 20/20 ${t("flashcards:lab.missionDone", { defaultValue: "COMPLETE" })}`}
        body={t("flashcards:lab.missionReward", { defaultValue: "Memory strengthened: +8% · +200 XP earned!" })}
        actions={
          <Button
            className="mt-0 rounded-xl"
            onClick={() => {
              setProgress(0);
              setStarted(false);
            }}
          >
            {t("flashcards:lab.backToDecks", { defaultValue: "Back to decks" })}
          </Button>
        }
      />
    );
  }

  return (
    <div className="glass-panel rounded-2xl p-6">
      <StageHeader
        kicker={t("flashcards:lab.missionKicker", { defaultValue: "daily mission" })}
        kickerTone="text-emerald-300"
        title={`🔥 ${t("flashcards:lab.missionTitle", { defaultValue: "Today's Mission" })}`}
        lede={t("flashcards:lab.missionLede", {
          defaultValue: "20 cards to strengthen your memory. Resets daily.",
        })}
      />
      <div className="mt-5 grid grid-cols-3 gap-3">
        {(
          [
            { emoji: "🟢", label: t("flashcards:lab.missionReview", { defaultValue: "Review" }), count: 12, chip: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
            { emoji: "🟡", label: t("flashcards:lab.missionWeak", { defaultValue: "Weak" }), count: 5, chip: "border-amber-400/30 bg-amber-400/10 text-amber-300" },
            { emoji: "🔴", label: t("flashcards:lab.missionChallenge", { defaultValue: "Challenge" }), count: 3, chip: "border-rose-400/30 bg-rose-400/10 text-rose-300" },
          ] as const
        ).map((m) => (
          <div key={m.label} className={cn("flex flex-col items-center rounded-xl border p-4 text-center", m.chip)}>
            <span className="text-2xl" aria-hidden>
              {m.emoji}
            </span>
            <p className="mt-1 text-lg font-extrabold">{m.count}</p>
            <p className="type-caption uppercase tracking-wider">{m.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-5">
        <div className="type-caption mb-1 flex items-center justify-between text-muted-foreground">
          <span>{t("flashcards:lab.progress", { defaultValue: "Progress" })}</span>
          <span className="font-bold">
            {progress}/{missionCards}
          </span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-muted">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-400"
            initial={{ width: 0 }}
            animate={{ width: `${(progress / missionCards) * 100}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>
      </div>
      {!started ? (
        <Button
          className="interactive-press mt-5 w-full rounded-xl bg-emerald-500 text-white hover:bg-emerald-600"
          onClick={() => setStarted(true)}
        >
          <Flame className="size-4" aria-hidden /> {t("flashcards:lab.startMission", { defaultValue: "Start Mission" })}
        </Button>
      ) : (
        <div className="mt-5 flex flex-col gap-2">
          {decks?.slice(0, 3).map((deck) => (
            <DeckPickerRow
              key={deck._id}
              deck={deck}
              tone="emerald"
              onClick={() => setProgress((p) => Math.min(p + 5, missionCards))}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Cram Mode View ──────────────────────────────────────────────────────

function CramModeView({ decks }: { decks: DeckRow[] | undefined }) {
  const { t } = useTranslation("flashcards");
  const [selectedDeck, setSelectedDeck] = useState<DeckRow | null>(null);
  const cards = useQuery(
    api.flashcards.getDeckCards,
    selectedDeck ? { deckId: selectedDeck._id } : "skip",
  );
  const submitReview = useMutation(api.flashcards.submitCardReview);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [crammed, setCrammed] = useState(0);

  // Weakest first — lowest memoryStrength leads the session.
  const sortedCards = useMemo(() => {
    if (!cards) return [] as CardRow[];
    return [...cards].sort((a, b) => (a.memoryStrength ?? 0.5) - (b.memoryStrength ?? 0.5));
  }, [cards]);

  if (!selectedDeck) {
    return (
      <div className="glass-panel rounded-2xl p-6">
        <StageHeader
          kicker={t("flashcards:lab.cramKicker", { defaultValue: "cram mode" })}
          kickerTone="text-rose-300"
          title={`🚨 ${t("flashcards:lab.cramTitle", { defaultValue: "5 Minutes Before Exam" })}`}
          lede={t("flashcards:lab.cramLede", {
            defaultValue: "Rapid-fire session on your weakest concepts. Highest-value cards first.",
          })}
        />
        <div className="mt-5 flex flex-col gap-2">
          {decks === undefined ? (
            <div className="flex h-24 items-center justify-center">
              <Spinner />
            </div>
          ) : decks.length === 0 ? (
            <p className="type-body py-6 text-center text-muted-foreground">
              {t("flashcards:noDecks", { defaultValue: "No decks yet. Create one from any textbook or tutor conversation." })}
            </p>
          ) : (
            decks.map((deck) => (
              <DeckPickerRow
                key={deck._id}
                deck={deck}
                tone="rose"
                caption={`${deck.cardCount} ${t("flashcards:lab.cardsUnit", { defaultValue: "cards" })} · ${t("flashcards:lab.weakestFirst", { defaultValue: "weakest first" })}`}
                onClick={() => {
                  setSelectedDeck(deck);
                  setCurrentIndex(0);
                  setFlipped(false);
                  setCrammed(0);
                }}
              />
            ))
          )}
        </div>
      </div>
    );
  }

  const currentCard = sortedCards[currentIndex];

  if (!currentCard) {
    return (
      <SessionComplete
        tone="rose"
        icon={<Zap className="size-8" aria-hidden />}
        title={t("flashcards:lab.cramDone", { defaultValue: "Cram Session Done!" })}
        body={
          <>
            {t("flashcards:lab.cramCount", {
              defaultValue: "You crammed through {{count}} cards.",
              count: crammed,
            })}{" "}
            <span className="font-bold text-rose-300" />
          </>
        }
        actions={
          <Button className="rounded-xl" onClick={() => setSelectedDeck(null)}>
            {t("flashcards:lab.back", { defaultValue: "Back" })}
          </Button>
        }
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col">
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setSelectedDeck(null)}
          className="interactive-press type-caption flex cursor-pointer items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden /> {t("flashcards:lab.exit", { defaultValue: "Exit" })}
        </button>
        <span className="type-mono text-sm font-bold text-rose-300">
          🚨 CRAM · {crammed} {t("flashcards:lab.crammedUnit", { defaultValue: "crammed" })}
        </span>
      </div>

      <FlipCard
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        frontLabel={`🚨 ${t("flashcards:lab.cramKicker", { defaultValue: "cram mode" }).toUpperCase()}`}
        front={currentCard.front}
        back={currentCard.back}
        frontHint={t("flashcards:lab.tapToFlipFast", { defaultValue: "tap to flip · be fast!" })}
        duration={320}
      />

      {flipped ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={async () => {
              try {
                await submitReview({ cardId: currentCard._id, result: "got_it" });
              } catch {
                /* keep cramming */
              }
              setCrammed((c) => c + 1);
              setFlipped(false);
              setCurrentIndex((i) => i + 1);
            }}
            className="interactive-press flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-5 py-2.5 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-400/20"
          >
            <Check className="size-4" aria-hidden /> {t("flashcards:gotIt", { defaultValue: "Got it" })}
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await submitReview({ cardId: currentCard._id, result: "forgot" });
              } catch {
                /* keep cramming */
              }
              setFlipped(false);
              setCurrentIndex((i) => i + 1);
            }}
            className="interactive-press flex cursor-pointer items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 px-5 py-2.5 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-400/20"
          >
            <RotateCcw className="size-4" aria-hidden /> {t("flashcards:lab.reviewAgain", { defaultValue: "Review again" })}
          </button>
        </motion.div>
      ) : null}
    </div>
  );
}

// ── Quality Check View ──────────────────────────────────────────────────

type QualityReport = {
  totalCards: number;
  duplicates: Array<{ cardA: string; cardB: string; reason: string }>;
  vague: Array<{ cardId: string; front: string; issue: string }>;
  tooEasy: Array<{ cardId: string; front: string; issue: string }>;
  qualityScore: number;
};

function QualityCheckView({ decks }: { decks: DeckRow[] | undefined }) {
  const { t } = useTranslation("flashcards");
  const checkQuality = useAction(api.flashcards.checkDeckQuality);
  const [selectedDeck, setSelectedDeck] = useState<DeckRow | null>(null);
  const [checking, setChecking] = useState(false);
  const [report, setReport] = useState<QualityReport | null>(null);

  const handleCheck = async (deck: DeckRow) => {
    setSelectedDeck(deck);
    setChecking(true);
    setReport(null);
    try {
      const result = (await checkQuality({ deckId: deck._id } as never)) as QualityReport;
      setReport(result);
    } catch {
      toast.error(t("flashcards:lab.qualityFail", { defaultValue: "Could not check deck quality." }));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-6">
      <StageHeader
        kicker={t("flashcards:lab.qualityKicker", { defaultValue: "quality check" })}
        kickerTone="text-teal-300"
        title={t("flashcards:lab.qualityTitle", { defaultValue: "AI Card Quality Control" })}
        lede={t("flashcards:lab.qualityLede", {
          defaultValue: "Detect duplicates, vague questions, and poorly-written cards.",
        })}
      />
      {!selectedDeck ? (
        <div className="mt-5 flex flex-col gap-2">
          {decks?.map((deck) => (
            <DeckPickerRow
              key={deck._id}
              deck={deck}
              tone="teal"
              onClick={() => void handleCheck(deck)}
            />
          ))}
        </div>
      ) : null}
      {checking ? (
        <div className="flex h-40 items-center justify-center">
          <Spinner tone="border-teal-400/30 border-t-teal-400" />
        </div>
      ) : null}
      {report && !checking ? (
        <div className="mt-5 flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <div
              className={cn(
                "flex size-16 items-center justify-center rounded-2xl text-2xl font-extrabold",
                report.qualityScore >= 80
                  ? "bg-emerald-400/10 text-emerald-300"
                  : report.qualityScore >= 50
                    ? "bg-amber-400/10 text-amber-300"
                    : "bg-rose-400/10 text-rose-300",
              )}
            >
              {report.qualityScore}%
            </div>
            <div>
              <p className="type-body font-bold">{t("flashcards:lab.qualityScore", { defaultValue: "Deck Quality Score" })}</p>
              <p className="type-caption text-muted-foreground">
                {t("flashcards:lab.qualityAnalyzed", {
                  defaultValue: "{{count}} cards analyzed",
                  count: report.totalCards,
                })}
              </p>
            </div>
          </div>
          {report.duplicates.length > 0 ? (
            <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.04] p-3">
              <p className="type-caption font-bold text-rose-300">
                {t("flashcards:lab.duplicates", { defaultValue: "Duplicates: {{count}}", count: report.duplicates.length })}
              </p>
              {report.duplicates.slice(0, 3).map((d, i) => (
                <p key={i} className="type-caption mt-1 text-muted-foreground">
                  {d.reason}
                </p>
              ))}
            </div>
          ) : null}
          {report.vague.length > 0 ? (
            <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-3">
              <p className="type-caption font-bold text-amber-300">
                {t("flashcards:lab.vague", { defaultValue: "Vague questions: {{count}}", count: report.vague.length })}
              </p>
              {report.vague.slice(0, 3).map((v, i) => (
                <p key={i} className="type-caption mt-1 text-muted-foreground">
                  “{v.front}” — {v.issue}
                </p>
              ))}
            </div>
          ) : null}
          {report.tooEasy.length > 0 ? (
            <div className="rounded-xl border border-teal-400/20 bg-teal-400/[0.04] p-3">
              <p className="type-caption font-bold text-teal-300">
                {t("flashcards:lab.tooEasy", { defaultValue: "Too easy: {{count}}", count: report.tooEasy.length })}
              </p>
              {report.tooEasy.slice(0, 3).map((te, i) => (
                <p key={i} className="type-caption mt-1 text-muted-foreground">
                  “{te.front}” — {te.issue}
                </p>
              ))}
            </div>
          ) : null}
          {report.duplicates.length === 0 && report.vague.length === 0 && report.tooEasy.length === 0 ? (
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.04] p-3 text-center">
              <Check className="mx-auto size-5 text-emerald-300" aria-hidden />
              <p className="type-body mt-1 font-semibold text-emerald-300">
                {t("flashcards:lab.qualityClean", { defaultValue: "All cards pass quality checks. Excellent deck!" })}
              </p>
            </div>
          ) : null}
          <Button
            variant="outline"
            className="rounded-xl bg-card"
            onClick={() => {
              setSelectedDeck(null);
              setReport(null);
            }}
          >
            {t("flashcards:lab.checkAnother", { defaultValue: "Check another deck" })}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ── Achievements View ───────────────────────────────────────────────────

const FLASHCARD_ACHIEVEMENTS = [
  { id: "first_100", icon: Flame, label: "First 100 Cards", desc: "Study 100 flashcards", tone: "text-amber-300", bg: "bg-amber-400/10", threshold: 100 },
  { id: "memory_machine", icon: Brain, label: "Memory Machine", desc: "Master 1,000 cards", tone: "text-violet-300", bg: "bg-violet-400/10", threshold: 1000 },
  { id: "streak_7", icon: Zap, label: "7-Day Recall Streak", desc: "Study 7 days in a row", tone: "text-emerald-300", bg: "bg-emerald-400/10", threshold: 7 },
  { id: "perfect_deck", icon: Shield, label: "Perfect Deck", desc: "100% mastery on a deck", tone: "text-teal-300", bg: "bg-teal-400/10", threshold: 1 },
  { id: "subject_master", icon: Crown, label: "Subject Master", desc: "500 mastered cards in one subject", tone: "text-amber-300", bg: "bg-amber-400/10", threshold: 500 },
  { id: "cram_champion", icon: Trophy, label: "Cram Champion", desc: "Complete a cram session", tone: "text-rose-300", bg: "bg-rose-400/10", threshold: 1 },
] as const;

function AchievementsView({ stats }: { stats: MemoryStats | null }) {
  const { t } = useTranslation("flashcards");
  if (!stats) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (stats.totalCards === 0) {
    return (
      <div className="glass-panel rounded-2xl p-6">
        <StageHeader
          kicker={t("flashcards:lab.achievementsKicker", { defaultValue: "achievements" })}
          title={t("flashcards:lab.achievementsTitle", { defaultValue: "Deck Achievements" })}
          lede={t("flashcards:lab.achievementsEmpty", {
            defaultValue: "Generate a deck and start studying to unlock achievements.",
          })}
        />
      </div>
    );
  }

  const totalStudied = stats.studied;
  return (
    <div className="glass-panel rounded-2xl p-6">
      <StageHeader
        kicker={t("flashcards:lab.achievementsKicker", { defaultValue: "achievements" })}
        title={t("flashcards:lab.achievementsTitle", { defaultValue: "Deck Achievements" })}
        lede={t("flashcards:lab.achievementsLede", {
          defaultValue: "Earned through real study — cards studied, mastery, and consistency.",
        })}
      />
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FLASHCARD_ACHIEVEMENTS.map((ach) => {
          const earned =
            ach.id === "first_100"
              ? totalStudied >= 100
              : ach.id === "memory_machine"
                ? stats.mastered >= 1000
                : ach.id === "streak_7"
                  ? stats.consistency >= 100
                  : ach.id === "perfect_deck"
                    ? stats.mastered > 0 && stats.mastered === stats.totalCards
                    : ach.id === "subject_master"
                      ? stats.mastered >= 500
                      : false;
          const progress =
            ach.id === "first_100"
              ? Math.min(totalStudied / 100, 1)
              : ach.id === "memory_machine"
                ? Math.min(stats.mastered / 1000, 1)
                : ach.id === "streak_7"
                  ? Math.min(stats.consistency / 100, 1)
                  : earned
                    ? 1
                    : 0;
          return (
            <motion.div
              key={ach.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "rounded-xl border p-4 transition-opacity",
                earned ? cn("border-border bg-card", ach.bg) : "border-border/60 bg-card/60 opacity-60",
              )}
            >
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    "flex size-10 items-center justify-center rounded-xl",
                    earned ? ach.bg : "bg-muted text-muted-foreground",
                  )}
                >
                  <ach.icon className={cn("size-5", earned ? ach.tone : "")} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <p className={cn("type-body truncate font-bold", earned ? ach.tone : "text-muted-foreground")}>{ach.label}</p>
                  <p className="type-caption truncate text-muted-foreground">{ach.desc}</p>
                </div>
                {earned ? <Check className="size-4 shrink-0 text-emerald-300" aria-hidden /> : null}
              </div>
              {!earned && progress > 0 ? (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn("h-full rounded-full", ach.tone.replace("text-", "bg-"))}
                    style={{ width: `${progress * 100}%` }}
                  />
                </div>
              ) : null}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ── Battles View (competitive mode — coming soon, honest) ───────────────

function BattlesView() {
  const { t } = useTranslation("flashcards");
  return (
    <div className="glass-panel rounded-2xl p-6">
      <StageHeader
        kicker={t("flashcards:lab.battlesKicker", { defaultValue: "flashcard battles" })}
        kickerTone="text-violet-300"
        title={`⚔️ ${t("flashcards:lab.battlesTitle", { defaultValue: "Flashcard Duels" })}`}
        lede={t("flashcards:lab.battlesLede", {
          defaultValue: "Challenge a classmate — same questions, head-to-head. Winner gets +100 XP.",
        })}
      />
      <div className="mt-6 rounded-2xl border border-violet-400/20 bg-violet-400/[0.04] p-6 text-center">
        <Swords className="mx-auto size-10 text-violet-300" aria-hidden />
        <h3 className="type-h3 mt-3">{t("flashcards:lab.comingSoon", { defaultValue: "Coming Soon" })}</h3>
        <p className="type-body mt-1 max-w-sm text-muted-foreground">
          {t("flashcards:lab.battlesBody", {
            defaultValue:
              "Flashcard Battles require real-time multiplayer infrastructure. We're working on it — for now, challenge yourself with Exam Attack Mode and Cram Mode!",
          })}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {(
            [
              { label: t("flashcards:lab.battlesTag1", { defaultValue: "Same questions" }), chip: "border-amber-400/20 bg-amber-400/[0.04] text-amber-300" },
              { label: t("flashcards:lab.battlesTag2", { defaultValue: "Real-time scoring" }), chip: "border-emerald-400/20 bg-emerald-400/[0.04] text-emerald-300" },
              { label: t("flashcards:lab.battlesTag3", { defaultValue: "+100 XP winner" }), chip: "border-violet-400/20 bg-violet-400/[0.04] text-violet-300" },
            ] as const
          ).map((tag) => (
            <span key={tag.label} className={cn("rounded-lg border px-3 py-1.5 text-xs font-semibold", tag.chip)}>
              {tag.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
