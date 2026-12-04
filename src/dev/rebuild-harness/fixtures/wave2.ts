// REBUILD HARNESS — wave 2 fixture fragment (AI Tutor room).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Only keys NOT already covered by the dashboard fragment (subjects.getAll,
// profile.getProfile, subscriptions.getEntitlements, studySessions.getStreak,
// xp.getMyLevel, content.getContent …) are added here.
//
// Shapes mirror what the real backend returns (as consumed by TutorRoom).
// The assistant fixture is deliberately nasty: display math, a GFM table,
// inline math, a >32-char unbreakable token and a blockquote — everything
// that could overflow a 320–360px screen.

import type { FixtureTable } from "./types";

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

export const wave2Fixtures: FixtureTable = {
  fixtures: {
    "ai.listConversations": [
      { _id: "conv-1", title: "Chain rule — worked examples", subjectName: "Mathematics", subjectId: "sub-math", updatedAt: Date.now() - 40 * MIN },
      { _id: "conv-2", title: "Projectile motion revision", subjectName: "Physics", subjectId: "sub-phys", updatedAt: Date.now() - 26 * HOUR },
      { _id: "conv-3", title: "Mole concept drills", subjectName: "Chemistry", subjectId: "sub-chem", updatedAt: Date.now() - 3 * DAY },
      { _id: "conv-4", title: "Ethiopian history — Adwa", subjectName: "History", subjectId: "sub-hist", updatedAt: Date.now() - 9 * DAY, contentId: "content-1", contentTitle: "Mathematics Student Textbook — Grade 11" },
      { _id: "conv-5", title: "English: report writing", subjectName: "English", subjectId: "sub-eng", updatedAt: Date.now() - 21 * DAY },
    ],

    "ai.getMessages": [
      { _id: "msg-1", role: "user", content: "Explain the chain rule with a worked example please.", createdAt: Date.now() - 60 * MIN },
      {
        _id: "msg-2",
        role: "assistant",
        createdAt: Date.now() - 59 * MIN,
        content: [
          "## Differentiating composite functions",
          "",
          "The chain rule states that if $y = f(g(x))$, then:",
          "",
          "$$\\frac{dy}{dx} = f'(g(x)) \\cdot g'(x)$$",
          "",
          "**Worked example.** Differentiate $h(x) = \\sin(3x^2 + 1)$:",
          "",
          "| Step | Operation | Result |",
          "| --- | --- | --- |",
          "| 1 | Derivative of the outer function | $\\cos(3x^2+1)$ |",
          "| 2 | Derivative of the inner function | $6x$ |",
          "| 3 | Multiply the two results | $6x\\cos(3x^2+1)$ |",
          "",
          "So $h'(x) = 6x\\cos(3x^2 + 1)$, and for a verylongunbreakableidentifierWithNoSpacesWeCheckOverflowCarefully the layout must stay inside the viewport.",
          "",
          "> Exam trap: forgetting to multiply by the inner derivative is the #1 mark-loser on Paper 1.",
        ].join("\n"),
      },
      { _id: "msg-3", role: "user", content: "Give me one more, harder.", createdAt: Date.now() - 58 * MIN },
      {
        _id: "msg-4",
        role: "assistant",
        createdAt: Date.now() - 57 * MIN,
        content:
          "Try $h(x) = e^{\\sin x} \\cdot \\ln(x^2 + 1)$ — apply the product rule first, then the chain rule inside each factor. The derivative is:\n\n$$h'(x) = e^{\\sin x}\\cos x\\,\\ln(x^2+1) + e^{\\sin x}\\,\\frac{2x}{x^2+1}$$",
      },
      // File-attachment turn — verifies the document chips render in-thread.
      {
        _id: "msg-5",
        role: "user",
        content: "Can you summarize the unit on quadratic equations from this PDF?",
        files: [
          { name: "Grade-11-Mathematics-Unit4.pdf", mime: "application/pdf", size: 1_284_512, chars: 41_203, pages: 24 },
        ],
        createdAt: Date.now() - 30 * MIN,
      },
      {
        _id: "msg-6",
        role: "assistant",
        createdAt: Date.now() - 29 * MIN,
        content:
          "Read your **Unit 4** PDF ([Page 3]–[Page 9]). The unit builds quadratics in three moves:\n\n1. **Standard form** $ax^2 + bx + c = 0$ and when the discriminant $b^2 - 4ac$ decides the roots.\n2. **Completing the square** — the PDF derives it on [Page 6] exactly the way the national exam asks.\n3. **Word problems** — [Page 9] has two exam-style ones you should attempt before our next session.",
      },
    ],

    "ai.searchMessages": [],

    "aiRouter.getQueueRequest": null,

    "aiRouter.getMyPendingQueueRequest": null,

    "examPrep.getMyExamPrepResults": [
      { subjectName: "Mathematics", scorePct: 58, status: "completed", date: Date.now() - 5 * DAY, kind: "quiz" },
      { subjectName: "Physics", scorePct: 72, status: "completed", date: Date.now() - 4 * DAY, kind: "quiz" },
      { subjectName: "Biology", scorePct: 81, status: "completed", date: Date.now() - 2 * DAY, kind: "quiz" },
    ],

    "mockExam.getMyMockExams": [
      { status: "completed", totalScore: 64, completedAt: Date.now() - 8 * DAY },
    ],

    "content.getContentItemMeta": { title: "Mathematics Student Textbook — Grade 11" },
  },
};
