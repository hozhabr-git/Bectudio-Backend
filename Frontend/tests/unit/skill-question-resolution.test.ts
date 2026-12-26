import { describe, expect, it } from "vitest";

import {
  chatContextSince,
  conversationAnswerFromOutput,
} from "@/features/agents/runs/schema";
import { agentBrainFeedQueries } from "@/features/agents/runs/llm";
import { skillProductionContract } from "@/features/agents/runs/skill-production-contract";
import {
  alignPromptToCurrentCast,
  applyArtworkLanguage,
  approvedVisualPrompt,
  confirmedVideoScene,
  artworkCopyBeforeLanguage,
  generationHoldQuestion,
  isGenerationConfirmQuestion,
  latestShownScenario,
  keepChosenArtworkCopy,
  scopeRosterAnswer,
  briefProductionSeed,
  creativeBriefApprovalFollowUp,
  creativeChoicePrompt,
  actionForBuildCommand,
  refersToCopywriterWithoutCopy,
  approvedPublicationBuild,
  buildCommandRunsImageSkill,
  publicationContinuePrompt,
  publicationReplyStalled,
  publicationSceneReady,
  replyAsksQuestion,
  chatContinuityInstruction,
  chatTextWithDownloadNotice,
  currentChatTranscript,
  keepOpeningOnSheet,
  repeatsEarlierQuestion,
  dedupeRepeatedSkillReply,
  imageEditPrompt,
  isBuildCommand,
  isImageGenerationRefusal,
  isRepeatedCreativeBrief,
  recoverRefusedGeneration,
  attachPersianUserFacingScene,
  extractChatSuggestions,
  hideChatSuggestionSource,
  presentUserQuestion,
  answeredChoiceFollowUp,
  isRepeatedChoiceQuestion,
  resolveSuggestionInput,
  resolveSuggestionReply,
  scenarioApprovalOptions,
  shouldRetryAfterRepeatedChoice,
  shouldForceProduceAfterBriefApproval,
  visibleChatQuestion,
  parseSkillTurn,
  recoverProductionPrompt,
  deliveredVisualPrompt,
  promptForGenerationHold,
  promptForVideoGenerationHold,
  readyImagePrompt,
  readyVideoPrompt,
  videoDirectorGenerationHold,
  imageFollowUpScenarioHold,
  parseProposedImageBrief,
  promptEditsLatestImage,
  asksForFreshImage,
  visualScenarioHold,
  visibleAgentAnswer,
  skillReadAllowsGeneration,
  skillReplyForConversation,
  conversationMemoryText,
  packSheetHistory,
  toSkillConversationMessages,
} from "@/features/agents/skill-services/question-resolution";
import {
  buildSkillBrainPrefeed,
  buildSkillRuntimeContract,
} from "@/features/agents/skill-services/services";

