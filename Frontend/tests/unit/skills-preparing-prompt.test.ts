import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { preparingPromptFor } from "@/features/agents/runs/skills-preparing-prompt";
import { readVipSkillRule } from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import { skillProductionContract } from "@/features/agents/runs/skill-production-contract";
import {
  buildEditableBrochurePptx,
  buildPrintBrochurePdf,
} from "@/features/agents/runs/publication-pack";
import {
  brochureFromPublication,
  publicationDeliverableRule,
} from "@/features/agents/runs/skills-preparing-prompt/publication";
import {
  approvedPublicationBuild,
  approvedPublicationFile,
  documentExportAllowed,
  prematurePublicationBuild,
  publicationContinuePrompt,
  publicationExportChoice,
  approvedFileDocument,
  campaignContinuePrompt,
  creativeBriefApprovalFollowUp,
  calendarDocumentReady,
  fileContinuePrompt,
  fileContinueRetryPrompt,
  fileReplyStalled,
  fileDownloadNotice,
  socialContinuePrompt,
  visibleAgentAnswer,
  withCopyNextStep,
  withoutCopyNextStep,
} from "@/features/agents/skill-services/question-resolution";

const brief = [
  "Headline: Everyday confidence",
  "Supporting copy: A calm paid and owned journey.",
  "Production brief: one brochure story.",
].join("\n");

