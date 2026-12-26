import { describe, expect, it } from "vitest";

import {
  choiceSelectionMode,
  presentUserQuestion,
} from "@/features/agents/skill-services/question-resolution";
import {
  attachKnownChoiceOptions,
  choiceListsFromRoster,
  holdForRosterChoice,
  rosterListsForContext,
  unansweredRosterQuestion,
} from "@/features/agents/skills/choice-buttons";

const roster = [
  "Characters: @Parisa, @Arash",
  "Products:",
  "- @genuwell (front)",
  "- @memowell",
  "Sizes: 1:1, 4:5, 9:16",
  "Media types: Image, Video",
].join("\n");

describe("known choice buttons", () => {
  const lists = choiceListsFromRoster(roster);

  it("reads characters, products, sizes, and media types from existing data", () => {
    expect(lists.characters).toEqual(["Parisa", "Arash"]);
    expect(lists.products).toEqual(["genuwell", "memowell"]);
    expect(lists.sizes).toEqual(["1:1", "4:5", "9:16"]);
    expect(lists.mediaTypes).toEqual(["Image", "Video"]);
  });

  it("turns a product question into one button row when products exist", () => {
    const answer = attachKnownChoiceOptions(
      "QUESTION: این تصویر برای کدام محصول است؟",
      lists,
    );
    expect(answer).toContain("OPTIONS: genuwell | memowell");
    expect(presentUserQuestion(answer)).toBe("این تصویر برای کدام محصول است؟");
  });

  it("leaves character, size, and media questions without suggestion buttons", () => {
    expect(
      attachKnownChoiceOptions("QUESTION: Which character is in frame?", lists),
    ).not.toContain("OPTIONS:");
    expect(
      attachKnownChoiceOptions("QUESTION: چه اندازه‌ای باشد؟", lists),
    ).not.toContain("OPTIONS:");
    expect(
      attachKnownChoiceOptions("QUESTION: Which media type?", lists),
    ).not.toContain("OPTIONS:");
  });

  it("offers every time of day when the question asks for the time", () => {
    expect(
      attachKnownChoiceOptions("QUESTION: What time of day is this?", {
        characters: [],
        products: [],
        sizes: [],
        mediaTypes: [],
      }),
    ).toContain("OPTIONS: Morning | Afternoon | Evening | Night");
  });

  it("offers audience and Instagram format buttons like products", () => {
    const empty = {
      characters: [],
      products: [],
      sizes: [],
      mediaTypes: [],
    };
    expect(
      attachKnownChoiceOptions("QUESTION: نوع مخاطب کدام است؟", empty),
    ).toContain(
      "OPTIONS: پزشکان و متخصصان | بیماران | همراهان و مراقبان بیمار | افراد سلامت‌محور و علاقه‌مند به تندرستی",
    );
    expect(
      attachKnownChoiceOptions(
        "QUESTION: Which audience category is this for?",
        empty,
      ),
    ).toContain("OPTIONS: Doctors & Specialists | Patients |");
    expect(
      attachKnownChoiceOptions("QUESTION: فرمت اینستاگرام کدام باشد؟", empty),
    ).toContain(
      "OPTIONS: پست اینستاگرام | استوری اینستاگرام | کاور ریلز | پست مربعی | بنر افقی",
    );
    expect(
      attachKnownChoiceOptions(
        "QUESTION: Which Instagram format should we use?",
        empty,
      ),
    ).toContain(
      "OPTIONS: Instagram Post | Instagram Story | Reel Cover | Square Post | Landscape Banner",
    );
    expect(
      choiceSelectionMode(
        "QUESTION: نوع مخاطب کدام است؟\nOPTIONS: پزشکان و متخصصان | بیماران",
      ),
    ).toBe("single");
    expect(
      choiceSelectionMode(
        "QUESTION: فرمت اینستاگرام کدام باشد؟\nOPTIONS: پست اینستاگرام | استوری اینستاگرام",
      ),
    ).toBe("single");
  });

  it("replaces a duplicated Persian night option with the four standard times", () => {
    expect(
      attachKnownChoiceOptions(
        "در کدام زمان روز می‌خواهید پوستر را بسازیم؟\nOPTIONS: صبح | عصر | شب | شبّ",
        {
          characters: [],
          products: [],
          sizes: [],
          mediaTypes: [],
        },
      ),
    ).toBe(
      "در کدام زمان روز می‌خواهید پوستر را بسازیم؟\nOPTIONS: صبح | بعدازظهر | عصر | شب",
    );
  });

  it("makes time of day single-select and products multi-select", () => {
    expect(
      choiceSelectionMode(
        "زمان روز را چطور می‌خواهید؟ لطفاً یکی از گزینه‌ها را انتخاب کنید:\nOPTIONS: صبح | عصر | شب",
      ),
    ).toBe("single");
    expect(
      choiceSelectionMode(
        "QUESTION: این تصویر برای کدام محصول است؟\nOPTIONS: genuwell | memowell",
      ),
    ).toBe("multi");
  });

  it("leaves open questions and existing choices unchanged", () => {
    expect(
      attachKnownChoiceOptions("QUESTION: What should the headline say?", lists),
    ).toBe("QUESTION: What should the headline say?");
    expect(
      attachKnownChoiceOptions(
        "QUESTION: Which product?\nOPTIONS: Zero | Magnesium",
        lists,
      ),
    ).toContain("OPTIONS: Zero | Magnesium");
    expect(
      attachKnownChoiceOptions(
        "PROMPT: A beach scene with the product bottle.",
        lists,
      ),
    ).not.toContain("OPTIONS:");
  });

  it("asks for characters before production without suggestion buttons", () => {
    const question = unansweredRosterQuestion("یک تصویر برای ساحل بساز", lists);
    expect(question).toContain("کدام شخصیت‌ها باشند؟");
    expect(question).not.toContain("OPTIONS:");
    expect(
      holdForRosterChoice(
        "SKILL_READ: complete\nPROMPT: Parisa and Arash on the beach.",
        "یک تصویر برای ساحل بساز",
        lists,
      ),
    ).toBe(question);
  });

  it("does not replace a clarifying reply with unrelated product options", () => {
    const clarifying =
      "لطفاً از گزینه‌های زیر انتخاب کنید:\nOPTIONS: کت سفید | لباس کار پزشکی";
    expect(
      holdForRosterChoice(clarifying, "یک تصویر برای ساحل بساز", lists),
    ).toBe(clarifying);
  });

  it("asks for products after the user has chosen characters", () => {
    expect(unansweredRosterQuestion("Parisa، Arash", lists)).toContain(
      "OPTIONS: genuwell | memowell",
    );
    expect(unansweredRosterQuestion("Parisa\ngenuwell\n1:1\nImage", lists)).toBe("");
  });

  it("keeps another plugin's characters out of an isolated skill", () => {
    const lists = rosterListsForContext({
      skillFeed: "Products:\n- @genuwell\n- @memowell",
      brandRoster: "Characters:\n- @Amara\n- @Leo\n- @Sophia\n- @Mateo",
      isolated: true,
    });

    expect(lists.characters).toEqual([]);
    expect(lists.products).toEqual(["genuwell", "memowell"]);
    expect(
      rosterListsForContext({
        brandRoster: "Characters:\n- @Amara\n- @Leo",
        isolated: false,
      }).characters,
    ).toEqual(["Amara", "Leo"]);
  });

  it("keeps a skill question and a skill handoff ahead of the roster question", () => {
    expect(
      holdForRosterChoice("QUESTION: What is the headline?", "make a poster", lists),
    ).toContain("headline");
    expect(holdForRosterChoice("SKILL: Copywriter", "make a poster", lists)).toBe(
      "SKILL: Copywriter",
    );
  });
});
