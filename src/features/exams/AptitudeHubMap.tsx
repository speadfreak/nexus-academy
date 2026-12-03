// ═══════════════════════════════════════════════════════════════════════
// AptitudeHubMap — /aptitude-hub (Wave 3 rebuild)
//
// Deep Aptitude (SAT) practice hub, rebuilt in the MERIDIAN identity:
// the brain-map visualization keeps its logic and interactions verbatim
// (two clusters, prerequisite edges, mastery-tiered nodes, click to
// practice) while the chrome — hero, panels, cards, legend — restyles
// to the token layer (PageHeader / SectionCard / glass, designed light +
// dark).
//
// BACKEND CONTRACT (preserved exactly, docs/REBUILD_INVENTORY.md §2):
//   aptitude.getSkillMap            → { nodes, mastery, readiness,
//                                      weakestNodes, practicedNodeCount }
//   aptitude.seedSkillNodes         mutation, {} (idempotent, one-shot)
//   aptitude.getTodaysWarmup        → warmup | null
//   aptitude.submitWarmupAnswer     mutation { nodeSlug, answer }
//   aptitudeActions.ensureTodaysWarmup        action {} (one-shot)
//   aptitudeActions.generateNodePractice      action { nodeSlug,
//                                      questionCount } → { difficulty,
//                                      questions }
//   aptitudeActions.submitNodePracticeResult  action { nodeSlug,
//                                      difficulty, answers,
//                                      correctQuestions } → mastery delta
//   aptitudeActions.generateFullAptitudeMock  action {} → navigate
//                                      /aptitude-hub/mock/{mockId}
//   aptitudeActions.generateAptitudeVocabDeck action {} → { cardCount }
//
// profile comes from useAppBootstrap() (the shell's single profile
// subscription) — no second profile.getProfile subscription. Every
// gating path (practice, mock, vocab) keeps the anonymous-user
// AuthRequiredPrompt contract.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAppBootstrap } from "@/components/AppBootstrap";
import type { Id } from "@/convex/_generated/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronRight,
  Flame,
  Gauge,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { AuthRequiredPrompt } from "@/components/AuthRequiredPrompt";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AiText } from "@/components/math";
import type { QuizQuestion } from "@/convex/quizzes";
import { PageHeader, SectionCard, SkeletonLine } from "@/components/ds/app";
import { StatRing } from "@/components/ds";

// ── Types (mirror the backend return shapes) ────────────────────────────

type SkillNodeCategory = "verbal" | "quantitative";

interface SkillNode {
  _id: Id<"aptitudeSkillNodes">;
  slug: string;
  category: SkillNodeCategory;
  name: string;
  description: string;
  prerequisiteSlugs: string[];
}

interface MasteryEntry {
  nodeSlug: string;
  masteryScore: number;
  questionsAttempted: number;
  correctCount: number;
  lastPracticedAt: number | null;
}

interface SkillMapData {
  nodes: SkillNode[];
  mastery: MasteryEntry[];
  readiness: number;
  weakestNodes: Array<{
    slug: string;
    name: string;
    category: string;
    masteryScore: number;
    questionsAttempted: number;
  }>;
  practicedNodeCount: number;
}

/* ── Brain Map ───────────────────────────────────────────────────────────
   Hand-built SVG node graph — no external graph library for 10 nodes.
   Two clusters (Verbal left, Quantitative right) in vertical columns;
   edges drawn from prerequisites to dependents. The positioning, edge
   and interaction logic is preserved verbatim from the original page;
   only the visual encoding restyles to MERIDIAN tokens:

     0 (unpracticed)  — muted card fill, hairline border, no glow
     1–30 developing — faint gold wash
     31–70 progressing — medium gold wash + soft glow
     71–100 mastered — bright gold, outer dashed ring, glow            ── */

interface PositionedNode extends SkillNode {
  x: number;
  y: number;
  masteryScore: number;
  questionsAttempted: number;
}

function masteryTier(score: number): {
  nodeCls: string;
  scoreCls: string;
  label: string;
  glow: string | undefined;
  labelCls: string;
} {
  if (score === 0) {
    return {
      nodeCls: "fill-card stroke-border",
      scoreCls: "fill-muted-foreground",
      label: "unpracticed",
      glow: undefined,
      labelCls: "fill-muted-foreground/60",
    };
  }
  if (score < 31) {
    return {
      nodeCls: "fill-amber-400/[0.08] stroke-amber-500/40 dark:stroke-amber-400/40",
      scoreCls: "fill-amber-700 dark:fill-amber-300",
      label: "developing",
      glow: undefined,
      labelCls: "fill-amber-700/70 dark:fill-amber-300/60",
    };
  }
  if (score < 71) {
    return {
      nodeCls: "fill-amber-400/[0.16] stroke-amber-500/70 dark:stroke-amber-400/60",
      scoreCls: "fill-amber-700 dark:fill-amber-300",
      label: "progressing",
      glow: "drop-shadow(0 0 7px rgba(230,167,46,0.28))",
      labelCls: "fill-amber-700/80 dark:fill-amber-300/70",
    };
  }
  return {
    nodeCls: "fill-amber-400/25 stroke-amber-600 dark:stroke-amber-300",
    scoreCls: "fill-amber-700 dark:fill-amber-200",
    label: "mastered",
    glow: "drop-shadow(0 0 10px rgba(230,167,46,0.5))",
    labelCls: "fill-amber-700/90 dark:fill-amber-200/80",
  };
}