describe("skill preparing prompts", () => {
  it("keeps an unknown VIP skill on the shared rule", () => {
    const prompt = preparingPromptFor("SKILLS_KONDORS22_SOME_OTHER_VIP_SKILL");
    expect(prompt).toBe(readVipSkillRule);
    expect(prompt).toContain("who you are");
    expect(prompt).toContain("official name");
    expect(prompt).toContain("Do not transcribe");
    expect(prompt).not.toContain(publicationDeliverableRule);
    expect(prompt).not.toContain("Those questions are closed");
  });

  it("introduces each studio when asked who it is", () => {
    const roles: Array<[string, string]> = [
      ["COPY_WRITER", "copywriter for the assigned brand"],
      ["skills-kondor-calendar", "content calendar for the assigned brand"],
      ["IDENTITY", "brand identity lead for the assigned brand"],
      ["KNOWLEDGE", "brand knowledge skill for the assigned brand"],
      ["SCIENTIFIC_CLARITY", "scientific clarity writer for the assigned brand"],
      ["VISUAL_BRIEF", "visual brief director for the assigned brand"],
      ["BRAND_CREATIVE", "brand creative for the assigned brand"],
      ["CREATIVE_PRODUCTION_ORCHESTRATOR", "creative production orchestrator for the assigned brand"],
      ["CAMPAIGN_MAKER", "campaign manager for the assigned brand"],
      ["IMAGE_GENERATOR", "image generator for the assigned brand"],
      ["VIDEO_GENERATOR", "video generator for the assigned brand"],
      ["VIDEO_DIRECTOR", "video director for the assigned brand"],
      ["SOCIAL", "social manager for the assigned brand"],
      ["PUBLICATION", "publications for the assigned brand"],
    ];
    for (const [key, role] of roles) {
      const prompt = preparingPromptFor(key);
      const sharesVipWelcome = key !== "IMAGE_GENERATOR" && key !== "PUBLICATION";
      if (sharesVipWelcome) {
        expect(prompt).toContain(readVipSkillRule);
        expect(prompt).toContain("who you are");
      } else {
        expect(prompt).not.toContain(readVipSkillRule);
      }
      expect(prompt).toContain(role);
    }
  });

  it("gives each studio a general role and waits for confirmation", () => {
    const campaign = preparingPromptFor("CAMPAIGN_MAKER", "SKILLS_KONDOR_CAMPAIGN");
    expect(campaign).toContain(readVipSkillRule);
    expect(campaign).toContain("campaign manager for the assigned brand");
    expect(campaign).toContain("The export is a file");
    expect(campaign).toContain("Do not ask خروجی کمپین چه باشد");
    expect(campaign).toContain("After the user confirms");
    expect(campaign).toContain("Do not put HTML tags");

    const image = preparingPromptFor("IMAGE_GENERATOR");
    expect(image).toContain("image generator for the assigned brand");
    expect(image).toContain("Do not ask whether the output should be an image or a file");
    expect(image).toContain("named products");
    expect(image).toContain("named characters");
    expect(image).toContain("do not include any character");
    expect(image).toContain("show the scenario");
    expect(image).toContain("subtitle painted directly under it");
    expect(image).toContain("not a description of the layout");
    expect(skillProductionContract(true)).toContain(
      "Do not write PROMPT: until the user confirms the scenario",
    );
    expect(image).toContain("Before every image");
    expect(skillProductionContract(true)).toContain("new confirmation");
    expect(image).not.toContain("Kondor");

    const video = preparingPromptFor("VIDEO_GENERATOR");
    expect(video).toContain("video generator for the assigned brand");
    expect(video).toContain("assigned brand");
    expect(video).toContain("Do not take the cast from the image generator");
    expect(skillProductionContract(true)).toContain(
      "Do not write VIDEO: until the user confirms",
    );

    const director = preparingPromptFor("VIDEO_DIRECTOR");
    expect(director).toContain("video director for the assigned brand");
    expect(director).toContain("Read the products and characters that belong to the assigned brand");
    expect(director).toContain("Do not take the cast from the image generator");

    const social = preparingPromptFor("SOCIAL");
    expect(social).toContain("social manager for the assigned brand");
    expect(social).toContain("Do not generate that file early");
    expect(social).toContain("After that confirmation");
    expect(social).toContain("write the requested calendar or other social content in the chat");
    expect(social).toContain("Persian when the first message is Persian");
    expect(social).toContain("Do not put HTML tags");

    const copy = preparingPromptFor("COPY_WRITER");
    expect(copy).toContain("one HTML file for download");
    expect(copy).toContain("Do not put HTML tags");

    const publication = preparingPromptFor("PUBLICATION");
    expect(publication).toContain("image or a file");
    expect(publication).toContain("produce only the form they chose");
    expect(publication).not.toContain(publicationDeliverableRule);
    expect(publication).not.toContain("Those questions are closed");
  });

  it("keeps a poster request inside publication until the skill is approved", () => {
    expect(
      prematurePublicationBuild(
        "skills-kondor-publication",
        "I want a poster",
        "publication-poster-designer",
      ),
    ).toBe(true);
    expect(
      prematurePublicationBuild(
        "skills-kondor-publication",
        "تایید",
        "publication-poster-designer",
      ),
    ).toBe(false);
  });

  it("writes a file only after confirmation", () => {
    expect(documentExportAllowed("skills-kondor-social", "write the posts")).toBe(false);
    expect(documentExportAllowed("skills-kondor-social", "تایید")).toBe(true);
    expect(documentExportAllowed("skills-kondor-campaign", "continue")).toBe(false);
    expect(documentExportAllowed("skills-kondor-copywriter", "continue")).toBe(false);
    expect(documentExportAllowed("skills-kondor-copywriter", "تایید")).toBe(true);
    expect(documentExportAllowed("IMAGE_GENERATOR", "continue")).toBe(true);
    expect(
      documentExportAllowed(
        "skills-kondor-social",
        "این فایل رو برای دانلود بهم بده",
      ),
    ).toBe(true);
    expect(
      documentExportAllowed(
        "skills-kondor-copywriter",
        "این فایل رو برای دانلود بهم بده",
      ),
    ).toBe(true);
    const copyText = [
      "Headline: A calm offer for the assigned brand across the week.",
      "The finished copy keeps one audience, one promise, and one next step for every channel.",
    ].join("\n");
    expect(
      approvedFileDocument("skills-kondor-copywriter", "تایید", [
        { prompt: "copy", answer: copyText },
      ]),
    ).toContain("Headline");
    expect(
      fileContinuePrompt("skills-kondor-copywriter", "این فایل رو برای دانلود بهم بده"),
    ).toContain("This sheet started in Persian");
    expect(fileContinuePrompt("skills-kondor-copywriter", "تایید")).toContain(
      "plain text",
    );
    const claimBrief = [
      "لحن همان «اطمینان آرام علمی» است. بدون ترس، فوریت، وعده‌ی معجزه یا نمایش درد.",
      "Memowell فقط در قلمرو سلامت شناختی در سالمندی سالم حرف می‌زند.",
      "Strowell فقط در مسیر تجاری فعلی حرف می‌زند: حمایت شناختی و سلامت مغز و چشم.",
      "آیا این بریف را تأیید می‌کنید؟",
    ].join("\n");
    expect(calendarDocumentReady(claimBrief)).toBe(false);
    expect(fileReplyStalled("skills-kondor-calendar", "تأیید", claimBrief)).toBe(
      true,
    );
    expect(
      fileContinuePrompt("skills-kondor-calendar", "تأیید"),
    ).toContain("dated posts");
    expect(
      fileContinueRetryPrompt("skills-kondor-calendar", "تأیید"),
    ).toContain("Do not stop at claim limits");
    expect(fileContinueRetryPrompt("skills-kondor-copywriter", "تأیید")).toBeNull();
    expect(fileContinuePrompt("IMAGE_GENERATOR", "تایید")).toBeNull();
    expect(fileDownloadNotice("این فایل رو برای دانلود بهم بده")).toBe(
      "فایل برای دانلود آماده است.",
    );
    expect(fileDownloadNotice("give me this file to download")).toBe(
      "The file is ready to download.",
    );
    expect(visibleAgentAnswer("<!DOCTYPE html><html><body>Campaign</body></html>")).toBe(
      "",
    );
    const copyDraft = [
      "Copy",
      "مشاوره دارویی بهتر، با تفکیک روشنِ نقش هر محصول آغاز می‌شود. Memowell در قلمرو healthy cognitive aging قرار می‌گیرد.",
      "",
      "CTA: Review Product Information",
      "",
      "Rationale",
      "این متن برای داروساز نوشته شده و کار ارتباطی آن support professional discussion است، نه فروش مستقیم.",
      "",
      "Review flags",
      "[LOCAL REGULATORY REVIEW REQUIRED] برای هر اشاره به authorized use در بازار هدف",
    ].join("\n");
    const asked = withCopyNextStep(copyDraft, "یک متن برای تصویر بنویس", "image");
    expect(asked).toContain("گام بعدی: ساخت تصویر است");
    expect(asked).toContain("ویرایش کنید");
    expect(withoutCopyNextStep(asked)).not.toContain("گام بعدی");
    expect(visibleAgentAnswer(asked)).toContain("گام بعدی: ساخت تصویر است");
    expect(
      creativeBriefApprovalFollowUp("تایید", [{ prompt: "copy", answer: asked }]),
    ).toContain("PROMPT:");
    expect(
      socialContinuePrompt(
        "skills-kondor-social",
        "این فایل رو برای دانلود بهم بده",
      ),
    ).toContain("This sheet started in Persian");
    expect(
      campaignContinuePrompt(
        "skills-kondor-campaign",
        "give me this file to download",
      ),
    ).toContain("This sheet started in English");
    expect(socialContinuePrompt("skills-kondor-social", "تایید", "تقویم محتوا")).toContain(
      "This sheet started in Persian",
    );
    expect(socialContinuePrompt("skills-kondor-social", "تایید")).toContain(
      "in the chat",
    );
    expect(socialContinuePrompt("skills-kondor-social", "تایید")).toContain(
      "content calendar",
    );
    expect(socialContinuePrompt("skills-kondor-social", "a new caption")).toBeNull();

    const scene = [
      "### ProductionBrief",
      "Headline: Meet us at the exhibition booth with the assigned brand.",
      "Supporting copy: Visit the booth and see the named products in person across the full story.",
      "The finished piece keeps one clear offer, one audience, and one next step.",
    ].join("\n");
    expect(publicationExportChoice("فایل", [])).toBe("file");
    expect(publicationExportChoice("image", [])).toBe("image");
    expect(
      approvedPublicationBuild("skills-kondor-publication", "تایید", [
        { prompt: "فایل", answer: scene },
      ]),
    ).toBeNull();
    expect(
      approvedPublicationFile("skills-kondor-publication", "تایید", [
        { prompt: "فایل", answer: scene },
      ]),
    ).toContain("Headline");
    expect(
      approvedPublicationBuild("skills-kondor-publication", "تایید", [
        { prompt: "image", answer: scene },
      ]),
    ).toMatchObject({ count: 1 });
  });

  it("tells a confirmed file export to include the brochure pack", () => {
    const instruction = publicationContinuePrompt("skills-kondor-publication", "تایید");
    expect(instruction).toContain("finished publication");
    expect(instruction).toContain("پاورپوینت قابل ویرایش");
    expect(instruction).toContain("PDF");
    expect(instruction).toContain("only the export they chose");
  });
});

describe("publication brochure files", () => {
  it("builds a print PDF and a PowerPoint whose text is editable", async () => {
    const brochure = brochureFromPublication(brief);
    expect(brochure.title).toBe("Everyday confidence");

    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const pdf = await buildPrintBrochurePdf({ brochure, imagePng: png });
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");

    const pptx = await buildEditableBrochurePptx({ brochure });
    const zip = await JSZip.loadAsync(pptx);
    const slide = await zip.file("ppt/slides/slide1.xml")?.async("string");
    expect(slide).toContain("<a:t>Everyday confidence</a:t>");
    expect(slide).toContain("A calm paid and owned journey.");
  });
});
