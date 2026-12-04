// REBUILD HARNESS — wave 3c fixture fragment (Aptitude hub / Plans / legacy Mock exam).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Only keys NOT already covered by the dashboard fragment (subjects.getAll,
// profile.getProfile, subscriptions.getEntitlements, xp.getMyLevel …) are
// defined here. One deliberate override:
//
//   mockExam.getMyMockExams — the wave-2 (tutor) fragment carries a slim
//   { status, totalScore, completedAt } row; MockExamRoom's history list
//   needs the full backend shape (_id, stream, startedAt). This fragment
//   loads AFTER wave2 in fixtures/index.ts, so the richer superset wins.
//   Every extra field is additive — the tutor's usage stays compatible.
//
// Shapes mirror the real backend returns as consumed by AptitudeHubMap,
// StudyPlansDesk and MockExamRoom (see docs/REBUILD_INVENTORY.md §2).

import type { FixtureTable } from "./types";

const now = Date.now();
const DAY = 86_400_000;

/** Compact QuizQuestion → stored questionJson string. */
function q(
  question: string,
  options: string[],
  correctIndex: number,
  explanation: string,
): string {
  return JSON.stringify({ question, options, correctIndex, explanation });
}

// ── The 10 aptitude skill nodes (mirrors convex/aptitude.ts seed data) ──

const SKILL_NODES = [
  {
    slug: "vocabulary-word-relationships",
    category: "verbal",
    name: "Vocabulary & Word Relationships",
    description:
      "Understanding word meanings, synonyms, antonyms, and the relationships between words. Questions test vocabulary breadth and the ability to identify how words relate to each other.",
    prerequisiteSlugs: [],
  },
  {
    slug: "analogies",
    category: "verbal",
    name: "Analogies",
    description:
      "Identifying relationships between pairs of words and applying that relationship to a new pair. Tests pattern recognition like 'doctor : hospital :: teacher : school'.",
    prerequisiteSlugs: ["vocabulary-word-relationships"],
  },
  {
    slug: "sentence-completion",
    category: "verbal",
    name: "Sentence Completion",
    description:
      "Choosing the word or phrase that best completes a sentence given its context. Tests vocabulary in context, grammar, and the ability to infer meaning from surrounding text.",
    prerequisiteSlugs: ["vocabulary-word-relationships"],
  },
  {
    slug: "reading-comprehension",
    category: "verbal",
    name: "Reading Comprehension",
    description:
      "Reading a passage and answering questions about its main idea, supporting details, inferences, and author's tone. Tests the ability to understand and analyze written text.",
    prerequisiteSlugs: ["sentence-completion"],
  },
  {
    slug: "critical-reasoning",
    category: "verbal",
    name: "Critical Reasoning",
    description:
      "Evaluating arguments, identifying assumptions, detecting logical flaws, and drawing valid conclusions from given premises. Tests higher-order reasoning about arguments themselves.",
    prerequisiteSlugs: ["reading-comprehension"],
  },
  {
    slug: "arithmetic-reasoning",
    category: "quantitative",
    name: "Arithmetic Reasoning",
    description:
      "Word problems involving basic arithmetic operations, percentages, ratios, averages, and number properties. Tests the ability to translate real-world situations into mathematical operations.",
    prerequisiteSlugs: [],
  },
  {
    slug: "algebraic-reasoning",
    category: "quantitative",
    name: "Algebraic Reasoning",
    description:
      "Solving equations, working with variables, understanding functions, and manipulating algebraic expressions. Questions may involve linear equations, inequalities and basic quadratic reasoning.",
    prerequisiteSlugs: ["arithmetic-reasoning"],
  },
  {
    slug: "geometry-spatial-reasoning",
    category: "quantitative",
    name: "Geometry & Spatial Reasoning",
    description:
      "Reasoning about shapes, angles, areas, volumes, and spatial relationships. Tests the ability to visualize geometric figures and apply properties of triangles and circles.",
    prerequisiteSlugs: ["arithmetic-reasoning"],
  },
  {
    slug: "data-interpretation",
    category: "quantitative",
    name: "Data Interpretation",
    description:
      "Reading and analyzing data presented in tables, charts, graphs, and diagrams. Tests the ability to extract information, identify trends, compute derived values, and draw conclusions.",
    prerequisiteSlugs: ["arithmetic-reasoning"],
  },
  {
    slug: "logical-pattern-reasoning",
    category: "quantitative",
    name: "Logical & Pattern Reasoning",
    description:
      "Identifying patterns in number sequences, letter sequences, and figure series. Tests inductive reasoning — the ability to find the rule governing a sequence and extend it.",
    prerequisiteSlugs: ["algebraic-reasoning"],
  },
] as const;

