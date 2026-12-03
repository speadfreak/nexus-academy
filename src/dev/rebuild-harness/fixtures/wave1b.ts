// REBUILD HARNESS — reader fixtures (wave 1b).
// The Reader page in the harness points its pdfUrl at
// https://fixture.local/sample.pdf — the screenshot pipeline fulfills
// that URL with scripts/assets/sample.pdf (a real 8-page PDF).

import type { FixtureTable } from "./types";

const now = Date.now();

export const wave1bFixtures: FixtureTable = {
  fixtures: {
    "content.getReaderContent": {
      item: {
        _id: "content-1",
        title: "Mathematics Student Textbook — Grade 11",
        contentType: "textbook",
        grade: 11,
        subjectId: "sub-math",
        subjectName: "Mathematics",
        subjectSlug: "mathematics",
        subjectStream: "natural",
        fileUrl: "https://fixture.local/sample.pdf",
        fileSizeBytes: 8_450_000,
        pageCount: 8,
        isPremium: false,
        createdAt: now - 40 * 86_400_000,
      },
      topics: [
        { _id: "topic-1", name: "Quadratic functions" },
        { _id: "topic-2", name: "Algebraic manipulation" },
      ],
      bookmarked: true,
      answerKey: null,
    },
    "content.getRelatedContent": [],
    "scratchpads.getScratchpad": null,
  },
};
