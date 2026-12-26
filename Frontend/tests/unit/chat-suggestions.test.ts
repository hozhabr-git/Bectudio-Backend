import { afterEach, describe, expect, it } from "vitest";

import { chatItemSuggestionsEnabled } from "@/features/agents/runs/chat-suggestions";
import { skillProductionContract } from "@/features/agents/runs/skill-production-contract";
import {
  choiceQuestionRule,
  presentUserQuestion,
} from "@/features/agents/skill-services/question-resolution";

const previousPublic = process.env.NEXT_PUBLIC_CHAT_ITEM_SUGGESTIONS;
const previousServer = process.env.CHAT_ITEM_SUGGESTIONS;

afterEach(() => {
  if (previousPublic === undefined) delete process.env.NEXT_PUBLIC_CHAT_ITEM_SUGGESTIONS;
  else process.env.NEXT_PUBLIC_CHAT_ITEM_SUGGESTIONS = previousPublic;
  if (previousServer === undefined) delete process.env.CHAT_ITEM_SUGGESTIONS;
  else process.env.CHAT_ITEM_SUGGESTIONS = previousServer;
});

describe("chat item suggestions", () => {
  it("keeps suggestion buttons off until the env flag is turned on", () => {
    delete process.env.NEXT_PUBLIC_CHAT_ITEM_SUGGESTIONS;
    delete process.env.CHAT_ITEM_SUGGESTIONS;

    expect(chatItemSuggestionsEnabled()).toBe(false);
  });

  it("turns suggestion buttons on for product and time-of-day choices", () => {
    process.env.NEXT_PUBLIC_CHAT_ITEM_SUGGESTIONS = "true";
    process.env.CHAT_ITEM_SUGGESTIONS = "true";

    expect(chatItemSuggestionsEnabled()).toBe(true);
    expect(choiceQuestionRule()).toContain("OPTIONS: morning | afternoon | evening | night");
    expect(choiceQuestionRule()).toContain("one or more products");
    expect(choiceQuestionRule()).toContain("Do not add an OPTIONS line for any other question");
    expect(skillProductionContract(true)).toContain(
      "OPTIONS: morning | afternoon | evening | night",
    );
  });

  it("turns suggestion buttons off when the configuration is false", () => {
    process.env.CHAT_ITEM_SUGGESTIONS = "false";

    expect(chatItemSuggestionsEnabled()).toBe(false);
    expect(choiceQuestionRule()).toContain("type the answer in chat");
    expect(choiceQuestionRule()).not.toContain("OPTIONS:");
    expect(skillProductionContract(true)).toContain("type the answer in chat");
    expect(
      presentUserQuestion(
        [
          "محصولات ما به شرح زیر هستند:",
          "memowell",
          "genuwell",
          "strowell",
          "لطفاً بفرمایید کدام محصول را برای پوستر انتخاب می‌کنید.",
        ].join("\n"),
      ),
    ).toContain("memowell");
  });
});
