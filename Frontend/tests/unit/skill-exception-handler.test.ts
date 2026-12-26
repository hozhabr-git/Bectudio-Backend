import { describe, expect, it } from "vitest";

import { skillReferenceFidelity } from "@/features/agents/runs/chat-attachment";
import {
  configuredImageResolution,
} from "@/features/agents/runs/image-format";
import {
  editOnlyException,
  emphasizeKondorScenarioCopy,
  kondorArtworkLanguageRule,
  kondorCurvePlacement,
  kondorLimitReferences,
  kondorPrepareVideo,
  kondorProductScale,
  kondorRequestsDoctor,
  kondorScaleCheck,
  kondorScenePrompt,
  kondorSubjectRule,
  kondorVideoDurationSeconds,
  kondorVideoHoldQuestion,
  kondorGenerationReferences,
  kondorSkillFont,
  packKondorReferences,
  referencesWithScaleSide,
  runSkillExceptionSequence,
  skillExceptionFor,
  skillExceptionHandler,
  skillVideoExceptionFor,
  userSkipsArtworkCopy,
} from "@/features/agents/runs/skill-exception-handler";
import type { GenerateImageResult } from "@/lib/openrouter/image";
import type { ImageModelId, ImageResolutionId } from "@/lib/openrouter/models";
import type { ImageQualityId } from "@/features/agents/runs/image-format";