// Mastery for 6 of 10 nodes — readiness is the honest average across ALL
// nodes (unpracticed count as 0), exactly like aptitude.getSkillMap.
const MASTERY: Record<string, { masteryScore: number; questionsAttempted: number; correctCount: number }> = {
  "vocabulary-word-relationships": { masteryScore: 82, questionsAttempted: 14, correctCount: 11 },
  analogies: { masteryScore: 55, questionsAttempted: 10, correctCount: 6 },
  "sentence-completion": { masteryScore: 38, questionsAttempted: 8, correctCount: 3 },
  "arithmetic-reasoning": { masteryScore: 76, questionsAttempted: 12, correctCount: 9 },
  "algebraic-reasoning": { masteryScore: 61, questionsAttempted: 15, correctCount: 9 },
  "geometry-spatial-reasoning": { masteryScore: 24, questionsAttempted: 5, correctCount: 1 },
};

const masteryRows = Object.entries(MASTERY).map(([nodeSlug, m], i) => ({
  _id: `mastery-${i}`,
  userId: "user-1",
  nodeSlug,
  ...m,
  lastPracticedAt: now - (i + 1) * DAY,
}));

const totalMastery = SKILL_NODES.reduce((sum, n) => sum + (MASTERY[n.slug]?.masteryScore ?? 0), 0);
const readiness = Math.round(totalMastery / SKILL_NODES.length); // 34

// ── Legacy AI mock exam — a completed natural-stream sitting ────────────

function section(
  id: string,
  sectionIndex: number,
  subjectId: string,
  subjectName: string,
  scores: number[], // 1 = picked the key, 0 = missed, -1 = unanswered
) {
  const questionBank: string[] = [
    q("If the ratio of boys to girls in a class of 40 students is 3:2, how many girls are there?", ["16", "18", "20", "24"], 0, "3x + 2x = 40 → x = 8, so girls = 2x = 16."),
    q("Choose the word most nearly opposite in meaning to 'frugal':", ["Thrifty", "Extravagant", "Prudent", "Careful"], 1, "'Extravagant' is the antonym — frugal means sparing with money."),
    q("A car travels 150 km in 2 hours. At the same speed, how far does it travel in 5 hours?", ["300 km", "325 km", "375 km", "400 km"], 2, "Speed = 75 km/h; 75 × 5 = 375 km."),
    q("Identify the analogy: 'Pen is to writer as scalpel is to ___'", ["Hospital", "Surgeon", "Medicine", "Patient"], 1, "The pen is the writer's tool; the scalpel is the surgeon's tool."),
    q("What is the value of $x$ in $2x + 6 = 18$?", ["4", "6", "8", "12"], 1, "$2x = 12$, so $x = 6$."),
    q("The main idea of a passage is best described as:", ["A supporting detail", "The central point the author develops", "The title", "A quoted sentence"], 1, "The main idea is the central point, supported by details."),
  ];
  const parsedBank = questionBank.slice(0, scores.length).map(
    (json) => JSON.parse(json) as { question: string; options: string[]; correctIndex: number; explanation: string },
  );
  const questions = parsedBank.map((parsed, i) => ({
    question: parsed.question,
    options: parsed.options,
    // correctIndex/explanation are hidden (-1/"") until the section is
    // completed — mirrors getMyMockExam's visibility masking.
    correctIndex: scores[i] >= 0 ? parsed.correctIndex : -1,
    explanation: scores[i] >= 0 ? parsed.explanation : "",
  }));
  // answers[i]: 1 → picked the key, 0 → picked a wrong option, -1 → unanswered.
  const answers = scores.map((s, i) =>
    s === -1 ? -1 : s === 1 ? parsedBank[i].correctIndex : (parsedBank[i].correctIndex + 1) % parsedBank[i].options.length,
  );
  const correctCount = scores.filter((s) => s === 1).length;
  return {
    _id: id,
    sectionIndex,
    subjectId,
    questions,
    answers,
    flagged: scores.map((s) => s === -1),
    timeAllottedSeconds: 3000,
    timeSpentSeconds: 2400,
    timeMs: scores.map((s, i) => (s === -1 ? 0 : 45_000 + i * 7_000)),
    status: "completed" as const,
    score: Math.round((correctCount / scores.length) * 100),
    correctCount,
    totalQuestions: scores.length,
  };
}

// 6 sections × 5 questions — 20 of 30 correct → 67% overall.
const MOCK_SECTIONS = [
  section("mock-section-1", 0, "sub-eng", "English", [1, 1, 1, 1, 0]),
  section("mock-section-2", 1, "sub-math", "Mathematics", [1, 0, 1, 1, 1]),
  section("mock-section-3", 2, "sub-sat", "Scholastic Aptitude Test", [1, 1, 0, 1, 1]),
  section("mock-section-4", 3, "sub-phys", "Physics", [0, 1, 0, 1, 0]),
  section("mock-section-5", 4, "sub-chem", "Chemistry", [1, 1, 1, 0, 1]),
  section("mock-section-6", 5, "sub-bio", "Biology", [1, 0, 1, 1, 0]),
];

const totalCorrect = MOCK_SECTIONS.reduce((sum, s) => sum + (s.correctCount ?? 0), 0); // 20
const totalQuestions = MOCK_SECTIONS.reduce((sum, s) => sum + (s.totalQuestions ?? 0), 0); // 30
const mockTotalScore = Math.round((totalCorrect / totalQuestions) * 100); // 67

