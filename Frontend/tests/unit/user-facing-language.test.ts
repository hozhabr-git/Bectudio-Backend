import { describe, expect, it } from "vitest";

import {
  resolveUserFacingLanguage,
  sheetLanguageRule,
  skillReplyLanguageInstruction,
  SUPPORTED_USER_FACING_LOCALES,
  userFacingLanguageContract,
} from "@/lib/ai/user-facing-language";

describe("resolveUserFacingLanguage", () => {
  it("documents the release language scope explicitly", () => {
    expect(SUPPORTED_USER_FACING_LOCALES).toEqual(["fa-IR", "en-US"]);
  });
  it("selects Persian from a Persian request containing an English brand name", () => {
    expect(
      resolveUserFacingLanguage({
        currentRequest:
          "برای Atlas Urban Living یک روایت برند دقیق و قابل اجرا بنویس",
        campaignLanguageCode: "en",
      }),
    ).toMatchObject({
      languageCode: "fa",
      locale: "fa-IR",
      textDirection: "rtl",
      source: "CURRENT_REQUEST",
    });
  });

  it("honors an explicit English instruction inside a Persian request", () => {
    expect(
      resolveUserFacingLanguage({
        currentRequest: "این بخش را بررسی کن و به انگلیسی جواب بده",
        campaignLanguageCode: "fa",
      }),
    ).toMatchObject({
      languageCode: "en",
      source: "EXPLICIT_USER_INSTRUCTION",
    });
  });

  it("keeps English when a later message is only a short Persian reply", () => {
    expect(
      resolveUserFacingLanguage({
        currentRequest: "بله",
        conversationText: "Make a poster for Memowell",
      }),
    ).toMatchObject({
      languageCode: "en",
      source: "CONVERSATION",
    });
  });

  it("keeps Persian when a later message is only a product name", () => {
    expect(
      resolveUserFacingLanguage({
        currentRequest: "Vantori Magnesium",
        conversationText: "یک تصویر از بطری کنار ساحل بساز",
      }),
    ).toMatchObject({
      languageCode: "fa",
      source: "CONVERSATION",
    });
  });

  it("keeps the conversation language for a non-linguistic continuation", () => {
    expect(
      resolveUserFacingLanguage({
        currentRequest: "2",
        conversationText: "لطفاً مسیر دوم را با دقت توسعه بده",
        campaignLanguageCode: "en",
      }),
    ).toMatchObject({
      languageCode: "fa",
      source: "CONVERSATION",
    });
  });

  it("uses the campaign language when the request is empty", () => {
    expect(
      resolveUserFacingLanguage({
        currentRequest: "",
        campaignLanguageCode: "fa-IR",
      }),
    ).toMatchObject({
      languageCode: "fa",
      source: "CAMPAIGN",
    });
  });

  it("keeps the first spoken language when a later message uses the other language", () => {
    expect(
      resolveUserFacingLanguage({
        currentRequest: "Please redesign the whole poster in a different layout",
        conversationText: "یک پوستر برای محصول بساز",
      }),
    ).toMatchObject({ languageCode: "fa", source: "CONVERSATION" });
    expect(
      resolveUserFacingLanguage({
        currentRequest: "لطفاً کل پوستر را با چیدمان دیگری دوباره طراحی کن",
        conversationText: "Make a poster for this product",
      }),
    ).toMatchObject({ languageCode: "en", source: "CONVERSATION" });
  });

  it("keeps the first message language when the sheet rule mentions English", () => {
    expect(
      resolveUserFacingLanguage({
        currentRequest: [
          sheetLanguageRule,
          "Do not switch to English unless the user explicitly asks for a new language.",
        ].join("\n"),
        conversationText: "یک بروشور برای محصول بساز",
      }),
    ).toMatchObject({ languageCode: "fa", source: "CONVERSATION" });
    expect(
      resolveUserFacingLanguage({
        currentRequest: "answer in English",
        conversationText: "یک بروشور برای محصول بساز",
      }),
    ).toMatchObject({ languageCode: "en", source: "EXPLICIT_USER_INSTRUCTION" });
  });

  it("changes the chat language only when the user asks", () => {
    expect(
      resolveUserFacingLanguage({
        currentRequest: "از این به بعد انگلیسی حرف بزن",
        conversationText: "یک پوستر برای محصول بساز",
      }),
    ).toMatchObject({ languageCode: "en", source: "EXPLICIT_USER_INSTRUCTION" });
    expect(
      resolveUserFacingLanguage({
        currentRequest: "انگلیسی",
        conversationText: "یک پوستر برای محصول بساز",
      }),
    ).toMatchObject({ languageCode: "fa", source: "CONVERSATION" });
  });

  it("defaults safely to English when no language evidence exists", () => {
    expect(resolveUserFacingLanguage({})).toMatchObject({
      languageCode: "en",
      source: "PLATFORM_DEFAULT",
    });
  });
});

describe("userFacingLanguageContract", () => {
  it("locks Persian chat fields while separating artwork language", () => {
    const contract = userFacingLanguageContract(
      resolveUserFacingLanguage({ currentRequest: "یک تصویر طراحی کن" }),
    );
    const persianSkillReply = skillReplyLanguageInstruction({
      currentRequest: "این بسته‌بندی را توضیح بده",
    });

    expect(persianSkillReply).toContain("مفهوم خلاقانه");
    expect(persianSkillReply).toContain("CHAT_LANGUAGE and ARTWORK_LANGUAGE are separate");
    expect(persianSkillReply).toContain(
      "Do not set ARTWORK_LANGUAGE from CHAT_LANGUAGE",
    );
    expect(persianSkillReply).toContain(
      "That Persian chat copy does not set ARTWORK_LANGUAGE",
    );
    expect(
      skillReplyLanguageInstruction({ currentRequest: "Explain this pack" }),
    ).toContain("Ask every later question in English");
    expect(
      skillReplyLanguageInstruction({ currentRequest: "یک پوستر بساز" }),
    ).toContain("Ask every later question in Persian");
    expect(
      skillReplyLanguageInstruction({
        currentRequest: "yes",
        conversationText: "یک پوستر بساز",
      }),
    ).toContain("taken from the first message");
    expect(
      skillReplyLanguageInstruction({
        currentRequest: "yes",
        conversationText: "یک پوستر بساز",
      }),
    ).toContain("does not choose a different language");
    expect(contract).toContain("CHAT_LANGUAGE=fa");
    expect(contract).toContain("OUTPUT_LANGUAGE=fa");
    expect(contract).toContain("OUTPUT_LOCALE=fa-IR");
    expect(contract).toContain("OUTPUT_DIRECTION=RTL");
    expect(contract).toContain("ARTWORK_LANGUAGE is not controlled by this chat contract");
    expect(contract).toContain("generation_prompt");
    expect(contract).toContain("Do not transcribe that name into Persian script");
  });
});