describe("skill question resolution", () => {
  it("keeps Brand Brain as the initial feed and leaves the skill out of that feed", () => {
    const feed = buildSkillBrainPrefeed({
      agentKey: "VIDEO_GENERATOR",
      brainContext: "Palette: #0B1F3A and #F4EDE4.",
      projectAssetRoster: "characters: Amara",
    });

    expect(feed).toContain("initial input to the skill");
    expect(feed).toContain("#0B1F3A");
    expect(feed).not.toContain("Brand Brain colors to use");
    expect(feed).toContain("characters: Amara");
    expect(feed).toContain("skill instructions stay independent");
    expect(feed).toContain("Follow the skill questions about the user's request");
    expect(feed).toContain("Do not ask which one to use");
    expect(feed).toContain("Do not invent brand, character, product");
    expect(feed).not.toContain("Skill seeder");
    expect(feed).not.toContain("# Director Skill");
  });

  it("searches Brand Brain with the user request and a broader identity query", () => {
    const queries = agentBrainFeedQueries("sofia and leo in a cafe");
    expect(queries).toHaveLength(2);
    expect(queries[0]).toBe("sofia and leo in a cafe");
    expect(queries[1]).toContain("sofia and leo in a cafe");
    expect(queries[1]).toContain("characters");
    expect(queries[1]).toContain("products");
    expect(agentBrainFeedQueries("   ")).toEqual([]);
  });

  it("keeps runtime feed rules out of the skill and still asks about the user request", () => {
    const contract = buildSkillRuntimeContract({ agentKey: "IMAGE_GENERATOR" });
    expect(contract).toContain("not part of the skill");
    expect(contract).toContain("feed only");
    expect(contract).not.toContain("OPTIONS: morning | afternoon | evening | night");
    expect(contract).not.toContain("PROMPT:");
    const production = skillProductionContract(true);
    expect(production).toContain("Ask one question per reply");
    expect(production).toContain("type the answer in chat");
    expect(production).toContain("In every language");
    expect(production).toContain("chat language does not set artwork language");
    expect(
      buildSkillRuntimeContract({ agentKey: "STORY_TELLER" }),
    ).not.toContain("PROMPT:");
  });

  it("asks when the reply is an unanswered skill question", () => {
    expect(
      parseSkillTurn("QUESTION: Directed film or phone-style UGC?", "fallback"),
    ).toEqual({
      kind: "question",
      question: "Directed film or phone-style UGC?",
    });
    expect(parseSkillTurn("Which product is in frame?", "fallback")).toEqual({
      kind: "question",
      question: "Which product is in frame?",
    });
  });

  it("generates only after the chosen model finishes reading the skill", () => {
    expect(
      skillReadAllowsGeneration(
        "PROMPT: A red pack on a white table, no text.",
      ),
    ).toBe(false);
    expect(
      skillReadAllowsGeneration(
        "SKILL_READ: complete\nPROMPT: A red pack on a white table, no text.",
      ),
    ).toBe(true);
    expect(skillReadAllowsGeneration("SKILL_READ: complete\nWhich product?")).toBe(
      false,
    );
  });

  it("waits for the skill read before an image or video prompt can generate", () => {
    const poster = [
      "**Image Prompt**:",
      "A young woman outdoors with Memowell in bright sunlight.",
      "",
      "Now, I will generate the image based on these details. Please hold on for a moment.",
    ].join("\n");
    expect(readyImagePrompt(poster)).toBeNull();
    expect(
      readyImagePrompt(
        "SKILL_READ: complete\nPROMPT: A young woman outdoors with Memowell in bright sunlight.",
      ),
    ).toContain("Memowell");
    expect(
      videoDirectorGenerationHold(
        "SKILLS_KONDORS22_KONDOR_VIDEO_DIRECTOR",
        "ugc",
        [
          { prompt: "یه ویدیو میخوام", answer: "ویدیو برای کدام گروه مخاطب است؟" },
          { prompt: "پزشکان", answer: "ویدیو برای کدام محصول است: memowell، genuwell یا strowell؟" },
          { prompt: "strowell", answer: "Which video format would you prefer: directed or undirected?" },
        ],
        "SKILL_READ: complete\nVIDEO: A doctor holds Strowell in a clinic.",
      ),
    ).toContain("سناریو");
    expect(
      videoDirectorGenerationHold(
        "SKILLS_KONDORS22_KONDOR_VIDEO_DIRECTOR",
        "تایید",
        [
          {
            prompt: "دکتر استروول را در مطب به همکارش نشان می‌دهد و درباره مصرف روزانه حرف می‌زند.",
            answer: "این سناریو مورد تأیید شماست؟ دکتر استروول را در مطب نشان می‌دهیم.",
          },
        ],
        "SKILL_READ: complete\nVIDEO: A doctor shows Strowell in a clinic.",
      ),
    ).toBeNull();
    expect(
      visualScenarioHold({
        kind: "image",
        skillKey: "SKILLS_KONDOR_IMAGE_GENERATOR",
        currentPrompt: "فارسی",
        priorTurns: [{ prompt: "یه تصویر از ممورول", answer: "این تصویر برای کدام مخاطب است؟" }],
        reply: "SKILL_READ: complete\nPROMPT: A doctor holds Memowell in a clinic.",
      }),
    ).toContain("سناریو");
    expect(
      visualScenarioHold({
        kind: "video",
        skillKey: "kondor-video-generator",
        currentPrompt: "ugc",
        priorTurns: [
          { prompt: "یه ویدیو میخوام", answer: "ویدیو برای کدام گروه مخاطب است؟" },
        ],
        reply: "SKILL_READ: complete\nVIDEO: A doctor holds Strowell in a clinic.",
      }),
    ).toContain("سناریو");
    expect(
      visualScenarioHold({
        kind: "image",
        skillKey: "SKILLS_KONDOR_IMAGE_GENERATOR",
        currentPrompt: "تایید",
        priorTurns: [
          {
            prompt: "دکتر ممورول را در مطب به بیمار نشان می‌دهد.",
            answer: "این سناریو مورد تأیید شماست؟ دکتر ممورول را در مطب نشان می‌دهیم.",
          },
        ],
        reply: "SKILL_READ: complete\nPROMPT: A doctor holds Memowell in a clinic.",
      }),
    ).toBeNull();
    expect(
      visualScenarioHold({
        kind: "image",
        skillKey: "SKILLS_KONDOR_IMAGE_GENERATOR",
        currentPrompt:
          "تایید\n\nAttached image @chat-reference (kondor-2.jpeg). Use it as a reference. Match the letter weight, style, size, and panel shape shown in this image. Apply this chat text to that image: تایید",
        priorTurns: [
          {
            prompt: "دکتر ممورول را در مطب به بیمار نشان می‌دهد.",
            answer: "این سناریو مورد تأیید شماست؟ دکتر ممورول را در مطب نشان می‌دهیم.",
          },
        ],
        reply: "SKILL_READ: complete\nPROMPT: A doctor holds Memowell in a clinic.",
      }),
    ).toBeNull();
    expect(
      visualScenarioHold({
        kind: "image",
        skillKey: "skills-kondor-calendar",
        currentPrompt: "تایید",
        priorTurns: [],
        reply: "SKILL_READ: complete\nPROMPT: A calendar page with dated posts.",
      }),
    ).toBeNull();
    const productionBrief = [
      "PRODUCT PHOTO LOCK: paste @memowell and @strowell exactly as supplied.",
      "Scene: a bright, calm interior. The two bottles stand side by side.",
      "Text panel: a colourless frosted panel. Only scale, 90-degree turns and mirroring are allowed.",
    ].join("\n");
    const publicationScenario = visualScenarioHold({
      kind: "image",
      skillKey: "skills-kondor-publication",
      currentPrompt: "تایید",
      priorTurns: [
        {
          prompt: "یه پوستر برای ممورول و استروول می‌خوام",
          answer: "خروجی تصویر باشد یا فایل؟",
        },
      ],
      reply: productionBrief,
      productionText: productionBrief,
    });
    expect(publicationScenario).toContain("سناریو");
    expect(publicationScenario).toContain("یه پوستر برای ممورول و استروول");
    expect(publicationScenario).not.toContain("PRODUCT PHOTO LOCK");
    expect(publicationScenario).not.toContain("Text panel");
    expect(
      visualScenarioHold({
        kind: "image",
        skillKey: "SKILLS_KONDOR_IMAGE_GENERATOR",
        currentPrompt: "تایید",
        priorTurns: [
          {
            prompt: "یه پوستر برای ممورول و استروول می‌خوام",
            answer: "این سناریو مورد تأیید شماست؟ دو بطری کنار هم روی سطح روشن.",
          },
        ],
        reply: productionBrief,
        productionText: productionBrief,
      }),
    ).toBeNull();
    const nightChange = "پس‌زمینه را کاملاً شب و بارانی کن و پزشک تنها بماند";
    const shownScenario = [
      "این سناریو را برای تصویر در نظر می‌گیرم:",
      "",
      "دکتر ممورول را در مطب روشن به بیمار نشان می‌دهد.",
      "",
      "متن پشتیبان: نور روز و گفتگوی آرام.",
      "",
      "این سناریو مورد تأیید شماست؟",
      "OPTIONS: تأیید | نه، تغییر بده",
    ].join("\n");
    expect(
      imageFollowUpScenarioHold({
        skillKey: "IMAGE_GENERATOR",
        currentPrompt: nightChange,
        priorTurns: [
          { prompt: "یه تصویر از ممورول", answer: shownScenario },
          { prompt: "تایید", answer: "Generated 1 image(s) with test." },
        ],
      }),
    ).toBeNull();
    expect(
      imageFollowUpScenarioHold({
        skillKey: "IMAGE_GENERATOR",
        currentPrompt: "تیتر و توضیحات را خودت پیشنهاد بده",
        priorTurns: [
          {
            prompt: "دو مرد و یک زن در تصویر باشند",
            answer: "Generated 1 image(s) with test.",
          },
        ],
      }),
    ).toBeNull();
    expect(
      imageFollowUpScenarioHold({
        skillKey: "IMAGE_GENERATOR",
        currentPrompt: "تیره‌تر",
        priorTurns: [
          { prompt: "یه تصویر از ممورول", answer: shownScenario },
          { prompt: "تایید", answer: "Generated 1 image(s) with test." },
        ],
      }),
    ).toBeNull();
    expect(
      parseProposedImageBrief(
        "عنوان: دو نفر در شهر\nتوضیحات: نور عصر روی خیابان آرام است.\nسناریو: دو مرد و یک زن کنار هم در خیابان راه می‌روند.",
      )?.title,
    ).toBe("دو نفر در شهر");
    expect(
      parseProposedImageBrief(
        "سناریو:\n**دو نفر در شهر**\n**نور عصر روی خیابان آرام است.**\nدو مرد و یک زن کنار هم در خیابان راه می‌روند.",
      ),
    ).toEqual({
      title: "دو نفر در شهر",
      description: "نور عصر روی خیابان آرام است.",
      scenario: "دو مرد و یک زن کنار هم در خیابان راه می‌روند.",
    });
    expect(
      promptEditsLatestImage("پس‌زمینه شب شود", [
        { prompt: "یه تصویر", answer: "Generated 1 image(s) with test." },
      ]),
    ).toBe(true);
    expect(promptEditsLatestImage("یه تصویر", [])).toBe(false);
    expect(asksForFreshImage("یک تصویر جدید از ساحل بساز")).toBe(true);
    expect(
      promptEditsLatestImage("یک تصویر جدید از ساحل", [
        { prompt: "یه تصویر", answer: "Generated 1 image(s) with test." },
      ]),
    ).toBe(false);
    expect(
      promptEditsLatestImage("تأیید", [
        { prompt: "یه تصویر", answer: "Generated 1 image(s) with test." },
        { prompt: "یک تصویر جدید از ساحل", answer: "عنوان: ساحل" },
      ]),
    ).toBe(false);
    expect(
      visualScenarioHold({
        kind: "image",
        skillKey: "IMAGE_GENERATOR",
        currentPrompt: nightChange,
        priorTurns: [
          { prompt: "یه تصویر از ممورول", answer: shownScenario },
          { prompt: "تایید", answer: "Generated 1 image(s) with test." },
        ],
        reply: "SKILL_READ: complete\nPROMPT: A bright clinic, ignore the night request.",
      }),
    ).toBeNull();
    expect(
      approvedVisualPrompt(nightChange, [
        { prompt: "یه تصویر از ممورول", answer: shownScenario },
        { prompt: "تایید", answer: "Generated 1 image(s) with test." },
      ]),
    ).toBeNull();
    expect(imageEditPrompt(nightChange)).toContain(nightChange);
    expect(imageEditPrompt(nightChange)).toContain("exact title and description");
    expect(imageEditPrompt(nightChange)).toContain("Do not write a new scenario");
    expect(imageEditPrompt(nightChange)).not.toContain("سناریو:");
    const confirmedEdit = imageEditPrompt("تایید");
    expect(confirmedEdit).toContain("Apply only this change: تایید");
    expect(confirmedEdit).toContain("exact title and description");
    expect(confirmedEdit).not.toContain("shows this scene");
    expect(confirmedEdit).not.toContain("دکتر ممورول");
    expect(visibleAgentAnswer(productionBrief)).toBe("");
    expect(readyVideoPrompt("VIDEO: A 5 second pack shot in daylight.")).toBeNull();
    expect(
      readyVideoPrompt(
        "SKILL_READ: complete\nVIDEO: A 5 second pack shot in daylight.",
      ),
    ).toContain("pack shot");
  });

  it("keeps a skill step in the chat until the skill emits a production prompt", () => {
    expect(
      parseSkillTurn(
        "PROMPT: A 5-second film in #0B1F3A light, handheld, no text.",
        "fallback",
      ),
    ).toEqual({
      kind: "prompt",
      prompt: "A 5-second film in #0B1F3A light, handheld, no text.",
    });
    expect(
      parseSkillTurn(
        [
          "Concept locked.",
          "PROMPT: A red pack on a white table, no text.",
          "I need access to an image generation tool. Which tool should I use?",
        ].join("\n"),
        "fallback",
      ),
    ).toEqual({
      kind: "prompt",
      prompt: "A red pack on a white table, no text.",
    });
    expect(
      parseSkillTurn(
        "A 5-second film. Warm practical light. The pack rests on the table. No on-screen text.",
        "fallback",
      ),
    ).toEqual({
      kind: "reply",
      reply:
        "A 5-second film. Warm practical light. The pack rests on the table. No on-screen text.",
    });
  });

  it("treats a markdown production marker as the image prompt", () => {
    expect(
      parseSkillTurn(
        [
          "# Graphic",
          "",
          "Generating Image 1 now.",
          "",
          "**PROMPT:**",
          "",
          "Beachside café terrace, saffron chair, no text.",
          "",
          "[Image generation in progress via Higgsfield GPT Image 2.5]",
          "",
          "Unfortunately the tool is unavailable.",
        ].join("\n"),
        "fallback",
      ),
    ).toEqual({
      kind: "prompt",
      prompt: "Beachside café terrace, saffron chair, no text.",
    });
  });

  it("writes the skill title only on the first reply", () => {
    expect(skillReplyForConversation("# Graphic\n\nPalette locked.", true)).toBe(
      "# Graphic\n\nPalette locked.",
    );
    expect(skillReplyForConversation("# Graphic\n\nPalette locked.", false)).toBe(
      "Palette locked.",
    );
    expect(
      skillReplyForConversation("# Director Skill\n\nOne film.", false),
    ).toBe("One film.");
  });

  it("uses an earlier production prompt when the latest reply only reports a tool failure", () => {
    expect(
      recoverProductionPrompt(
        "[Image generation in progress via Higgsfield GPT Image 2.5]\n\nUnfortunately the tool is unavailable.",
        [
          {
            prompt: "A beach café.",
            answer: "**PROMPT:**\n\nBeachside café terrace, saffron chair.",
          },
        ],
      ),
    ).toBe("Beachside café terrace, saffron chair.");
  });

  it("keeps the current chat, including chosen sheets, for the next turn", () => {
    const memory = conversationMemoryText(
      [
        { prompt: "Leo in the gym", answer: "QUESTION: What copy?" },
        { prompt: "Stay fresh", answer: "Using @Leo and the bottle." },
      ],
      "Make it warmer",
    );
    expect(memory).toContain("Leo in the gym");
    expect(memory).toContain("Stay fresh");
    expect(memory).toContain("@Leo");
    expect(memory).toContain("Make it warmer");
  });

  it("keeps earlier answers so the next skill question can use them", () => {
    expect(
      toSkillConversationMessages([
        {
          prompt: "Film a morning pour.",
          answer: "QUESTION: Directed or UGC?",
        },
        { prompt: "Directed.", answer: "" },
      ]),
    ).toEqual([
      { role: "user", content: "Film a morning pour." },
      { role: "assistant", content: "QUESTION: Directed or UGC?" },
      { role: "user", content: "Directed." },
    ]);
  });

  it("summarizes a long sheet and keeps the latest turns", () => {
    const turns = Array.from({ length: 12 }, (_, index) => ({
      prompt: `Question ${index}`,
      answer: `Answer ${index}`,
    }));
    const packed = packSheetHistory(turns);
    expect(packed).toHaveLength(9);
    expect(packed[0]?.prompt).toContain("Summary of earlier messages");
    expect(packed[0]?.prompt).toContain("Question 0");
    expect(packed[0]?.prompt).toContain("Answer 3");
    expect(packed.at(-1)?.prompt).toBe("Question 11");
    const messages = toSkillConversationMessages(turns);
    expect(messages[0]?.content).toContain("Summary of earlier messages");
    expect(messages.at(-1)?.content).toBe("Answer 11");
    const scenario = `${"A. Story one with a beat sheet. ".repeat(300)}\nB. Story two.\nChoose A or B`;
    expect(
      toSkillConversationMessages([{ prompt: "Three directions", answer: scenario }]).at(-1)
        ?.content,
    ).toBe(scenario);
    const overflow = packSheetHistory(
      Array.from({ length: 210 }, (_, index) => ({
        prompt: `Turn ${index}`,
        answer: `Reply ${index}`,
      })),
    );
    expect(overflow[0]?.prompt).not.toContain("Turn 0\n");
    expect(overflow[0]?.prompt).toContain("Turn 10");
    expect(overflow.at(-1)?.prompt).toBe("Turn 209");
  });

  it("turns product, time, audience, and format choices into clickable offers", () => {
    expect(
      extractChatSuggestions(
        [
          "I need to clarify a few details to create the right visual:",
          "",
          "Deliverable format — Is this for social media, a campaign poster, advertising, editorial, or another use?",
          "Copy — What words should appear?",
        ].join("\n"),
      ),
    ).toEqual([
      {
        label: "Deliverable format",
        options: [
          "social media",
          "campaign poster",
          "advertising",
          "editorial",
        ],
      },
    ]);
    expect(extractChatSuggestions("QUESTION: Directed or UGC?")).toEqual([]);
    expect(
      extractChatSuggestions(
        "QUESTION: این صحنه در چه زمانی از روز است؟\nOPTIONS: صبح | بعدازظهر | عصر",
      ),
    ).toEqual([{ label: "", options: ["صبح", "بعدازظهر", "عصر"] }]);
    expect(
      presentUserQuestion(
        "QUESTION: What time of day is this?\nOPTIONS: morning | afternoon | evening",
      ),
    ).toBe("What time of day is this?");
    expect(
      extractChatSuggestions(
        "QUESTION: Which deliverable?\nOPTIONS: social media | campaign poster | advertising",
      ),
    ).toEqual([
      {
        label: "",
        options: ["social media", "campaign poster", "advertising"],
      },
    ]);
    expect(
      presentUserQuestion(
        "QUESTION: Which deliverable?\nOPTIONS: social media | campaign poster",
      ),
    ).toBe("Which deliverable?");
    expect(
      hideChatSuggestionSource(
        "لطفاً از گزینه‌های زیر انتخاب کنید:\nOPTIONS: کت سفید | لباس کار",
      ),
    ).toBe("گزینه‌ها: کت سفید، لباس کار");
    expect(
      extractChatSuggestions(
        [
          "آیا تغییر خاصی برای پزشک مانند لباس یا اکسسوری مدنظر دارید، یا باید به همان شکل پزشکی (کت سفید یا لباس کار پزشکی) باشد؟",
          "تغییر خاص",
          "همان شکل پزشکی",
        ].join("\n"),
      ),
    ).toEqual([]);
    expect(
      presentUserQuestion(
        [
          "آیا تغییر خاصی برای پزشک مانند لباس یا اکسسوری مدنظر دارید، یا باید به همان شکل پزشکی (کت سفید یا لباس کار پزشکی) باشد؟",
          "تغییر خاص",
          "همان شکل پزشکی",
        ].join("\n"),
      ),
    ).toContain("تغییر خاص");
  });

  it("keeps format and platform choice lists as clickable buttons", () => {
    const message = [
      "Also, what is the deliverable format and dimensions?",
      "OPTIONS: Instagram Post | Instagram Story | Square Post | Landscape Banner",
    ].join("\n");

    expect(extractChatSuggestions(message)).toEqual([
      {
        label: "",
        options: [
          "Instagram Post",
          "Instagram Story",
          "Square Post",
          "Landscape Banner",
        ],
      },
    ]);
    expect(presentUserQuestion(message)).toContain(
      "Also, what is the deliverable format and dimensions?",
    );
    expect(presentUserQuestion(message)).not.toContain("OPTIONS:");
  });

  it("keeps the first and later questions on the sheet", () => {
    const previous = process.env.CHAT_ITEM_SUGGESTIONS;
    process.env.CHAT_ITEM_SUGGESTIONS = "true";
    const message = [
      "کدام محصول را انتخاب می‌کنی؟",
      "OPTIONS: genuwell | memowell | strowell",
      "کدام مخاطب؟",
      "OPTIONS: پزشکان | بیماران",
      "کدام فرمت خروجی؟",
      "OPTIONS: پست اینستاگرام | استوری اینستاگرام",
    ].join("\n");
    try {
      const shown = visibleChatQuestion(message);
      expect(shown).toContain("کدام محصول را انتخاب می‌کنی؟");
      expect(shown).toContain("کدام مخاطب؟");
      expect(shown).toContain("کدام فرمت خروجی؟");
      expect(shown).not.toContain("OPTIONS:");
      expect(presentUserQuestion(message)).toContain("کدام مخاطب؟");
    } finally {
      if (previous === undefined) delete process.env.CHAT_ITEM_SUGGESTIONS;
      else process.env.CHAT_ITEM_SUGGESTIONS = previous;
    }
  });

  it("maps typed suggestion fill-ins onto the canonical option labels", () => {
    const products = ["memowell", "strowell", "genuwell"];
    const audience = [
      "پزشکان و متخصصان",
      "بیماران",
      "همراهان و مراقبان بیمار",
      "افراد سلامت‌محور و علاقه‌مند به تندرستی",
    ];

    expect(resolveSuggestionInput("2", products)).toBe("strowell");
    expect(resolveSuggestionInput("Memowell", products)).toBe("memowell");
    expect(resolveSuggestionInput("بیماران", audience)).toBe("بیماران");
    expect(resolveSuggestionInput("گزینه ۱", products)).toBe("memowell");
    expect(
      resolveSuggestionReply([], "memo", products, "، "),
    ).toBe("memowell");
    expect(
      resolveSuggestionReply(["strowell"], "memowell", products, "، "),
    ).toBe("strowell، memowell");
  });

  it("accepts custom audience answers and blocks re-asking the same choice", () => {
    const priorAudience = [
      "QUESTION: مخاطب اصلی این تصویر کدام گروه است؟",
      "OPTIONS: پزشکان و متخصصان | بیماران | همراهان و مراقبان بیمار | افراد سلامت‌محور و علاقه‌مند به تندرستی",
    ].join("\n");
    const turns = [{ prompt: "یه پوستر بده", answer: priorAudience }];

    expect(answeredChoiceFollowUp("ورزشکاران", turns)).toContain(
      "ورزشکاران",
    );
    expect(answeredChoiceFollowUp("ورزشکاران", turns)).toMatch(
      /Accept that answer|custom typed/i,
    );
    expect(
      isRepeatedChoiceQuestion(
        "QUESTION: مخاطب اصلی این تصویر کدام گروه است؟\nOPTIONS: پزشکان و متخصصان | بیماران",
        priorAudience,
      ),
    ).toBe(true);
    expect(
      shouldRetryAfterRepeatedChoice({
        currentPrompt: "ورزشکاران",
        priorTurns: turns,
        reply: priorAudience,
      }),
    ).toBe(true);
  });

  it("keeps generating when the skill returns a final image prompt", () => {
    const reply = [
      "## Creative Concept",
      "تصویری از یک معلم در فضای طبیعی که دانش آموزان در حال یادگیری هستند.",
      "",
      "## Final Image Prompt",
      "Create an engaging scene of a teacher in a natural setting with students actively participating in outdoor learning.",
    ].join("\n");

    expect(deliveredVisualPrompt(reply)).toContain("teacher in a natural setting");
    expect(
      promptForGenerationHold(
        "لحظه‌ای صبر کنید تا تصویر با افزودن محصولات Strowell و Genuwell ایجاد شود.",
        [{ prompt: "معلم در طبیعت با دانش آموزان", answer: "" }],
        "Strowell — @strowell، Genuwell — @genuwell",
      ),
    ).toContain("Strowell — @strowell");
    expect(
      promptForGenerationHold(
        [
          "تصویر کمپین بلک فرایدی با محصولات Genuwell و Strowell و تم سیاه و زرد اکنون در حال تولید است. لطفاً یک لحظه صبر کنید تا نتیجه تولید به دست بیاید.",
          "",
          "به محض آماده شدن تصویر، به شما اطلاع می‌دهم.",
        ].join("\n"),
        [],
        "کمپین بلک فرایدی با Genuwell و Strowell",
      ),
    ).toContain("Genuwell");
    expect(
      promptForGenerationHold("لطفاً بفرمایید که فرمت خروجی کدام است؟", [], "کودکان"),
    ).toBeNull();
    expect(
      promptForVideoGenerationHold(
        [
          "سناریو شما به این شکل تنظیم شده است:",
          "",
          "مخاطب: بیماران",
          "محصول: مموریول",
          "فرمت: تیزر",
          "حالا مرحله بعدی اینه که ویدیو رو طراحی کنم. لطفاً یک لحظه صبر کنید.",
        ].join("\n"),
        [],
        "تیزر مموریول برای بیماران",
      ),
    ).toContain("مموریول");
    expect(
      promptForVideoGenerationHold(
        [
          "سناریو شما به این شکل تنظیم شده است:",
          "",
          "مخاطب: بیماران",
          "محصول: مموریول",
          "فرمت: تیزر",
          "حالا مرحله بعدی اینه که ویدیو رو طراحی کنم. لطفاً یک لحظه صبر کنید.",
        ].join("\n"),
        [],
        "تیزر مموریول برای بیماران",
      ),
    ).not.toContain("صبر کنید");
    expect(deliveredVisualPrompt("QUESTION: فرمت خروجی کدام است؟")).toBeNull();
    const scenario = [
      "مفهوم خلاقانه: تصویر یک مرد را در کوهستان نشان می‌دهد.",
      "",
      "پرامپت نهایی تصویر:",
      "\"Create an image of a male patient consulting with a healthcare professional in a serene mountainous setting.\"",
    ].join("\n");
    expect(presentUserQuestion(scenario)).not.toContain("Create an image");
    expect(
      presentUserQuestion(
        "SKILL_READ: complete\nPROMPT: Create an urban street scene where Amara and Mateo are drinking Vantori Zero.",
      ),
    ).toBe("");
    expect(presentUserQuestion(scenario)).toContain("مفهوم خلاقانه");
    expect(presentUserQuestion(scenario)).not.toContain("مورد تأیید شماست");
    expect(scenarioApprovalOptions(scenario)).toEqual([]);
    expect(
      approvedVisualPrompt("تأیید می‌کنم", [{ prompt: "کوهستان", answer: scenario }]),
    ).toContain("male patient");
    expect(
      approvedVisualPrompt("تأیید می‌کنم", [{ prompt: "کوهستان", answer: scenario }]),
    ).toContain("کوهستان");
    const revised = [
      "مفهوم خلاقانه: فقط یک پزشک در کوهستان.",
      "",
      "PROMPT: A single doctor in the mountains.",
    ].join("\n");
    expect(
      approvedVisualPrompt("تأیید می‌کنم", [
        { prompt: "کوهستان", answer: scenario },
        { prompt: "یکی را حذف کن", answer: revised },
      ]),
    ).toContain("A single doctor in the mountains.");
    expect(
      approvedVisualPrompt("تأیید می‌کنم", [
        { prompt: "کوهستان", answer: scenario },
        { prompt: "یکی را حذف کن", answer: revised },
      ]),
    ).toContain("فقط یک پزشک در کوهستان");
    expect(
      approvedVisualPrompt("تأیید می‌کنم", [
        { prompt: "کوهستان", answer: scenario },
        { prompt: "یکی را حذف کن", answer: "سناریو را عوض کردم، بدون پرامپت جدید." },
      ]),
    ).toBeNull();
    const layout =
      "لطفاً یک طرح بصری جدید برای تصویر به‌روزرسانی شده ایجاد کنید که محصولات Genuwell، Memowell و Strowell به درستی در کنار هم قرار گرفته‌اند. لایه‌بندی را به‌صورت مناسب تنظیم کنید.";
    expect(isBuildCommand("بساز")).toBe(true);
    expect(isBuildCommand("بسازش")).toBe(true);
    expect(buildCommandRunsImageSkill("SKILLS_PLUGIN_KONDOR_COPYWRITER", "SECURE_CHAT")).toBe(
      false,
    );
    expect(buildCommandRunsImageSkill("SKILLS_PLUGIN_KONDOR_CAMPAIGN", "SECURE_CHAT")).toBe(
      false,
    );
    expect(
      buildCommandRunsImageSkill("SKILLS_PLUGIN_KONDOR_IMAGE_GENERATOR", "SECURE_CHAT"),
    ).toBe(true);
    expect(buildCommandRunsImageSkill(null, "IMAGE_GENERATOR")).toBe(true);
    const copywriterPointer = [
      "متشکرم! مخاطب شما بیماران و متخصصان است.",
      "حالا برای تکمیل پوستر، نیاز به کپی داریم که باید از طریق متخصص کپی‌رایتینگ برند Kondor تهیه شود.",
    ].join("\n");
    expect(refersToCopywriterWithoutCopy(copywriterPointer)).toBe(true);
    expect(
      actionForBuildCommand("بسازش", [
        { prompt: "بیماران و متخصصان", answer: copywriterPointer },
      ]),
    ).toBeNull();
    expect(actionForBuildCommand("بساز", [{ prompt: layout, answer: "" }])?.prompt).toContain(
      "Genuwell",
    );
    expect(
      actionForBuildCommand("بساز", [
        {
          prompt: "یک پوستر ساحلی",
          answer:
            "در یک روز آفتابی، یک پیرمرد و پیرزن در پارکی زیبا در حال پیاده‌روی هستند و سه محصول Genuwell، Memowell و Strowell کنار آن‌ها چیده شده است.",
        },
      ])?.kind,
    ).toBe("scene");
    expect(
      isImageGenerationRefusal(
        "متاسفم، اما به‌عنوان یک مدل متنی، نمی‌توانم تصاویر را بسازم یا ویرایش کنم. خوشحال می‌شوم کمک کنم!",
      ),
    ).toBe(true);
    const posterRefusal = [
      "متاسفانه نمی‌توانم پوستر را تولید کنم. اما می‌توانم همه اطلاعات و جزئیات لازم را برای شما تهیه کنم تا خودتان طراحی کنید.",
      "",
      'شعار تبلیغاتی: "تمرکز و خلاقیت در هر سنی با ممول"',
      "",
      'تیتر: "تقویت حافظه و سلامت مغز با ممول"',
      "",
      'متن: "با فرمول منحصر به فرد ممول، به یادآوری بهتر و خلاقیت بیشتر دست یابید."',
    ].join("\n");
    expect(isImageGenerationRefusal(posterRefusal)).toBe(true);
    const recoveredPoster = recoverRefusedGeneration(
      "پوستر ممول بساز",
      [],
      posterRefusal,
    );
    expect(recoveredPoster?.kind).toBe("scene");
    expect(recoveredPoster?.prompt).toContain("شعار تبلیغاتی");
    expect(recoveredPoster?.prompt).toContain("ممول");
    expect(imageEditPrompt("remove the bottle")).toContain("attached current image");
    expect(imageEditPrompt("remove the bottle")).toContain("exact title and description");
    expect(imageEditPrompt("remove the bottle")).toContain("product logo");
    expect(
      isImageGenerationRefusal(
        "It appears I'm unable to execute the image generation directly at this moment. However, I can help you craft the prompt.",
      ),
    ).toBe(true);
    expect(
      alignPromptToCurrentCast({
        prompt: "Parisa, Arash, and Mateo walk on the beach.",
        scene: "Parisa and Arash walk on the beach.",
        userMessages: ["Parisa, Arash, Mateo", "Mateo را حذف کن"],
        names: ["Parisa", "Arash", "Mateo"],
      }),
    ).toBe("Parisa, Arash, and walk on the beach.");
    const unnamedCast = alignPromptToCurrentCast({
      prompt: "Leo and Sophia stand beside the bottle.",
      scene: "Leo and Sophia stand beside the bottle.",
      userMessages: ["یک پوستر از محصول بساز"],
      names: ["Leo", "Sophia"],
    });
    expect(unnamedCast).not.toContain("Leo");
    expect(unnamedCast).not.toContain("Sophia");
    expect(unnamedCast).toContain("did not name or choose a character");
    const askedDoctor = alignPromptToCurrentCast({
      prompt: "Dr stands beside the pack.",
      scene: "Dr stands beside the pack.",
      userMessages: ["دکتر را کنار محصول بگذار"],
      names: ["dr", "Leo"],
    });
    expect(askedDoctor).toContain("Dr");
    expect(askedDoctor).not.toContain("did not name or choose a character");
    const approvedDoctor = alignPromptToCurrentCast({
      prompt: "Dr stands beside the pack.",
      scene: "Dr stands beside the pack.",
      userMessages: ["تایید"],
      names: ["dr"],
    });
    expect(approvedDoctor).not.toContain("Dr");
    expect(approvedDoctor).toContain("did not name or choose a character");
    const requestedDoctor = alignPromptToCurrentCast({
      prompt: "Dr stands beside the pack.",
      scene: "Dr stands beside the pack.",
      userMessages: ["خانم دکتر کنار محصول باشد", "تایید"],
      names: ["dr"],
    });
    expect(requestedDoctor).toContain("Dr");
    expect(requestedDoctor).not.toContain("did not name or choose a character");
    expect(
      approvedVisualPrompt("نه، تغییر بده", [{ prompt: "کوهستان", answer: scenario }]),
    ).toBeNull();
    const streetBrief = [
      "**مفهوم خلاقانه:** زندگی روزمره در خیابان",
      "",
      "**تیتر انتخاب‌شده:** لحظات شیرین در خیابان",
      "",
      "**متن پشتیبان:** این تصویر نمایشگر تعاملات گرم بین نسل‌ها است.",
      "",
      "**حدود ادعا:** این تصویر نمای بصری زندگی روزمره است و ادعای درمانی ندارد.",
      "",
      "آیا تنظیمات دیگری برای کاتالوگ یا تصویر می‌خواهید؟",
    ].join("\n");
    const chosen = creativeChoicePrompt(
      "تیتر انتخاب‌شده: لحظات شیرین در خیابان\nزندگی همین‌جا است",
      [{ prompt: "خیابان", answer: streetBrief }],
    );
    expect(chosen).toContain("زندگی همین‌جا است");
    expect(chosen).toContain("لحظات شیرین در خیابان");
    expect(chosen).toContain("تعاملات گرم");
    expect(chosen).toContain("chat wording");
    expect(chosen).toContain("not chat language");
    expect(
      creativeChoicePrompt("تیتر انتخاب‌شده: لحظات شیرین در خیابان", [
        {
          prompt: "خیابان",
          answer: `${streetBrief}\nنسبت تصویر را انتخاب کنید؟`,
        },
      ]),
    ).toBeNull();
    expect(
      deliveredVisualPrompt(
        [
          "پرامپت نهایی تصویر:",
          "An elderly man, a child, and a woman sharing a sweet moment on a street.",
          "",
          "آیا نیاز به تنظیمات دیگری دارید؟",
        ].join("\n"),
      ),
    ).toContain("sweet moment on a street");
  });

  it("keeps a prose question as text when یا is inside the sentence", () => {
    const message =
      "QUESTION: آیا می‌خواهید تصویری از یک شخصیت خاص یا از یک محصول خاص در کنار ساحل و در حال نوشیدن داشته باشید؟";

    expect(extractChatSuggestions(message)).toEqual([]);
    expect(presentUserQuestion(message)).toBe(
      "آیا می‌خواهید تصویری از یک شخصیت خاص یا از یک محصول خاص در کنار ساحل و در حال نوشیدن داشته باشید؟",
    );
    expect(extractChatSuggestions("فرمت یا پلتفرم این کپی چیست؟")).toEqual([]);
    expect(presentUserQuestion("SKILL_READ")).toBe("");
    expect(presentUserQuestion("SKILL_READ: complete")).toBe("");
    expect(presentUserQuestion("SKILL_READ during publication")).toBe("");
    expect(presentUserQuestion("The story is ready.\nSKILL_READ: complete")).toBe(
      "The story is ready.",
    );
    const repeatedReview = [
      "#### preflight",
      "- لوگو رسمی و بدون بازطراحی استفاده شود",
      "",
      "### Preflight مشترک مجموعه",
      "- تفاوت پیام بین استوری ۱ و ۲ واضح بماند",
      "- نور، رنگ، پنل و زبان بصری هماهنگ ولی غیرتکراری باشند",
      "- لوگو رسمی و بدون بازطراحی استفاده شود",
      "- هیچ claim اضافه، متن اضافه یا عنصر خارج از بریف وارد نشود",
      "- بررسی نهایی هم در اندازه کاربرد دیجیتال و هم نمای نزدیک چاپ انجام شود",
    ].join("\n");
    expect(presentUserQuestion(repeatedReview)).not.toContain("Preflight مشترک");
    expect(presentUserQuestion(repeatedReview)).not.toContain("تفاوت پیام بین استوری");
    expect(scenarioApprovalOptions(repeatedReview)).toEqual([]);
    expect(presentUserQuestion("فرمت یا پلتفرم این کپی چیست؟")).toBe(
      "فرمت یا پلتفرم این کپی چیست؟",
    );
  });

  it("keeps a short Persian question visible and offers its choices", () => {
    const message = [
      "QUESTION: این تصویر برای کدام محصول است؟",
      "1. Memowell — @memowell",
      "2. Strowell — @strowell",
      "3. Genuwell — @genuwell",
    ].join("\n");

    expect(presentUserQuestion(message)).toBe("این تصویر برای کدام محصول است؟");
    expect(extractChatSuggestions(message).flatMap((group) => group.options)).toEqual([
      "memowell",
      "strowell",
      "genuwell",
    ]);
    expect(
      presentUserQuestion(
        [
          "Creative Concept",
          "تصویری از یک معلم در فضای طبیعی.",
          "",
          "Selected Headline",
          "\"یادگیری در طبیعت\"",
          "",
          "Final Image Prompt",
          "Create an engaging scene of a teacher in a natural setting with students actively participating in outdoor learning.",
          "PROMPT: English production prompt for the image model.",
        ].join("\n"),
      ),
    ).toBe(
      [
        "مفهوم خلاقانه",
        "تصویری از یک معلم در فضای طبیعی.",
        "",
        "تیتر انتخاب‌شده",
        "\"یادگیری در طبیعت\"",
      ].join("\n"),
    );
    const englishOnly = [
      "SKILL_READ: complete",
      "PROMPT: Create a beachside scene showing a character holding and sipping a compact 250 ml amber Vantori Magnesium bottle. The character should be diverse and embody a natural, relaxed UAE lifestyle, showcasing a real refreshment moment. Ensure the bottle appears cold, with visible condensation, and the setting reflects a sunny beach atmosphere. The product label must be clearly readable.",
    ].join("\n");
    const persianScene =
      "صحنه‌ای کنار ساحل در نور آفتاب: شخصیتی آرام بطری کهربایی فشرده ۲۵۰ میلی‌لیتری Vantori Magnesium را در دست دارد و از آن می‌نوشد. بطری سرد است و قطرات شبنم روی شیشه دیده می‌شود. برچسب محصول واضح و خوانا می‌ماند.";
    const localizedScenario = attachPersianUserFacingScene(
      englishOnly,
      persianScene,
    );
    expect(presentUserQuestion(localizedScenario)).toContain("کنار ساحل");
    expect(presentUserQuestion(localizedScenario)).not.toContain("مورد تأیید شماست");
    expect(presentUserQuestion(localizedScenario)).not.toContain(
      "Does this scenario look right",
    );
    expect(presentUserQuestion(localizedScenario)).not.toContain(
      "Create a beachside scene",
    );
    expect(scenarioApprovalOptions(localizedScenario)).toEqual([]);
    expect(deliveredVisualPrompt(localizedScenario)).toContain(
      "250 ml amber Vantori Magnesium bottle",
    );
    expect(
      approvedVisualPrompt("تأیید می‌کنم", [
        { prompt: "یک تصویر ساحلی", answer: localizedScenario },
      ]),
    ).toContain("visible condensation");
    expect(presentUserQuestion("QUESTION: Who is this for?")).toBe(
      "Who is this for?",
    );
    expect(
      presentUserQuestion(
        "QUESTION: متن روی تصویر به زبان فارسی باشد یا انگلیسی؟",
      ),
    ).toBe("متن روی تصویر به زبان فارسی باشد یا انگلیسی؟");
    expect(extractChatSuggestions(message)).toEqual([
      {
        label: "",
        options: ["memowell", "strowell", "genuwell"],
      },
    ]);
  });

  it("dedupes repeated creative briefs and forces produce after تایید", () => {
    const brief = [
      "برای روزهای پرمسئولیت، همراهی آگاهانه مهم است.",
      "",
      "متن پشتیبان",
      "مراقبت بهتر از یک تصمیم آگاهانه شروع می‌شود. این پیام باید فقط با اطلاعات تأییدشده همان محصول، همان بازار و همان کاربرد مجاز نهایی‌سازی شود.",
      "",
      "محدودیت‌های ادعا",
      "ادعاهای Strowell و Genuwell نباید در یک پیام عمومی با هم ترکیب شوند.",
      "هیچ ادعای درمانی، تسکین فوری، before/after یا نتیجه‌گیری قطعی از بهبود نباید اضافه شود.",
      "هر ادعای علمی، کمی، ایمنی یا عملکردی باید به منبع تأییدشده همان محصول و همان بازار متصل باشد.",
      "[LOCAL REGULATORY REVIEW REQUIRED]",
    ].join("\n");
    const repeated = `${brief}\n\n${brief.replaceAll(
      /^(متن پشتیبان|محدودیت‌های ادعا)$/gm,
      "",
    )}`;
    const deduped = dedupeRepeatedSkillReply(repeated);
    expect(deduped).toContain("متن پشتیبان");
    expect(deduped.match(/مراقبت بهتر از یک تصمیم آگاهانه/g)).toHaveLength(1);
    expect(scenarioApprovalOptions(brief)).toEqual(["تایید", "نه، تغییر بده"]);
    expect(
      creativeBriefApprovalFollowUp("تایید", [
        { prompt: "پوستر", answer: brief },
      ]),
    ).toContain("Do not repeat");
    expect(
      isRepeatedCreativeBrief(
        brief.replaceAll(/^(متن پشتیبان|محدودیت‌های ادعا)$/gm, ""),
        brief,
      ),
    ).toBe(true);
    expect(
      shouldForceProduceAfterBriefApproval({
        currentPrompt: "تایید",
        priorTurns: [{ prompt: "پوستر", answer: brief }],
        reply: brief,
      }),
    ).toBe(true);
    expect(briefProductionSeed([{ prompt: "پوستر", answer: brief }])).toContain(
      "Selected headline",
    );
    expect(briefProductionSeed([{ prompt: "پوستر", answer: brief }])).toContain(
      "Supporting copy",
    );
    expect(briefProductionSeed([{ prompt: "پوستر", answer: brief }])).toContain(
      "Claim limits",
    );
  });

  it("writes the publication after approval instead of asking the same questions", () => {
    const questions = "زبان خروجی انگلیسی باشد یا فارسی؟";
    const prior = [{ prompt: "دو استوری برای نمایشگاه", answer: questions }];
    const instruction = publicationContinuePrompt(
      "skills-kondor-publication",
      "تایید",
    );
    expect(instruction).toContain("Do not ask them again");
    expect(instruction).toContain("finished publication");
    expect(instruction).toContain("Do not write SKILL_READ");
    expect(
      publicationContinuePrompt("skills-kondor-copywriter", "تایید"),
    ).toBeNull();
    expect(replyAsksQuestion(questions)).toBe(true);
    expect(
      replyAsksQuestion(
        "### ProductionBrief\nHeadline: Meet us\nSupporting copy: Visit the booth.",
      ),
    ).toBe(false);
    expect(repeatsEarlierQuestion(questions, prior)).toBe(true);
    expect(
      repeatsEarlierQuestion("تیتر استوری اول چیست؟", prior),
    ).toBe(false);
    expect(
      publicationReplyStalled(
        "skills-kondor-publication",
        "تایید",
        questions,
        prior,
      ),
    ).toBe(true);
    expect(
      publicationReplyStalled(
        "skills-kondor-publication",
        "تایید",
        "### ProductionBrief\nHeadline: Meet us\nSupporting copy: Visit the booth.",
        prior,
      ),
    ).toBe(false);
    expect(
      buildCommandRunsImageSkill("skills-kondor-publication", "SECURE_CHAT"),
    ).toBe(false);
    const story = [
      "### ProductionBrief",
      "Headline: Meet us at the exhibition booth with Genuwell.",
      "Supporting copy: Visit Kondor Pharma and see the three products in person.",
    ].join("\n");
    const brief = `${story}\n\n${story.replace("Meet us", "Season greetings")}`;
    expect(
      approvedPublicationBuild("skills-kondor-publication", "تایید", [
        { prompt: "دو استوری", answer: brief },
      ]),
    ).toMatchObject({ count: 1 });
    expect(
      approvedPublicationBuild("skills-kondor-publication", "تایید", prior),
    ).toBeNull();
    expect(publicationSceneReady(brief)).toBe(true);
    expect(publicationSceneReady(questions)).toBe(false);
  });

  it("answers a product question with products only", () => {
    const answer = [
      "محصولات این مهارت این‌ها هستند: Genuwell، Strowell، Memowell",
      "",
      "کاراکتر موجود: @dr",
      "",
      "سایزهای مرجع محصول: @Genuwell (1)، @Memowell",
    ].join("\n");
    const scoped = scopeRosterAnswer(answer, "چه محصولاتی دارید ؟");
    expect(scoped).toContain("Genuwell، Strowell، Memowell");
    expect(scoped).not.toContain("کاراکتر");
    expect(scoped).not.toContain("سایزهای");
  });

  it("starts from a confirmed title, description, and scenario without another generation question", () => {
    const answer = [
      "**عنوان:** Steady Days, Supported",
      "",
      "**توضیحات:** Memowell and Strowell, alongside your care plan.",
      "",
      "**سناریو:** یک اتاق روشن و آرام با نور فراوان روز و زمینه‌ی غالب سفید.",
      "",
      "اگر این عنوان، توضیحات و سناریو را تأیید می‌کنید، بنویسید «تأیید».",
    ].join("\n");
    const prior = [{ prompt: "پوستر بساز", answer }];
    const scene = approvedVisualPrompt("تأیید", prior);
    expect(scene).toContain("Steady Days, Supported");
    expect(scene).toContain("Memowell and Strowell, alongside your care plan.");
    expect(scene).toContain("یک اتاق روشن و آرام");
    expect(scene).not.toContain("اگر این عنوان");
    const stacked = [
      "QUESTION: سناریو را برای ویدیوی ۵ ثانیه‌ای فشرده کردم.",
      "",
      "**عنوان**",
      "Care, one calm step at a time.",
      "",
      "**توضیحات**",
      "Kondor, the Scientific Guide.",
      "",
      "**سناریو**",
      "تیزر ۵ ثانیه‌ای در حیاط بیمارستان. بیمار Memowell و بیمار Strowell.",
      "- **۳٫۵–۵ ثانیه:** فریم پایانی. یک پنل شیشه‌ای مات و عنوان انگلیسی.",
    ].join("\n");
    const stackedScene = approvedVisualPrompt("تایید", [
      { prompt: "ویدیو ۵ ثانیه", answer: stacked },
    ]);
    expect(stackedScene).toContain("Care, one calm step at a time.");
    expect(stackedScene).toContain("Kondor, the Scientific Guide.");
    expect(stackedScene).toContain("حیاط بیمارستان");
    expect(stackedScene).toContain("پنل شیشه‌ای");
    expect(stackedScene).not.toContain("QUESTION:");
    expect(
      confirmedVideoScene("تایید", [{ prompt: "ویدیو ۵ ثانیه", answer: stacked }]),
    ).toContain("حیاط بیمارستان");
    expect(
      confirmedVideoScene("English", [
        { prompt: "ویدیو ۵ ثانیه", answer: stacked },
        { prompt: "تأیید", answer: "QUESTION: متن روی ویدیو فارسی باشد یا انگلیسی؟" },
      ]),
    ).toContain("حیاط بیمارستان");
    expect(
      confirmedVideoScene("English", [{ prompt: "ویدیو ۵ ثانیه", answer: stacked }]),
    ).toBeNull();
    expect(latestShownScenario(prior)).toContain("Steady Days, Supported");
    expect(
      isGenerationConfirmQuestion(
        "QUESTION: عنوان، توضیحات و سناریو تأیید شد. آیا تولید تصویر پوستر را با همین مشخصات تأیید می‌کنید؟ برای شروع تولید بنویسید «تأیید».",
      ),
    ).toBe(true);
    expect(isGenerationConfirmQuestion(answer)).toBe(false);
    expect(visibleAgentAnswer(answer)).toContain("**عنوان:**");
  });

  it("asks for Persian or English and confirmation before image or video generation", () => {
    expect(generationHoldQuestion(["پوستر بساز"], "image")).toContain("فارسی باشد یا انگلیسی");
    expect(generationHoldQuestion(["make a poster"], "video")).toContain("Persian or English");
    expect(generationHoldQuestion(["پوستر بساز", "فارسی"], "image")).toContain("تأیید می‌کنید");
    expect(generationHoldQuestion(["make a poster", "English"], "video")).toContain("Confirm this video");
    expect(generationHoldQuestion(["پوستر بساز", "فارسی", "تأیید"], "image")).toBeNull();
    expect(generationHoldQuestion(["انگلیسی، تأیید"], "video")).toBeNull();
    expect(generationHoldQuestion(["بله", "انگلیسی"], "image")).toContain("تأیید می‌کنید");
    expect(applyArtworkLanguage("PROMPT: a pack", "fa")).toContain("must be Persian");
    expect(generationHoldQuestion(["پوستر بساز"], "image")).toContain("عنوان و توضیحات");
    expect(
      artworkCopyBeforeLanguage(
        ["یک پوستر بساز"],
        "عنوان: Care, at a steady pace.\n(مفهوم فارسی: مراقبت)",
      ),
    ).toContain("عنوان و توضیحات");
    expect(
      artworkCopyBeforeLanguage(["یک پوستر بساز", "انگلیسی"], "عنوان: Care"),
    ).toBeNull();
    expect(
      keepChosenArtworkCopy(
        "Care, at a steady pace. (مفهوم فارسی: مراقبت، با ریتم آرام)",
        "en",
      ),
    ).toBe("Care, at a steady pace.");
  });

  it("keeps the current chat's answers and starts a new chat clean", () => {
    expect(chatContinuityInstruction(2)).toContain("Keep the current chat conversation");
    expect(chatContinuityInstruction(2)).toContain("already appears in this chat");
    const transcript = currentChatTranscript([
      { prompt: "پوستر برای Genuwell", answer: "باشه، Genuwell." },
    ]);
    expect(
      publicationContinuePrompt("skills-kondor-publication", "تایید", transcript),
    ).toContain("Current chat:");
    expect(
      publicationContinuePrompt(
        "skills-kondor-publication",
        "تایید",
        transcript,
        "پوستر برای Genuwell",
      ),
    ).toContain("This sheet started in Persian");
    expect(
      publicationContinuePrompt("skills-kondor-publication", "تایید", transcript),
    ).toContain("Genuwell");
    expect(
      keepOpeningOnSheet("Headline: Meet us at the booth.", [
        { prompt: "یک بروشور برای Genuwell", answer: "باشه، Genuwell." },
      ]),
    ).toContain("یک بروشور برای Genuwell");
    const brochure = keepOpeningOnSheet(
      "یک بروشور برای Genuwell\n\nHeadline: Meet us.",
      [
        { prompt: "یک بروشور برای Genuwell", answer: "کدام مخاطب؟" },
        { prompt: "پزشکان", answer: "کدام فرمت خروجی؟" },
      ],
    );
    expect(brochure).toContain("کدام مخاطب؟");
    expect(brochure).toContain("کدام فرمت خروجی؟");
    expect(brochure).toContain("پزشکان");
    expect(brochure.indexOf("کدام مخاطب؟")).toBeLessThan(
      brochure.indexOf("Headline: Meet us."),
    );
    expect(brochure.indexOf("یک بروشور برای Genuwell")).toBe(
      brochure.lastIndexOf("یک بروشور برای Genuwell"),
    );
    expect(
      chatTextWithDownloadNotice(
        "Headline: Two ways to keep life moving.",
        "فایل برای دانلود آماده است.",
      ),
    ).toContain("Two ways to keep life moving.");
    expect(
      conversationAnswerFromOutput({
        answer: "فایل برای دانلود آماده است.",
        file_html: "<p>Memowell and Strowell for 30 days.</p>",
      }),
    ).toContain("Memowell and Strowell");
    expect(chatContinuityInstruction(0)).toContain("new chat");
    expect(chatContinuityInstruction(0)).toContain("خوش آمدید");
    expect(chatContinuityInstruction(0)).toContain("two lines only");
    expect(
      chatContextSince("2026-11-15T10:00:00.000Z", "2026-11-15T12:00:00.000Z"),
    ).toBe("2026-11-15T10:00:00.000Z");
    expect(chatContextSince(null, "2026-11-15T12:00:00.000Z")).toBe(
      "2026-11-15T12:00:00.000Z",
    );
  });
});
