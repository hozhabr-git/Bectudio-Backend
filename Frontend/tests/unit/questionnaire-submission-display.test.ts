import { describe, expect, it } from "vitest";

import { filledSubmissionSections } from "@/features/questionnaire/submission-display";
import type { IntakeSnapshotJson } from "@/features/questionnaire/types";

function snapshot(): IntakeSnapshotJson {
  return {
    version: 1,
    submittedAt: "2026-12-27T12:00:00.000Z",
    submittedBy: "profile-1",
    brand: {
      id: "brand-1",
      name: "Helio",
      planName: "ADVANCED",
      membershipRole: "OWNER",
    },
    session: {
      id: "session-1",
      status: "LOCKED",
      lockedAt: "2026-12-27T12:00:00.000Z",
      lockedBy: "profile-1",
      completionPercent: 100,
    },
    completion: {
      totalQuestions: 4,
      answeredQuestions: 3,
      completionPercent: 75,
      sections: [],
    },
    sections: [
      {
        id: "section-1",
        key: "company",
        title: "Company",
        description: null,
        orderIndex: 0,
        questions: [
          {
            id: "question-1",
            key: "story",
            questionText: "What is the brand story?",
            helpText: null,
            inputType: "textarea",
            orderIndex: 0,
            answer: { value: "A founder-led story" },
          },
          {
            id: "question-2",
            key: "markets",
            questionText: "Which markets?",
            helpText: null,
            inputType: "multi_select",
            orderIndex: 1,
            answer: { value: ["Iran", "UAE"] },
          },
          {
            id: "question-3",
            key: "active",
            questionText: "Is the brand active?",
            helpText: null,
            inputType: "checkbox",
            orderIndex: 2,
            answer: { value: false },
          },
          {
            id: "question-4",
            key: "empty",
            questionText: "Empty question",
            helpText: null,
            inputType: "textarea",
            orderIndex: 3,
            answer: { value: null },
          },
        ],
      },
    ],
  };
}

describe("questionnaire submission display", () => {
  it("keeps filled snapshot questions and formats their answers", () => {
    expect(filledSubmissionSections(snapshot())).toEqual([
      {
        id: "section-1",
        title: "Company",
        questions: [
          {
            id: "question-1",
            questionText: "What is the brand story?",
            answer: "A founder-led story",
          },
          {
            id: "question-2",
            questionText: "Which markets?",
            answer: "Iran, UAE",
          },
          {
            id: "question-3",
            questionText: "Is the brand active?",
            answer: "No",
          },
        ],
      },
    ]);
  });
});