function BrainMap({
  nodes,
  masteryBySlug,
  selectedSlug,
  onSelect,
}: {
  nodes: SkillNode[];
  masteryBySlug: Map<string, MasteryEntry>;
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
}) {
  const { t } = useTranslation("aptitude");

  // Position nodes in two clusters. Verbal on the left, Quantitative on
  // the right. Within each cluster, arrange in a vertical column.
  const positioned: PositionedNode[] = useMemo(() => {
    const verbal = nodes.filter((n) => n.category === "verbal");
    const quant = nodes.filter((n) => n.category === "quantitative");
    const result: PositionedNode[] = [];

    const positionCluster = (clusterNodes: SkillNode[], centerX: number) => {
      const startY = 80;
      const gapY = 110;
      clusterNodes.forEach((node, i) => {
        const m = masteryBySlug.get(node.slug);
        result.push({
          ...node,
          x: centerX,
          y: startY + i * gapY,
          masteryScore: m?.masteryScore ?? 0,
          questionsAttempted: m?.questionsAttempted ?? 0,
        });
      });
    };

    positionCluster(verbal, 180);
    positionCluster(quant, 520);
    return result;
  }, [nodes, masteryBySlug]);

  const nodeBySlug = useMemo(
    () => new Map(positioned.map((n) => [n.slug, n])),
    [positioned],
  );

  // Draw edges from prerequisites to their dependents.
  const edges = useMemo(() => {
    const edgeList: Array<{ from: PositionedNode; to: PositionedNode }> = [];
    for (const node of positioned) {
      if (node.prerequisiteSlugs) {
        for (const preSlug of node.prerequisiteSlugs) {
          const pre = nodeBySlug.get(preSlug);
          if (pre) {
            edgeList.push({ from: pre, to: node });
          }
        }
      }
    }
    return edgeList;
  }, [positioned, nodeBySlug]);

  return (
    <div className="relative overflow-x-auto">
      <svg
        viewBox="0 0 700 630"
        className="mx-auto w-full min-w-[600px]"
        style={{ maxHeight: "630px" }}
        role="group"
        aria-label={t("brainMap", { defaultValue: "Your brain map" })}
      >
        {/* Cluster labels — mono eyebrow style */}
        <text
          x="180"
          y="40"
          textAnchor="middle"
          className="fill-amber-700 dark:fill-amber-300 font-mono text-[12px] font-bold uppercase"
          style={{ letterSpacing: "0.18em" }}
        >
          {t("clusterVerbal", { defaultValue: "Verbal" })}
        </text>
        <text
          x="520"
          y="40"
          textAnchor="middle"
          className="fill-teal-700 dark:fill-teal-300 font-mono text-[12px] font-bold uppercase"
          style={{ letterSpacing: "0.18em" }}
        >
          {t("clusterQuant", { defaultValue: "Quantitative" })}
        </text>

        {/* Edges (prerequisite connections) */}
        {edges.map((edge, i) => {
          const dx = edge.to.x - edge.from.x;
          const dy = edge.to.y - edge.from.y;
          const midX = (edge.from.x + edge.to.x) / 2;
          const midY = (edge.from.y + edge.to.y) / 2;
          // Curved path for visual elegance.
          const curveOffset = Math.abs(dx) > 50 ? 30 : 0;
          const path = `M ${edge.from.x} ${edge.from.y} Q ${midX} ${midY - curveOffset} ${edge.to.x} ${edge.to.y}`;
          return (
            <path
              key={i}
              d={path}
              fill="none"
              className="stroke-border"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
          );
        })}

        {/* Nodes */}
        {positioned.map((node) => {
          const tier = masteryTier(node.masteryScore);
          const isSelected = selectedSlug === node.slug;
          const radius = node.masteryScore >= 71 ? 34 : node.masteryScore >= 31 ? 30 : 26;
          return (
            <g
              key={node.slug}
              className="cursor-pointer"
              onClick={() => onSelect(node.slug)}
              style={tier.glow ? { filter: tier.glow } : undefined}
            >
              {/* Outer dashed ring for mastered nodes */}
              {node.masteryScore >= 71 && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={radius + 6}
                  fill="none"
                  className="stroke-amber-500/40 dark:stroke-amber-400/40"
                  strokeWidth={2}
                  strokeDasharray="3 3"
                />
              )}
              {/* Main node circle */}
              <circle
                cx={node.x}
                cy={node.y}
                r={radius}
                className={tier.nodeCls}
                stroke={isSelected ? "var(--primary)" : undefined}
                strokeWidth={isSelected ? 3 : 2}
              />
              {/* Mastery score in the center */}
              <text
                x={node.x}
                y={node.y - 2}
                textAnchor="middle"
                className={cn("font-mono font-bold tabular-nums", tier.scoreCls)}
                style={{ fontSize: node.masteryScore >= 71 ? "20px" : "16px" }}
              >
                {node.masteryScore}
              </text>
              <text
                x={node.x}
                y={node.y + 14}
                textAnchor="middle"
                className={cn("font-mono uppercase", tier.labelCls)}
                style={{ fontSize: "9px", letterSpacing: "0.1em" }}
              >
                {t(`tier.${tier.label}`, { defaultValue: tier.label })}
              </text>
              {/* Node name below the circle */}
              <text
                x={node.x}
                y={node.y + radius + 16}
                textAnchor="middle"
                className="fill-foreground font-semibold"
                style={{ fontSize: "12px" }}
              >
                {node.name.length > 22 ? node.name.slice(0, 20) + "…" : node.name}
              </text>
              {/* Questions attempted badge */}
              {node.questionsAttempted > 0 && (
                <text
                  x={node.x}
                  y={node.y + radius + 30}
                  textAnchor="middle"
                  className="fill-muted-foreground font-mono"
                  style={{ fontSize: "9px" }}
                >
                  {node.questionsAttempted} {t("qAttempted", { defaultValue: "Q attempted" })}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── Practice panel (shown when a node is selected) ─────────────────────

function PracticePanel({
  node,
  mastery,
  onClose,
  isAnonymous,
  onRequireAuth,
}: {
  node: SkillNode;
  mastery: MasteryEntry | undefined;
  onClose: () => void;
  isAnonymous: boolean;
  onRequireAuth: (title: string, description: string) => boolean;
}) {
  const { t } = useTranslation("aptitude");
  const generateNodePractice = useAction(api.aptitudeActions.generateNodePractice);
  const submitResult = useAction(api.aptitudeActions.submitNodePracticeResult);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [difficulty, setDifficulty] = useState<string>("");
  const [result, setResult] = useState<{
    correctCount: number;
    questionCount: number;
    masteryBefore: number;
    masteryAfter: number;
    masteryDelta: number;
  } | null>(null);

  const handleGenerate = async () => {
    if (isAnonymous) {
      onRequireAuth(
        t("authPracticeTitle", { defaultValue: "Aptitude practice needs a real account" }),
        t("authPracticeBody", {
          defaultValue:
            "Create a free account to practice reasoning skills — sign in with email or Google, no cost, starts your free trial instantly.",
        }),
      );
      return;
    }
    setGenerating(true);
    setResult(null);
    setQuestions([]);
    setAnswers([]);
    setCurrentIdx(0);
    try {
      const result = await generateNodePractice({
        nodeSlug: node.slug,
        questionCount: 10,
      });
      setQuestions(result.questions);
      setDifficulty(result.difficulty);
      setAnswers(new Array(result.questions.length).fill(-1));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate questions.");
    } finally {
      setGenerating(false);
    }
  };

  const handleAnswer = (optionIdx: number) => {
    setAnswers((prev) => prev.map((a, i) => (i === currentIdx ? optionIdx : a)));
  };

  const handleSubmit = async () => {
    if (questions.length === 0) return;
    setSubmitting(true);
    try {
      const result = await submitResult({
        nodeSlug: node.slug,
        difficulty,
        answers,
        correctQuestions: questions,
      });
      setResult({
        correctCount: result.correctCount,
        questionCount: result.questionCount,
        masteryBefore: result.masteryBefore,
        masteryAfter: result.masteryAfter,
        masteryDelta: result.masteryDelta,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit results.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="glass-panel rounded-2xl p-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              "flex size-9 items-center justify-center rounded-xl",
              node.category === "verbal"
                ? "bg-amber-400/12 text-amber-700 dark:text-amber-300"
                : "bg-teal-400/12 text-teal-700 dark:text-teal-300",
            )}
          >
            <Brain className="size-4" aria-hidden />
          </div>
          <div>
            <p className="type-caption font-bold uppercase tracking-[0.14em] text-foreground">
              {node.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {node.category} ·{" "}
              {t("masteryShort", {
                defaultValue: "mastery {{score}}/100",
                score: mastery?.masteryScore ?? 0,
              })}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} className="cursor-pointer">
          {t("close", { defaultValue: "Close" })}
        </Button>
      </div>

      {/* Description */}
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{node.description}</p>

      {/* Result screen */}
      {result ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="mt-5 flex flex-col items-center rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] p-6 text-center"
        >
          <div
            className={cn(
              "flex size-14 items-center justify-center rounded-2xl",
              result.masteryDelta > 0
                ? "bg-emerald-400/15 text-emerald-600 dark:text-emerald-300"
                : "bg-amber-400/15 text-amber-700 dark:text-amber-300",
            )}
          >
            {result.masteryDelta > 0 ? (
              <TrendingUp className="size-7" aria-hidden />
            ) : (
              <Target className="size-7" aria-hidden />
            )}
          </div>
          <p className="type-h2 mt-4 tracking-tight">
            {t("resultScore", {
              defaultValue: "{{correct}} / {{total}} correct",
              correct: result.correctCount,
              total: result.questionCount,
            })}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("masteryMove", {
              defaultValue: "Mastery: {{before}} → {{after}}",
              before: result.masteryBefore,
              after: result.masteryAfter,
            })}
            {result.masteryDelta > 0 && (
              <span className="ml-1 font-bold text-emerald-600 dark:text-emerald-300">
                +{result.masteryDelta}
              </span>
            )}
            {result.masteryDelta < 0 && (
              <span className="ml-1 font-bold text-rose-600 dark:text-rose-300">
                {result.masteryDelta}
              </span>
            )}
            {result.masteryDelta === 0 && (
              <span className="ml-1 text-muted-foreground">
                {t("noChange", { defaultValue: "no change" })}
              </span>
            )}
          </p>
          <div className="mt-4 flex gap-2">
            <Button onClick={handleGenerate} className="cursor-pointer gap-2 rounded-xl">
              <Sparkles className="size-4" aria-hidden />{" "}
              {t("practiceAgain", { defaultValue: "Practice again" })}
            </Button>
            <Button variant="outline" onClick={onClose} className="cursor-pointer rounded-xl">
              {t("backToMap", { defaultValue: "Back to map" })}
            </Button>
          </div>
        </motion.div>
      ) : generating ? (
        <div className="mt-6 flex flex-col items-center gap-3 py-12">
          <Loader2 className="size-8 animate-spin text-amber-600 dark:text-amber-300" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {t("generatingFor", {
              defaultValue: "Generating {{difficulty}} questions for {{node}}…",
              difficulty: difficulty || "adaptive",
              node: node.name,
            })}
          </p>
        </div>
      ) : questions.length === 0 ? (
        <div className="mt-5">
          <Button onClick={handleGenerate} className="w-full cursor-pointer gap-2 rounded-xl" size="lg">
            <Play className="size-4" aria-hidden />{" "}
            {t("startPractice10", { defaultValue: "Start practice (10 questions)" })}
          </Button>
          {mastery && mastery.questionsAttempted > 0 && (
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {t("lifetimeAccuracy", {
                defaultValue:
                  "You've answered {{attempted}} questions on this skill, with {{accuracy}}% lifetime accuracy.",
                attempted: mastery.questionsAttempted,
                accuracy: Math.round((mastery.correctCount / mastery.questionsAttempted) * 100),
              })}
            </p>
          )}
        </div>
      ) : (
        /* Active practice session */
        <div className="mt-5">
          {/* Progress row */}
          <div className="mb-4 flex items-center justify-between gap-2">
            <span className="type-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              {t("questionOf", {
                defaultValue: "Question {{current}} of {{total}}",
                current: currentIdx + 1,
                total: questions.length,
              })}
            </span>
            <span className="rounded-md bg-amber-400/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              {difficulty}
            </span>
          </div>
          <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-muted">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-500"
              animate={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>

          {/* Question */}
          <h3 className="type-h3 leading-relaxed text-foreground">
            {questions[currentIdx]?.question}
          </h3>

          {/* Options */}
          <div className="mt-4 flex flex-col gap-2.5">
            {questions[currentIdx]?.options.map((opt, i) => {
              const selected = answers[currentIdx] === i;
              return (
                <button
                  key={i}
                  onClick={() => handleAnswer(i)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-left transition-all",
                    selected
                      ? "border-amber-400/45 bg-amber-400/[0.08] ring-1 ring-amber-400/30"
                      : "border-border bg-card hover:border-amber-400/25 hover:bg-accent/40",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold",
                      selected
                        ? "bg-amber-400 text-amber-950"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="min-w-0 text-sm">
                    <AiText text={opt} as="span" />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Navigation */}
          <div className="mt-5 flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              disabled={currentIdx === 0}
              className="cursor-pointer"
            >
              {t("previous", { defaultValue: "Previous" })}
            </Button>
            {currentIdx < questions.length - 1 ? (
              <Button
                size="sm"
                onClick={() => setCurrentIdx((i) => i + 1)}
                disabled={answers[currentIdx] === -1}
                className="cursor-pointer gap-2"
              >
                {t("next", { defaultValue: "Next" })} <ChevronRight className="size-4" aria-hidden />
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => void handleSubmit()}
                disabled={submitting || answers.some((a) => a === -1)}
                className="cursor-pointer gap-2 bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <CheckCircle2 className="size-4" aria-hidden />
                )}
                {t("submit", { defaultValue: "Submit" })}
              </Button>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
}

// ── Legend item ─────────────────────────────────────────────────────────

function LegendItem({ swatchCls, label }: { swatchCls: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={cn(
          "inline-block size-3 rounded-full border",
          swatchCls,
        )}
      />
      <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground/70">
        {label}
      </span>
    </div>
  );
}

// ── Full Aptitude Mock card ─────────────────────────────────────────────

function FullAptitudeMockCard({
  isAnonymous,
  onRequireAuth,
}: {
  isAnonymous: boolean;
  onRequireAuth: (title: string, description: string) => boolean;
}) {
  const { t } = useTranslation("aptitude");
  const generateMock = useAction(api.aptitudeActions.generateFullAptitudeMock);
  const navigate = useNavigate();
  const [generating, setGenerating] = useState(false);

  const handleStart = async () => {
    if (isAnonymous) {
      onRequireAuth(
        t("authMockTitle", { defaultValue: "Full aptitude mock needs a real account" }),
        t("authMockBody", {
          defaultValue:
            "Create a free account to take the full 40-question aptitude mock — sign in with email or Google, no cost, starts your free trial instantly.",
        }),
      );
      return;
    }
    setGenerating(true);
    try {
      const result = await generateMock({});
      toast.success(
        t("mockGeneratedToast", {
          defaultValue: "Mock generated — {{count}} questions. Starting…",
          count: result.questions.length,
        }),
      );
      navigate(`/aptitude-hub/mock/${result.mockId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate the mock.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <SectionCard
      title={t("fullMockEyebrow", { defaultValue: "// full mock" })}
      icon={Trophy}
      bodyClassName="p-4 sm:p-5"
      className="relative overflow-hidden"
    >
      <p className="text-sm font-bold text-foreground">
        {t("fullMockTitle", { defaultValue: "Full Aptitude Mock" })}
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {t("fullMockDesc", {
          defaultValue:
            "40 questions · 50 minutes · covers all verbal + quantitative skills. Standalone — drill this section repeatedly, separate from the 6-subject mock exam.",
        })}
      </p>
      <Button
        onClick={() => void handleStart()}
        disabled={generating}
        className="mt-4 w-full cursor-pointer gap-2 rounded-xl"
      >
        {generating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4" aria-hidden />}
        {generating
          ? t("generating", { defaultValue: "Generating…" })
          : t("startFullMock", { defaultValue: "Start full mock" })}
      </Button>
    </SectionCard>
  );
}

// ── Daily warm-up card ──────────────────────────────────────────────────

function DailyWarmupCard() {
  const { t } = useTranslation("aptitude");
  const warmup = useQuery(api.aptitude.getTodaysWarmup);
  const ensureWarmup = useAction(api.aptitudeActions.ensureTodaysWarmup);
  const submitAnswer = useMutation(api.aptitude.submitWarmupAnswer);
  const [ensuring, setEnsuring] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [result, setResult] = useState<{
    answeredCorrectly: boolean;
    correctIndex: number;
    explanation: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Auto-ensure the warm-up exists on first load (one-shot).
  const ensuredRef = useRef(false);
  useEffect(() => {
    if (ensuredRef.current) return;
    if (warmup === undefined) return;
    if (warmup === null || Array.isArray(warmup)) {
      ensuredRef.current = true;
      setEnsuring(true);
      void ensureWarmup({})
        .catch(() => {})
        .finally(() => setEnsuring(false));
    } else {
      ensuredRef.current = true;
    }
  }, [warmup, ensureWarmup]);

  if (warmup === undefined || ensuring) {
    return (
      <div className="glass-panel rounded-2xl p-5">
        <SkeletonLine className="h-20 w-full" />
      </div>
    );
  }
  if (warmup === null || Array.isArray(warmup)) {
    return (
      <div className="glass-panel rounded-2xl p-5">
        <p className="text-sm text-muted-foreground">
          {t("noWarmup", { defaultValue: "No warm-up available today. Check back later." })}
        </p>
      </div>
    );
  }

  let parsed: QuizQuestion;
  try {
    parsed = JSON.parse(warmup.questionJson);
  } catch {
    return (
      <div className="glass-panel rounded-2xl p-5">
        <p className="text-sm text-muted-foreground">
          {t("warmupBroken", { defaultValue: "Warm-up question couldn't be loaded." })}
        </p>
      </div>
    );
  }

  const handleSubmit = async () => {
    if (selectedAnswer === null) return;
    setSubmitting(true);
    try {
      const res = await submitAnswer({ nodeSlug: warmup.nodeSlug, answer: selectedAnswer });
      setResult(res);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit answer.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SectionCard
      title={t("warmupEyebrow", { defaultValue: "// daily warm-up" })}
      icon={Sparkles}
      bodyClassName="p-4 sm:p-5"
      className="relative overflow-hidden"
      actions={
        warmup.alreadyAnswered ? (
          <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
            ✓ {t("done", { defaultValue: "Done" })}
          </span>
        ) : undefined
      }
    >
      <p className="text-sm font-bold text-foreground">
        {t("todaysQuestion", { defaultValue: "Today's aptitude question" })}
      </p>

      {warmup.alreadyAnswered && !result ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("alreadyAnswered", {
            defaultValue:
              "You already answered today's warm-up. Come back tomorrow for a fresh one.",
          })}
        </p>
      ) : result ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-4"
        >
          <p className="text-sm font-bold">
            {result.answeredCorrectly
              ? t("correctBanner", { defaultValue: "✅ Correct!" })
              : t("notQuiteBanner", { defaultValue: "❌ Not quite." })}
          </p>
          <AiText
            text={result.explanation}
            className="mt-2 text-xs leading-relaxed text-muted-foreground"
          />
        </motion.div>
      ) : (
        <>
          <AiText
            text={parsed.question}
            className="mt-3 text-sm font-semibold leading-relaxed text-foreground"
          />
          <div className="mt-3 flex flex-col gap-2">
            {parsed.options.map((opt, i) => (
              <button
                key={i}
                onClick={() => setSelectedAnswer(i)}
                disabled={submitting}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-all",
                  selectedAnswer === i
                    ? "border-amber-400/45 bg-amber-400/[0.08] ring-1 ring-amber-400/30"
                    : "border-border bg-card hover:border-amber-400/25 hover:bg-accent/40",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold",
                    selectedAnswer === i
                      ? "bg-amber-400 text-amber-950"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="min-w-0 text-sm">
                  <AiText text={opt} as="span" />
                </span>
              </button>
            ))}
          </div>
          <Button
            onClick={() => void handleSubmit()}
            disabled={selectedAnswer === null || submitting}
            className="mt-4 w-full cursor-pointer gap-2 rounded-xl"
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden />
            )}
            {submitting
              ? t("submitting", { defaultValue: "Submitting…" })
              : t("submitAnswer", { defaultValue: "Submit answer" })}
          </Button>
        </>
      )}
    </SectionCard>
  );
}

// ── Vocabulary deck card ────────────────────────────────────────────────

function AptitudeVocabDeckCard({
  isAnonymous,
  onRequireAuth,
}: {
  isAnonymous: boolean;
  onRequireAuth: (title: string, description: string) => boolean;
}) {
  const { t } = useTranslation("aptitude");
  const generateDeck = useAction(api.aptitudeActions.generateAptitudeVocabDeck);
  const navigate = useNavigate();
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);

  const handleGenerate = async () => {
    if (isAnonymous) {
      onRequireAuth(
        t("authVocabTitle", { defaultValue: "Vocabulary decks need a real account" }),
        t("authVocabBody", {
          defaultValue:
            "Create a free account to generate vocabulary flashcards — sign in with email or Google, no cost, starts your free trial instantly.",
        }),
      );
      return;
    }
    setGenerating(true);
    try {
      const result = await generateDeck({});
      setGenerated(true);
      toast.success(
        t("vocabCreatedToast", {
          defaultValue: "Vocabulary deck created with {{count}} cards!",
          count: result.cardCount,
        }),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate the vocabulary deck.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <SectionCard
      title={t("vocabEyebrow", { defaultValue: "// vocabulary deck" })}
      icon={Layers}
      bodyClassName="p-4 sm:p-5"
      className="relative overflow-hidden"
    >
      <p className="text-sm font-bold text-foreground">
        {t("vocabTitle", { defaultValue: "Aptitude Vocabulary" })}
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {t("vocabDesc", {
          defaultValue:
            "Auto-generate a 15-card flashcard deck covering SAT vocabulary, word relationships, analogies, and sentence-completion words. The deck appears in your Flashcards page — review it with spaced repetition to build your verbal reasoning vocabulary.",
        })}
      </p>
      {generated ? (
        <div className="mt-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] p-3">
            <CheckCircle2
              className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300"
              aria-hidden
            />
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-200">
              {t("vocabCreated", {
                defaultValue: "Deck created! Open Flashcards to start studying.",
              })}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={() => navigate("/flashcards")}
              size="sm"
              className="flex-1 cursor-pointer gap-2 rounded-xl"
            >
              <Layers className="size-4" aria-hidden />{" "}
              {t("openFlashcards", { defaultValue: "Open Flashcards" })}
            </Button>
            <Button
              onClick={() => void handleGenerate()}
              disabled={generating}
              variant="outline"
              size="sm"
              className="cursor-pointer gap-2 rounded-xl"
            >
              {generating ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Sparkles className="size-4" aria-hidden />
              )}
              {t("newDeck", { defaultValue: "New deck" })}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          onClick={() => void handleGenerate()}
          disabled={generating}
          className="mt-4 w-full cursor-pointer gap-2 rounded-xl"
        >
          {generating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Layers className="size-4" aria-hidden />}
          {generating
            ? t("generating15", { defaultValue: "Generating 15 cards…" })
            : t("generateVocabDeck", { defaultValue: "Generate vocabulary deck" })}
        </Button>
      )}
    </SectionCard>
  );
}

// ── Time-pressure trainer card ──────────────────────────────────────────

function TimePressureTrainerCard({
  nodes,
  onSelectNode,
}: {
  nodes: SkillNode[];
  onSelectNode: (slug: string) => void;
}) {
  const { t } = useTranslation("aptitude");
  return (
    <SectionCard
      title={t("trainerEyebrow", { defaultValue: "// time-pressure trainer" })}
      icon={Timer}
      bodyClassName="p-4 sm:p-5"
      className="relative overflow-hidden"
    >
      <p className="text-sm font-bold text-foreground">
        {t("beatTheClock", { defaultValue: "Beat the clock" })}
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {t("trainerDesc", {
          defaultValue:
            "Practice a skill under progressively shrinking time limits. Start at 30s per question, then 20s, then 10s. Aptitude tests are fundamentally about speed under pressure.",
        })}
      </p>
      <p className="mt-3 text-xs font-semibold text-foreground">
        {t("pickSkill", { defaultValue: "Pick a skill to start:" })}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {nodes.slice(0, 6).map((node) => (
          <button
            key={node.slug}
            onClick={() => onSelectNode(node.slug)}
            className="interactive-press cursor-pointer rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-colors hover:border-amber-400/35 hover:text-amber-700 dark:hover:text-amber-300"
          >
            {node.name.split(" ")[0]}
          </button>
        ))}
      </div>
    </SectionCard>
  );
}

// ── Main page ───────────────────────────────────────────────────────────

export default function AptitudeHubMap() {
  const { t } = useTranslation(["aptitude", "common"]);
  const rawSkillMap = useQuery(api.aptitude.getSkillMap);
  // Defensive harness shape: fixtures resolve single-object queries to []
  // in the "empty" state — the backend never returns an array here.
  const skillMap = Array.isArray(rawSkillMap)
    ? ({ nodes: [], mastery: [], readiness: 0, weakestNodes: [], practicedNodeCount: 0 } as SkillMapData)
    : rawSkillMap;
  const { profile } = useAppBootstrap(); // shared subscription (AppBootstrap)
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [authPromptConfig, setAuthPromptConfig] = useState<{ title: string; description: string }>({
    title: "",
    description: "",
  });

  // Helper: gate any action for anonymous users. Returns true if the
  // action should proceed (user is NOT anonymous), false if it was blocked.
  const requireRealAccount = (title: string, description: string): boolean => {
    if (profile?.isAnonymous) {
      setAuthPromptConfig({ title, description });
      setShowAuthPrompt(true);
      return false;
    }
    return true;
  };

  // Seed skill nodes on first visit (idempotent — the mutation checks
  // for existing nodes and only inserts missing ones). One-shot, ref-guarded.
  const seedSkillNodes = useMutation(api.aptitude.seedSkillNodes);
  const seededRef = useRef(false);
  useEffect(() => {
    if (seededRef.current) return;
    if (skillMap === undefined) return;
    if (skillMap.nodes.length === 0) {
      seededRef.current = true;
      void seedSkillNodes({}).catch(() => {});
    } else {
      seededRef.current = true;
    }
  }, [skillMap, seedSkillNodes]);

  const masteryBySlug = useMemo(() => {
    const map = new Map<string, MasteryEntry>();
    if (skillMap?.mastery) {
      for (const m of skillMap.mastery) {
        map.set(m.nodeSlug, m);
      }
    }
    return map;
  }, [skillMap]);

  const selectedNode = useMemo(() => {
    if (!selectedSlug || !skillMap) return null;
    return skillMap.nodes.find((n) => n.slug === selectedSlug) ?? null;
  }, [selectedSlug, skillMap]);

  return (
    <DashboardShell>
      <div className="mx-auto w-full max-w-6xl px-1 py-4 sm:px-4">
        {/* ── Editorial hero ── */}
        <PageHeader
          eyebrow={t("aptitude:eyebrow", { defaultValue: "aptitude hub" })}
          eyebrowIcon={Brain}
          eyebrowTone="plum"
          title={
            <>
              {t("aptitude:title", { defaultValue: "The" })}{" "}
              <span className="text-gradient">
                {t("aptitude:titleGradient", { defaultValue: "Brain Map" })}
              </span>
            </>
          }
          lede={t("aptitude:lede", {
            defaultValue:
              "A dedicated deep-practice environment for the Scholastic Aptitude Test — compulsory for every student. Your reasoning skills (verbal + quantitative) mapped, measured, and adaptively trained. Click any node to start.",
          })}
        />

        {/* ── Readiness summary ── */}
        {skillMap && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 grid gap-4 sm:grid-cols-3"
          >
            <div className="glass-panel interactive-press flex items-center gap-4 rounded-2xl p-4">
              <StatRing value={skillMap.readiness} size={64} label={`${skillMap.readiness}%`} />
              <div>
                <p className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  {t("aptitude:overallReadiness", { defaultValue: "Overall readiness" })}
                </p>
                <p className="type-body mt-1 text-muted-foreground">
                  {t("aptitude:readinessHint", {
                    defaultValue: "Average mastery across every skill",
                  })}
                </p>
              </div>
            </div>

            <div className="glass-panel interactive-press flex items-center gap-4 rounded-2xl p-4">
              <div className="flex size-12 items-center justify-center rounded-xl bg-teal-400/12 text-teal-700 dark:text-teal-300">
                <Target className="size-5" aria-hidden />
              </div>
              <div>
                <p className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  {t("aptitude:practiced", { defaultValue: "Practiced" })}
                </p>
                <p className="type-h2 mt-1 tabular-nums tracking-tight">
                  {skillMap.practicedNodeCount}/{skillMap.nodes.length}
                </p>
              </div>
            </div>

            {skillMap.weakestNodes.length > 0 && (
              <div className="glass-panel interactive-press flex items-center gap-4 rounded-2xl border-rose-400/25 p-4">
                <div className="flex size-12 items-center justify-center rounded-xl bg-rose-400/12 text-rose-700 dark:text-rose-300">
                  <Flame className="size-5" aria-hidden />
                </div>
                <div className="min-w-0">
                  <p className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    {t("aptitude:focusNext", { defaultValue: "Focus here next" })}
                  </p>
                  <p className="type-body mt-1 truncate font-bold text-foreground">
                    {skillMap.weakestNodes[0]!.name}
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* ── Brain Map + Practice Panel ── */}
        {skillMap === undefined ? (
          <div className="mt-6 flex h-64 items-center justify-center">
            <Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden />
          </div>
        ) : skillMap.nodes.length === 0 ? (
          <div className="glass-panel mt-6 flex flex-col items-center rounded-2xl px-6 py-16 text-center">
            <p className="type-h3 font-semibold text-foreground">
              {t("aptitude:settingUp", { defaultValue: "Setting up skill nodes…" })}
            </p>
            <p className="type-body mt-1 text-muted-foreground">
              {t("aptitude:settingUpHint", {
                defaultValue: "This only takes a moment — refresh the page.",
              })}
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_400px]">
            {/* Brain Map */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            >
              <SectionCard
                title={t("aptitude:mapHint", {
                  defaultValue: "skill brain map · click a node to practice",
                })}
                icon={Gauge}
                className="relative overflow-hidden"
                bodyClassName="p-4 sm:p-5"
              >
                <div className="pointer-events-none absolute -top-12 -right-12 size-40 rounded-full bg-amber-400/[0.08] blur-[60px]" aria-hidden />
                <div className="relative">
                  <BrainMap
                    nodes={skillMap.nodes}
                    masteryBySlug={masteryBySlug}
                    selectedSlug={selectedSlug}
                    onSelect={setSelectedSlug}
                  />
                  {/* Legend */}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
                    <LegendItem
                      swatchCls="border-border bg-card"
                      label={t("aptitude:tier.unpracticed", { defaultValue: "Unpracticed" })}
                    />
                    <LegendItem
                      swatchCls="border-amber-500/40 bg-amber-400/[0.08]"
                      label={t("aptitude:tier.developing", { defaultValue: "Developing" })}
                    />
                    <LegendItem
                      swatchCls="border-amber-500/70 bg-amber-400/[0.16]"
                      label={t("aptitude:tier.progressing", { defaultValue: "Progressing" })}
                    />
                    <LegendItem
                      swatchCls="border-amber-500 bg-amber-400/25 ring-1 ring-amber-400/40"
                      label={t("aptitude:tier.mastered", { defaultValue: "Mastered" })}
                    />
                  </div>
                </div>
              </SectionCard>
            </motion.div>

            {/* Practice Panel / side cards */}
            <div className="flex flex-col gap-4">
              {selectedNode ? (
                <PracticePanel
                  node={selectedNode}
                  mastery={masteryBySlug.get(selectedNode.slug)}
                  onClose={() => setSelectedSlug(null)}
                  isAnonymous={profile?.isAnonymous ?? false}
                  onRequireAuth={(title, description) => requireRealAccount(title, description)}
                />
              ) : (
                <>
                  {/* Full Aptitude Mock entry */}
                  <FullAptitudeMockCard
                    isAnonymous={profile?.isAnonymous ?? false}
                    onRequireAuth={(title, description) => requireRealAccount(title, description)}
                  />

                  {/* Daily warm-up */}
                  <DailyWarmupCard />

                  {/* Vocabulary deck */}
                  <AptitudeVocabDeckCard
                    isAnonymous={profile?.isAnonymous ?? false}
                    onRequireAuth={(title, description) => requireRealAccount(title, description)}
                  />

                  {/* Time-pressure trainer */}
                  <TimePressureTrainerCard
                    nodes={skillMap.nodes}
                    onSelectNode={setSelectedSlug}
                  />

                  {/* Weakest nodes suggestion */}
                  {skillMap.weakestNodes.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.45, delay: 0.2 }}
                      className="glass-panel rounded-2xl p-5"
                    >
                      <p className="type-caption font-bold uppercase tracking-[0.14em] text-rose-600 dark:text-rose-300">
                        {t("aptitude:focusNextComment", { defaultValue: "// focus here next" })}
                      </p>
                      <div className="mt-3 flex flex-col gap-2">
                        {skillMap.weakestNodes.map((node, i) => (
                          <button
                            key={node.slug}
                            onClick={() => setSelectedSlug(node.slug)}
                            className="group flex cursor-pointer items-center justify-between rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:border-rose-400/35 hover:bg-rose-400/[0.05]"
                          >
                            <div className="flex items-center gap-3">
                              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-rose-400/12 font-mono text-xs font-bold text-rose-700 dark:text-rose-300">
                                {i + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-foreground">
                                  {node.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {node.questionsAttempted > 0
                                    ? t("aptitude:weakestMeta", {
                                        defaultValue:
                                          "Mastery {{score}} · {{attempted}} Q attempted",
                                        score: node.masteryScore,
                                        attempted: node.questionsAttempted,
                                      })
                                    : t("aptitude:notPracticedYet", {
                                        defaultValue: "Not practiced yet — start here",
                                      })}
                                </p>
                              </div>
                            </div>
                            <ArrowRight
                              className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-rose-500 dark:group-hover:text-rose-300"
                              aria-hidden
                            />
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Guest auth prompt — shown when an anonymous user tries to practice */}
      {showAuthPrompt && (
        <AuthRequiredPrompt
          title={authPromptConfig.title}
          description={authPromptConfig.description}
          returnTo="/aptitude-hub"
        />
      )}
    </DashboardShell>
  );
}