export const wave3cFixtures: FixtureTable = {
  fixtures: {
    // ── Aptitude hub (brain map) ──────────────────────────────────────
    "aptitude.getSkillMap": {
      nodes: SKILL_NODES.map((n, i) => ({ _id: `skill-node-${i}`, ...n })),
      mastery: masteryRows,
      readiness,
      weakestNodes: [
        {
          slug: "geometry-spatial-reasoning",
          name: "Geometry & Spatial Reasoning",
          category: "quantitative",
          masteryScore: 24,
          questionsAttempted: 5,
        },
        {
          slug: "sentence-completion",
          name: "Sentence Completion",
          category: "verbal",
          masteryScore: 38,
          questionsAttempted: 8,
        },
      ],
      practicedNodeCount: 6,
    },

    "aptitude.getTodaysWarmup": {
      _id: "warmup-1",
      nodeSlug: "arithmetic-reasoning",
      difficulty: "medium",
      questionJson: q(
        "A shopkeeper raises the price of an item by 20%, then offers a 20% discount. Compared to the original price, the final price is:",
        ["The same", "4% lower", "4% higher", "20% lower"],
        1,
        "1.2 × 0.8 = 0.96 — the final price is 96% of the original, i.e. 4% lower.",
      ),
      alreadyAnswered: false,
      answeredCorrectly: null,
    },

    // ── AI Study Commander ────────────────────────────────────────────
    "studyPlans.getActivePlan": {
      _id: "plan-1",
      subjectId: "sub-math",
      subjectName: "Mathematics",
      generatedAt: now - 12 * DAY,
      targetExamDate: now + 45 * DAY,
      isActive: true,
      completedWeeks: [1, 2],
      totalWeeks: 6,
      weeks: [
        {
          week: 1,
          focusHours: 6,
          topics: [
            { id: "topic-1", name: "Number systems & sets" },
            { id: "topic-2", name: "Surds and indices" },
            { id: "topic-3", name: "Linear equations" },
          ],
        },
        {
          week: 2,
          focusHours: 8,
          topics: [
            { id: "topic-4", name: "Quadratic functions" },
            { id: "topic-5", name: "Simultaneous equations" },
          ],
        },
        {
          week: 3,
          focusHours: 7,
          topics: [
            { id: "topic-6", name: "Trigonometric ratios" },
            { id: "topic-7", name: "Special angles" },
          ],
        },
        {
          week: 4,
          focusHours: 8,
          topics: [
            { id: "topic-8", name: "Coordinate geometry" },
            { id: "topic-9", name: "Straight-line equations" },
          ],
        },
        {
          week: 5,
          focusHours: 9,
          topics: [
            { id: "topic-10", name: "Statistics & probability" },
            { id: "topic-11", name: "Data interpretation" },
          ],
        },
        {
          week: 6,
          focusHours: 10,
          topics: [
            { id: "topic-12", name: "Mixed national-exam practice" },
            { id: "topic-13", name: "Timed past-paper drills" },
          ],
        },
      ],
    },

    // ── Legacy AI mock exam (flag-gated /mock-exam engine) ────────────
    // Overrides wave-2's slim history row with the full backend shape
    // (see header note) — additive fields only.
    "mockExam.getMyMockExams": [
      {
        _id: "mock-exam-1",
        stream: "natural",
        status: "completed",
        startedAt: now - 8 * DAY,
        completedAt: now - 8 * DAY + 5 * 3600_000,
        totalScore: mockTotalScore,
      },
      {
        _id: "mock-exam-0",
        stream: "natural",
        status: "completed",
        startedAt: now - 24 * DAY,
        completedAt: now - 24 * DAY + 5 * 3600_000,
        totalScore: 58,
      },
    ],

    "mockExam.getMyMockExam": {
      _id: "mock-exam-1",
      stream: "natural",
      status: "completed",
      startedAt: now - 8 * DAY,
      completedAt: now - 8 * DAY + 5 * 3600_000,
      totalScore: mockTotalScore,
      sections: MOCK_SECTIONS,
    },

    "mockExam.getMockInsights": {
      hasPrevious: true,
      previousScore: 58,
      totalScore: mockTotalScore,
      totalDelta: mockTotalScore - 58,
      subjectDeltas: [
        { subjectName: "English", score: 80, prevScore: 72, delta: 8 },
        { subjectName: "Mathematics", score: 80, prevScore: 68, delta: 12 },
        { subjectName: "Scholastic Aptitude Test", score: 80, prevScore: null, delta: null },
        { subjectName: "Physics", score: 40, prevScore: 46, delta: -6 },
        { subjectName: "Chemistry", score: 80, prevScore: 74, delta: 6 },
        { subjectName: "Biology", score: 60, prevScore: 60, delta: 0 },
      ],
      improvedCount: 3,
      declinedCount: 1,
      flatCount: 1,
      weakest: { subjectName: "Physics", score: 40 },
      strongest: { subjectName: "English", score: 80 },
    },

    // Mistake-ladder badges for the results review (source "mock_exam").
    "learning.getMistakesForSource": [
      { questionKey: "q0", status: "mastered", due: false },
      { questionKey: "q3", status: "open", due: true },
      { questionKey: "q4", status: "open", due: false },
    ],
  },
};
