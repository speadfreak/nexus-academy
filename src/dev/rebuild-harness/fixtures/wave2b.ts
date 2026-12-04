// REBUILD HARNESS — agent fixture fragment (wave 2-b: Notes workspace).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Mirrors the real backend returns as consumed by NotesWorkspace.tsx.
// subjects.getAll / profile.getProfile / subscriptions.getEntitlements are
// already provided by fixtures/dashboard.ts — NOT redefined here.
//
// notes.list rows mirror Doc<"notes"> + resolved subjectName/subjectSlug
// (see src/convex/notes.ts list handler). Subject ids match the dashboard
// fixture table so chips resolve names.
//
// Actions (notes.enhanceNote / notes.askMyNotes / flashcards.generateFrom-
// Content) run through the harness stub useAction — no fixture rows needed.

import type { FixtureTable } from "./types";

const now = Date.now();
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

export const wave2bFixtures: FixtureTable = {
  fixtures: {
    "notes.list": [
      {
        _id: "note-1",
        userId: "user-1",
        subjectId: "sub-math",
        content:
          "## Newton's laws — exam tricks\n\n- $F = ma$ — **always convert grams to kilograms first** (g → kg: divide by 1000).\n- Weight is a force: $W = mg$, so a 60 kg student weighs ~$588\\,N$ on Earth.\n- Free-body diagrams: draw ALL forces before writing equations — the EUEE loves the inclined-plane version with $\\mu$.",
        difficulty: "hard",
        color: "amber",
        createdAt: now - 3 * DAY,
        updatedAt: now - 42 * MINUTE,
        subjectName: "Mathematics",
        subjectSlug: "mathematics",
      },
      {
        _id: "note-2",
        userId: "user-1",
        subjectId: "sub-phys",
        content:
          "Electromagnetism unit 4:\n\n- Magnetic flux $\\Phi = B A \\cos\\theta$\n- Faraday: induced EMF $= -N \\frac{\\Delta\\Phi}{\\Delta t}$ — the minus sign is Lenz's law, it ALWAYS opposes the change.\n- Remember: right-hand rule for generators, left-hand for motors.",
        difficulty: "medium",
        color: "blue",
        createdAt: now - 5 * DAY,
        updatedAt: now - 5 * HOUR,
        subjectName: "Physics",
        subjectSlug: "physics",
      },
      {
        _id: "note-3",
        userId: "user-1",
        subjectId: "sub-bio",
        content:
          "Photosynthesis — the tutor should slow down here.\n\nLight-dependent reactions happen in the thylakoid membrane; the Calvin cycle happens in the stroma.\n\n$$6CO_2 + 6H_2O \\rightarrow C_6H_{12}O_6 + 6O_2$$\n\nTrick: count the carbons — 6 in, 6 locked in glucose.",
        difficulty: "hard",
        color: "green",
        createdAt: now - 8 * DAY,
        updatedAt: now - 2 * DAY,
        subjectName: "Biology",
        subjectSlug: "biology",
      },
      {
        _id: "note-4",
        userId: "user-1",
        subjectId: "sub-hist",
        content:
          "Battle of Adwa — March 1, 1896.\n\nMenelik II united the regional armies (Shewa, Tigray, Gojjam, Wollo) and defeated Italy — Ethiopia kept its independence while the rest of Africa was being colonized. Common essay trap: don't confuse Adwa (1896) with the Italo-Ethiopian war of 1935.",
        difficulty: "easy",
        color: "rose",
        createdAt: now - 11 * DAY,
        updatedAt: now - 26 * HOUR,
        subjectName: "History",
        subjectSlug: "history",
      },
      {
        _id: "note-5",
        userId: "user-1",
        subjectId: "sub-chem",
        content:
          "Mole map: particles ⇄ moles ⇄ grams.\n\nn = m/M  ·  N = n·N_A  ·  V_m = 22.4 L at STP.\n\nWatch units: if the question gives cm³, convert to dm³ BEFORE dividing by 22.4 — lost 2 marks on the last mock for this.",
        difficulty: "medium",
        color: "violet",
        createdAt: now - 14 * DAY,
        updatedAt: now - 4 * DAY,
        subjectName: "Chemistry",
        subjectSlug: "chemistry",
      },
      {
        _id: "note-6",
        userId: "user-1",
        subjectId: "sub-eng",
        content:
          "Essay connectors bank — for the ESSLCE writing section.\n\nHowever · nevertheless · on the other hand (contrast) · moreover · furthermore (addition) · therefore · consequently (result).\n\nStructure: hook → thesis → 2 body paragraphs (PEEL) → conclusion that restates the thesis in NEW words.",
        color: "default",
        createdAt: now - 20 * DAY,
        updatedAt: now - 9 * DAY,
        subjectName: "English",
        subjectSlug: "english",
      },
      {
        _id: "note-7",
        userId: "user-1",
        subjectId: "sub-math",
        content:
          "SAT quadratics shortcut: for $ax^2 + bx + c = 0$, the vertex sits at $x = -b/2a$.\n\nIf a problem asks for the MINIMUM value, plug that straight back in — no need for completing the square.",
        difficulty: "easy",
        color: "green",
        createdAt: now - 25 * DAY,
        updatedAt: now - 6 * DAY,
        subjectName: "Mathematics",
        subjectSlug: "mathematics",
      },
    ],
  },
};