describe("skill exception handler", () => {
  it("gives Kondor a Seedream then GPT color sequence", () => {
    expect(skillExceptionHandler.name).toBe("skill-exception-handler");
    const kondor = skillExceptionFor({
      brandName: "Kondor Pharma",
      vipSkillKey: "skills-kondor-image-generator",
    });
    expect(kondor?.brand).toBe("kondor");
    expect(kondor?.sequence.map((step) => step.api)).toEqual([
      "image.generate",
      "image.colorize",
    ]);
    expect(kondor?.sequence[0]).toMatchObject({
      model: "bytedance-seed/seedream-5-5",
    });
    expect(kondor?.sequence[1]).toMatchObject({
      model: "gpt_image_2_6",
    });
    expect(kondor?.prompt.generate).toContain("Memowell, Strowell, and Genuwell");
    expect(kondor?.prompt.generate).toContain("hold easily in one hand");
    expect(kondor?.prompt.colorize).toContain("Memowell, Strowell, and Genuwell");
    expect(kondor?.prompt.colorize).toContain("Colorize");
    expect(kondor?.prompt.colorize).toContain("wider and smaller product scale");
    expect(kondor?.prompt.colorize).toContain("panel curve");
    expect(kondor?.prompt.colorize).toContain("only when the scenario includes them");
    expect(kondor?.prompt.colorize).toContain("Do not invent a title or a description");
    expect(kondor?.prompt.colorize).toContain("Kondor logo");
    expect(kondor?.prompt.colorize).toContain("product logo");
    expect(kondor?.prompt.colorize).toContain("Do not leave that copy for a later overlay");
    expect(kondor?.prompt.text).toContain("title");
    expect(kondor?.prompt.text).toContain("Prompt");
    expect(kondor?.prompt.text).toContain("Dubai");
    expect(kondorCurvePlacement()).toContain(
      "Paint one colourless, softly frosted panel in the style of the supplied canonical panel.",
    );
    expect(kondorCurvePlacement()).toContain("canonical panel");
    expect(kondorCurvePlacement()).toContain("drop shadow");
    expect(kondorCurvePlacement()).toContain("The panel is flat");
    expect(kondorCurvePlacement()).toContain("Do not paint a bold panel");
    expect(kondorCurvePlacement()).toContain("Do not paint clear glass");
    expect(kondorProductScale).toContain("close to the camera");
    expect(kondorProductScale).toContain("Memowell, Strowell, and Genuwell");
    expect(kondorProductScale).toContain("hold easily in one hand");
    expect(kondorScaleCheck(["R01-ruler-size", "Memowell-size"])).toContain(
      "hold easily in one hand",
    );
    expect(kondorScaleCheck(["R01-ruler-size", "Memowell-size"])).toContain(
      "@Memowell-size",
    );
    expect(kondorScaleCheck(["R01-ruler-size", "Memowell-size"])).not.toContain(
      "@R01-ruler-size",
    );
    expect(kondor?.prompt.colorize).toContain("hold easily in one hand");
    expect(kondorCurvePlacement()).toContain("it is transparent");
    expect(kondorCurvePlacement()).toContain("panel-shape reference");
    expect(kondorCurvePlacement()).toContain("type-and-logo-scale reference");
    expect(kondorCurvePlacement()).toContain("Match the supplied reference images accurately");
    expect(kondorCurvePlacement()).toContain("Do not enlarge, shrink, or restyle");
    expect(skillReferenceFidelity).not.toContain("6.6%");
    expect(skillReferenceFidelity).not.toContain("Prompt");
    expect(skillReferenceFidelity).not.toContain("Dubai");
    expect(kondorCurvePlacement()).toContain("Do not force bold");
    expect(kondorCurvePlacement()).toContain("paint light letters");
    expect(kondorCurvePlacement()).toContain("photographic style");
    expect(kondorCurvePlacement()).toContain("letter color");
    expect(kondor?.prompt.colorize).toContain("softly frosted");
    expect(kondor?.prompt.colorize).toContain("transparent panel");
    expect(kondor?.prompt.colorize).toContain("panel shape in the supplied reference images");
    expect(kondorCurvePlacement()).not.toContain("bold Prompt");
    expect(kondorCurvePlacement()).not.toContain("bold Dubai");
    expect(kondorCurvePlacement()).not.toContain("exact silhouette");
    expect(
      emphasizeKondorScenarioCopy(
        "عنوان: انرژی هر روز\nتوضیحات: برای شروع روز\nسناریو: یک فنجان روی میز",
      ),
    ).toBe("سناریو:\n**انرژی هر روز**\n**برای شروع روز**\nیک فنجان روی میز");
    expect(emphasizeKondorScenarioCopy("Title: **Morning**\nDescription: A quiet cup.")).toBe(
      "Scenario:\n**Morning**\n**A quiet cup.**",
    );
    expect(
      emphasizeKondorScenarioCopy(
        "عنوان: Care, at a steady pace. (مفهوم فارسی: مراقبت، با ریتم آرام)\nتوضیحات: Memowell and Strowell, alongside your care plan. (مفهوم فارسی: در کنار برنامه مراقبتی)\nسناریو: اتاق مراقبت روشن است.",
      ),
    ).toBe(
      "سناریو:\n**Care, at a steady pace.**\n**Memowell and Strowell, alongside your care plan.**\nاتاق مراقبت روشن است.",
    );
    expect(
      emphasizeKondorScenarioCopy(
        [
          "این سناریو را برای تصویر در نظر می‌گیرم:",
          "",
          "عنوان: انرژی هر روز",
          "توضیحات: برای شروع روز",
          "سناریو: یک فنجان روی میز",
          "",
          "این سناریو مورد تأیید شماست؟",
          "OPTIONS: تأیید | نه، تغییر بده",
        ].join("\n"),
      ),
    ).toBe(
      [
        "این سناریو را برای تصویر در نظر می‌گیرم:",
        "",
        "سناریو:",
        "**انرژی هر روز**",
        "**برای شروع روز**",
        "یک فنجان روی میز",
        "",
        "این سناریو مورد تأیید شماست؟",
        "OPTIONS: تأیید | نه، تغییر بده",
      ].join("\n"),
    );
    expect(
      emphasizeKondorScenarioCopy(
        [
          "سناریوی زیر برای پوستر استوری آماده است.",
          "",
          "عنوان: صبح آرام",
          "",
          "توضیحات: مراقبت روزانه",
          "",
          "سناریو: بیمار در اتاق روشن راه می‌رود.",
        ].join("\n"),
      ),
    ).toBe(
      [
        "سناریوی زیر برای پوستر استوری آماده است.",
        "",
        "سناریو:",
        "**صبح آرام**",
        "**مراقبت روزانه**",
        "بیمار در اتاق روشن راه می‌رود.",
      ].join("\n"),
    );
    expect(
      emphasizeKondorScenarioCopy(
        "عنوان: انرژی هر روز\nتوضیحات: برای شروع روز\nسناریو: یک فنجان روی میز",
        "عنوان و توضیحات لازم نیست",
      ),
    ).toBe("سناریو: یک فنجان روی میز");
    expect(userSkipsArtworkCopy("don't need the title or the description")).toBe(true);
    expect(userSkipsArtworkCopy("یک فنجان روی میز")).toBe(false);
    expect(skillExceptionFor({ brandName: "Rahmani" })).toBeNull();
  });

  it("calls Seedream, then GPT with the slogan in the prompt, and does not write afterward", async () => {
    const calls: Array<{
      model: ImageModelId;
      prompt: string;
      stills: string[];
      resolution?: ImageResolutionId;
      quality?: ImageQualityId;
    }> = [];
    const generated = (model: ImageModelId): GenerateImageResult => ({
      b64Images: [Buffer.from(model).toString("base64")],
      provider: "higgsfield",
      usage: {
        imageCount: 1,
        costCents: 20,
        model,
        promptTokens: 1,
        completionTokens: 2,
      },
    });
    const result = await runSkillExceptionSequence({
      exception: skillExceptionHandler.exceptions.kondor,
      brandId: "brand",
      scenePrompt:
        'cloudy park, Memowell\nSlogan to paint inside the panel curve during this generation: "انرژی هر روز".',
      inputReferences: [{ mimeType: "image/png", base64: "product", role: "product" }],
      generate: async (input) => {
        calls.push({
          model: input.model,
          prompt: input.prompt,
          stills: (input.inputReferences ?? []).map((still) => still.base64),
          resolution: input.resolution,
          quality: input.quality,
        });
        return generated(input.model);
      },
    });

    expect(calls.map((call) => call.model)).toEqual([
      "bytedance-seed/seedream-5-5",
      "gpt_image_2_6",
    ]);
    expect(calls[0]?.prompt).toContain("OpenRouter Seedream");
    expect(calls[0]?.prompt).toContain("انرژی هر روز");
    expect(calls[0]?.resolution).toBe(configuredImageResolution());
    expect(calls[0]?.quality).toBe("high");
    expect(calls[1]?.resolution).toBe(configuredImageResolution());
    expect(calls[1]?.quality).toBe("high");
    expect(calls[0]?.stills).toEqual(["product"]);
    expect(calls[1]?.prompt).toContain("Colorize");
    expect(calls[1]?.prompt).toContain("انرژی هر روز");
    expect(calls[1]?.prompt).toContain("inside the panel curve");
    expect(calls[1]?.prompt).toContain("softly frosted");
    expect(calls[1]?.prompt).toContain("type-and-logo-scale reference");
    expect(calls[1]?.prompt).toContain("panel-shape reference");
    expect(calls[1]?.prompt).toContain("Do not force bold");
    expect(calls[1]?.prompt).not.toContain("bold Prompt");
    expect(calls[1]?.prompt).not.toContain("exact silhouette");
    expect(kondorSkillFont(["انرژی هر روز"])).toBeNull();
    expect(calls[1]?.stills[0]).toBe(
      Buffer.from("bytedance-seed/seedream-5-5").toString("base64"),
    );
    expect(calls[1]?.stills[1]).toBe("product");
    expect(result.textWritten).toBe(false);
    expect(kondorArtworkLanguageRule("en")).toContain("ARTWORK_LANGUAGE is English");
    expect(kondorArtworkLanguageRule("en")).toContain("Do not paint the Persian chat scenario");
    expect(kondorArtworkLanguageRule("fa")).toContain("ARTWORK_LANGUAGE is Persian");
    expect(result.usage.costCents).toBe(40);
    expect(Buffer.from(result.b64Images[0] ?? "", "base64").toString()).toBe(
      "gpt_image_2_6",
    );
  });

  it("paints the chosen artwork language, not the chat language", async () => {
    const prompts: string[] = [];
    await runSkillExceptionSequence({
      exception: skillExceptionHandler.exceptions.kondor,
      brandId: "brand",
      scenePrompt: "سناریو:\n**Care, at your own pace.**\nاتاق مراقبت",
      artworkLanguage: "en",
      generate: async (input) => {
        prompts.push(input.prompt);
        return {
          b64Images: [Buffer.from(input.model).toString("base64")],
          provider: "higgsfield",
          usage: {
            imageCount: 1,
            costCents: 1,
            model: input.model,
            promptTokens: null,
            completionTokens: null,
          },
        };
      },
    });
    expect(prompts).toHaveLength(2);
    for (const prompt of prompts) {
      expect(prompt.endsWith(kondorArtworkLanguageRule("en"))).toBe(true);
      expect(prompt).toContain("Do not paint the Persian chat scenario");
    }
  });

  it("edits Kondor with Seedream and then GPT Image 2.6, both at high quality", async () => {
    const edit = editOnlyException(skillExceptionHandler.exceptions.kondor);
    expect(edit.sequence.map((step) => step.api)).toEqual([
      "image.generate",
      "image.colorize",
    ]);
    expect(edit.sequence[0]).toMatchObject({
      model: "bytedance-seed/seedream-5-5",
    });
    expect(edit.sequence[1]).toMatchObject({ model: "gpt_image_2_6" });
    expect(edit.prompt.generate).toContain("OpenRouter Seedream");
    expect(edit.prompt.colorize).toContain("GPT Image 2.6");
    expect(edit.prompt.generate).toContain("Memowell, Strowell, and Genuwell");
    expect(edit.prompt.colorize).toContain("hold easily in one hand");
    expect(edit.prompt.generate).toContain("hold easily in one hand");
    expect(edit.prompt.generate).toContain("frame size");
    expect(edit.prompt.generate).toContain("letter size");
    expect(edit.prompt.generate).toContain("Do not write a new scenario");
    expect(edit.prompt.generate).toContain("exact title and description");
    expect(edit.prompt.generate).toContain("Do not add a Kondor logo");
    expect(edit.prompt.generate).toContain("product logo");
    expect(edit.prompt.generate).not.toContain("only when the scenario includes them");
    expect(edit.prompt.generate).not.toContain("paste the supplied Kondor logo");
    expect(edit.prompt.generate).not.toContain("type-and-logo-scale");
    expect(edit.prompt.generate).not.toContain("Do not send this picture to GPT");

    const calls: Array<{ model: ImageModelId; quality?: ImageQualityId; resolution?: ImageResolutionId }> = [];
    const generated = (model: ImageModelId): GenerateImageResult => ({
      b64Images: [Buffer.from(model).toString("base64")],
      provider: "higgsfield",
      usage: {
        imageCount: 1,
        costCents: 20,
        model,
        promptTokens: null,
        completionTokens: null,
      },
    });
    await runSkillExceptionSequence({
      exception: skillExceptionHandler.exceptions.kondor,
      brandId: "brand",
      scenePrompt: "poster",
      resolution: "1K",
      quality: "low",
      generate: async (input) => {
        calls.push({
          model: input.model,
          quality: input.quality,
          resolution: input.resolution,
        });
        return generated(input.model);
      },
    });
    const edited = await runSkillExceptionSequence({
      exception: edit,
      brandId: "brand",
      scenePrompt: "move the bottle left",
      generate: async (input) => {
        calls.push({
          model: input.model,
          quality: input.quality,
          resolution: input.resolution,
        });
        return generated(input.model);
      },
    });

    expect(calls.slice(0, 2).map((call) => call.quality)).toEqual(["high", "high"]);
    expect(calls.slice(0, 2).map((call) => call.resolution)).toEqual(["2K", "2K"]);
    expect(calls.slice(0, 2).map((call) => call.model)).toEqual([
      "bytedance-seed/seedream-5-5",
      "gpt_image_2_6",
    ]);
    expect(calls.slice(2).map((call) => call.model)).toEqual([
      "bytedance-seed/seedream-5-5",
      "gpt_image_2_6",
    ]);
    expect(calls.slice(2).map((call) => call.quality)).toEqual(["high", "high"]);
    expect(calls.slice(2).map((call) => call.resolution)).toEqual(["2K", "2K"]);
    expect(edited.textWritten).toBe(false);
  });

  it("keeps the product-size sample on a new image when the reference list is tight", () => {
    const ordered = referencesWithScaleSide(
      [
        { id: "extra-1", role: "reference" },
        { id: "Memowell-size", role: "reference" },
        { id: "memowell-front", role: "product" },
        { id: "extra-2", role: "logo" },
      ],
      3,
      [{ id: "seedream-scene", role: "reference" }],
    );

    expect(ordered.map((item) => item.id)).toEqual([
      "seedream-scene",
      "memowell-front",
      "Memowell-size",
    ]);
  });

  it("keeps the scene and replaces a clear label-shaped panel with the frosted canonical panel", () => {
    const scene = kondorScenePrompt(
      [
        "Care, at your own pace",
        "متن روی یک پنل بی‌رنگ و شفاف می‌نشیند. شکل پنل از منحنی لیبل Memowell گرفته می‌شود.",
        "Place the promotional copy inside the translucent organic text-panel halo from the supplied canonical panel and type-and-logo-scale reference images. Keep that panel frosted, colourless, irregular and freeform — not a rectangle, card, rounded box, or UI container. When a panel curve is supplied, follow the publication panel appearance: the silhouette, orientation, and proportions must match that curve. Scale it only to fit. Do not turn, mirror, or redraw it. Canonical panels guide translucency and layout only. Do not omit the panel halo behind the text.",
      ].join("\n"),
    );
    expect(scene).toContain("Care, at your own pace");
    const withoutReview = kondorScenePrompt(
      "اتاق روشن. این طرح باید برای بازبینی مقررات محلی علامت‌گذاری شود [LOCAL REGULATORY REVIEW REQUIRED]. یک فنجان روی میز.",
    );
    expect(withoutReview).toContain("اتاق روشن");
    expect(withoutReview).toContain("یک فنجان روی میز");
    expect(withoutReview).not.toContain("LOCAL REGULATORY");
    expect(withoutReview).not.toContain("بازبینی مقررات");
    expect(scene).not.toContain("شفاف");
    expect(scene).not.toContain("منحنی لیبل");
    expect(scene).not.toContain("must match that curve");
    expect(kondorCurvePlacement()).toContain("style of the supplied canonical panel");
  });

  it("sends the Kondor logo, the canonical panel, the panel shape, and the type reference", () => {
    const references = [
      { id: "memowell-front", role: "product" },
      { id: "strowell-front", role: "product" },
      { id: "Memowell-size", role: "reference" },
      { id: "Strowell-size", role: "reference" },
      { id: "R01-ruler-size", role: "reference" },
      { id: "R02-ruler-size", role: "reference" },
      { id: "Strowell-2-size", role: "reference" },
      { id: "memowell-panel-shape", role: "reference" },
      { id: "strowell-panel-shape", role: "reference" },
      { id: "memowell-logo", role: "logo" },
      { id: "kondor-pharma-logo", role: "logo" },
      { id: "canonical-panel-reference-01", role: "reference" },
      { id: "canonical-panel-reference-03", role: "reference" },
      { id: "type-and-logo-scale-reference", role: "reference" },
    ];
    const scene =
      "Place @memowell-logo, @strowell-logo and @kondor-pharma-logo exactly as supplied. Use @memowell-panel-shape.";

    expect(packKondorReferences(references, scene, 10).map((item) => item.id)).toEqual([
      "memowell-front",
      "strowell-front",
      "kondor-pharma-logo",
      "canonical-panel-reference-01",
      "memowell-panel-shape",
      "type-and-logo-scale-reference",
      "Memowell-size",
      "Strowell-size",
    ]);
    expect(
      packKondorReferences(references, scene, 10, [
        { id: "seedream-scene", role: "reference" },
      ]).map((item) => item.id),
    ).toEqual([
      "seedream-scene",
      "memowell-front",
      "strowell-front",
      "kondor-pharma-logo",
      "canonical-panel-reference-01",
      "memowell-panel-shape",
      "type-and-logo-scale-reference",
      "Memowell-size",
      "Strowell-size",
    ]);
    expect(
      packKondorReferences(references, "show the Memowell logo", 10).map((item) => item.id),
    ).toContain("memowell-logo");

    const editReferences = [
      { id: "current-image", role: "reference" },
      ...references,
      { id: "kondor-tags-board", role: "reference" },
    ];
    expect(
      packKondorReferences(editReferences, "move the bottle left", 10).map((item) => item.id),
    ).toEqual(["current-image", "Memowell-size", "Strowell-size"]);
    expect(
      packKondorReferences(editReferences, "make the Memowell larger", 10).map((item) => item.id),
    ).toEqual(["current-image", "memowell-front", "Memowell-size"]);
    const kondorLogoEdit = packKondorReferences(
      editReferences,
      "add the Kondor logo beside the title",
      10,
    ).map((item) => item.id);
    expect(kondorLogoEdit).toContain("kondor-pharma-logo");
    expect(kondorLogoEdit).not.toContain("memowell-logo");
    expect(kondorLogoEdit).not.toContain("memowell-front");
    const doctorEdit = packKondorReferences(
      [...editReferences, { id: "dr", role: "character" }],
      "خانم دکتر با روپوش سفید در مطب ایستاده",
      10,
    ).map((item) => item.id);
    expect(doctorEdit).toContain("current-image");
    expect(doctorEdit).toContain("dr");
    expect(doctorEdit).not.toContain("kondor-pharma-logo");
    const editedScene = kondorScenePrompt(
      "Edit the attached current image. Apply only this change: move the cup. Use these exact brand marks: @kondor-logo. Match the letter size to the supplied type-and-logo-scale reference.",
    );
    expect(editedScene).toContain("move the cup");
    expect(editedScene).not.toContain("brand marks");
    expect(editedScene).not.toContain("type-and-logo-scale");
  });

  it("keeps the Kondor logo and drops product logos unless the user asks", () => {
    const references = [
      { id: "memowell-front", role: "product" },
      { id: "memowell-logo", role: "logo" },
      { id: "kondor-pharma-logo", role: "logo" },
      { id: "kondor-medical-logo", role: "logo" },
      { id: "type-and-logo-scale-reference", role: "reference" },
    ];
    expect(kondorGenerationReferences(references, "a park with Memowell").map((item) => item.id)).toEqual([
      "memowell-front",
      "kondor-pharma-logo",
      "type-and-logo-scale-reference",
    ]);
    expect(
      kondorGenerationReferences(references, "show the Memowell logo").map((item) => item.id),
    ).toEqual([
      "memowell-front",
      "memowell-logo",
      "kondor-pharma-logo",
      "type-and-logo-scale-reference",
    ]);
  });

  it("keeps خانم دکتر out of a Kondor video unless the user asked for her", () => {
    const stills = [
      { id: "dr", role: "character" },
      { id: "memowell-front", role: "product" },
      { id: "strowell-front", role: "product" },
    ];
    const medical = "دکتر Memowell را در مطب نشان بده";
    const refused = "ویدیو بدون خانم دکتر، فقط Memowell";
    expect(kondorRequestsDoctor(medical)).toBe(false);
    expect(kondorRequestsDoctor(refused)).toBe(false);
    expect(kondorRequestsDoctor("without the female doctor")).toBe(false);
    expect(kondorRequestsDoctor("خانم دکتر کنار Memowell باشد")).toBe(true);
    expect(kondorRequestsDoctor("بدون خانم دکتر. بعد خانم دکتر را اضافه کن")).toBe(true);
    expect(kondorLimitReferences(stills, medical).map((item) => item.id)).toEqual([
      "memowell-front",
    ]);
    expect(kondorLimitReferences(stills, refused).map((item) => item.id)).toEqual([
      "memowell-front",
    ]);
    expect(kondorLimitReferences(stills, "خانم دکتر کنار Memowell").map((item) => item.id)).toEqual([
      "dr",
      "memowell-front",
    ]);
    expect(kondorSubjectRule(medical)).toContain("did not ask for خانم دکتر");
    expect(kondorSubjectRule(medical)).toContain("only these products: Memowell");
    expect(kondorSubjectRule("خانم دکتر کنار Memowell")).toContain("asked for خانم دکتر");
  });

  it("speaks, asks, and subtitles a Kondor video in the chosen language for the requested length and quality", () => {
    expect(kondorVideoHoldQuestion(["یک ویدیو برای محصول بساز"])).toContain("عنوان و زیرعنوان");
    expect(kondorVideoHoldQuestion(["یک ویدیو برای محصول بساز"])).toContain("عربی");
    expect(kondorVideoHoldQuestion(["Make a video"])).toContain("Arabic");
    expect(kondorVideoHoldQuestion(["یک ویدیو برای محصول بساز", "عربی"])).toContain("گفتار");
    expect(kondorVideoHoldQuestion(["یک ویدیو برای محصول بساز", "عربی", "انگلیسی"])).toContain("هنگام حرف زدن");
    expect(kondorVideoHoldQuestion(["Make a video", "Arabic", "English"])).toContain("During the talking");
    expect(kondorVideoHoldQuestion(["یک ویدیو برای محصول بساز", "عربی", "انگلیسی", "فارسی"])).toContain("زیرنویس فارسی");
    expect(
      kondorVideoHoldQuestion(["یک ویدیو برای محصول بساز", "عربی", "انگلیسی", "بدون زیرنویس", "تأیید"]),
    ).toBeNull();
    expect(kondorVideoDurationSeconds("ویدیو ۲۰ ثانیه‌ای", 5, 30)).toBe(20);
    expect(kondorVideoDurationSeconds("a 2 minute film", 5, 30)).toBe(30);
    expect(kondorVideoDurationSeconds("no length given", 5, 30)).toBe(5);

    const prepared = kondorPrepareVideo({
      prompt: "Dr stands beside Memowell and Strowell. A 5 second film.",
      userText: "Memowell را ۲۰ ثانیه نشان بده",
      messages: ["Memowell را ۲۰ ثانیه نشان بده", "عربی", "انگلیسی", "زیرنویس فارسی", "تأیید"],
      durationSeconds: 5,
      quality: "720p",
      maxDuration: 30,
    });

    expect(prepared.durationSeconds).toBe(20);
    expect(prepared.quality).toBe("720p");
    expect(prepared.prompt).toContain("20 seconds");
    expect(prepared.prompt).toContain("Do not shorten this film to 5 seconds");
    expect(prepared.prompt).toContain("720p");
    expect(prepared.prompt).toContain("Noto Naskh Arabic");
    expect(prepared.prompt).toContain("English only");
    expect(prepared.prompt).toContain("Persian subtitles");
    expect(prepared.prompt).toContain("while people are talking");
    expect(prepared.prompt).toContain("questions asked in the film");
    expect(prepared.prompt.split("Kondor subjects")[0]).not.toMatch(/@dr|\bDr\b/);
    expect(prepared.prompt).toContain("did not ask for خانم دکتر");
    expect(prepared.prompt).not.toContain("Strowell");
    expect(prepared.prompt).toContain("Memowell");
  });

  it("exposes Kondor video behavior only through the shared video exception", () => {
    expect(skillVideoExceptionFor({ brandName: "Other", vipSkillKey: "video" })).toBeNull();
    const video = skillVideoExceptionFor({
      brandName: "Other",
      vipSkillKey: "skills-kondor-video",
    });
    expect(video?.hidesDurationChoice).toBe(true);
    expect(video?.languageQuestion(["یک ویدیو بساز"])).toContain("عربی");
    expect(video?.languageChosen(["یک ویدیو بساز"])).toBe(false);
    expect(video?.languageChosen(["یک ویدیو بساز", "عربی"])).toBe(false);
    expect(video?.languageChosen(["یک ویدیو بساز", "عربی", "انگلیسی", "فارسی"])).toBe(true);
    expect(
      video?.rewriteReply?.(
        "متن روی تصویر در ویدیو (عنوان و زیرعنوان) به فارسی نوشته شود یا به انگلیسی؟",
      ),
    ).toContain("عربی");
    const prepared = video?.prepare({
      prompt: "Dr stands beside Memowell.",
      userText: "Memowell را ۱۰ ثانیه نشان بده",
      messages: ["Memowell را ۱۰ ثانیه نشان بده", "عربی", "انگلیسی", "بدون زیرنویس", "تأیید"],
      durationSeconds: 5,
      quality: "1080p",
      maxDuration: 30,
    });
    expect(prepared?.durationSeconds).toBe(10);
    expect(prepared?.quality).toBe("1080p");
    expect(prepared?.prompt.split("Kondor subjects")[0]).not.toMatch(/@dr|\bDr\b/);
  });
});
