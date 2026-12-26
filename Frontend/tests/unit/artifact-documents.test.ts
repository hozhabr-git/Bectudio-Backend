import { describe, expect, it } from "vitest";

import {
  CAMPAIGN_FILE_SHELL_BG,
  agentArtifactRail,
  campaignDocumentBodyHtml,
  campaignDocumentDisplayHtml,
  campaignDocumentHtml,
  downloadCardTitle,
  publicationOverlayHtml,
} from "@/features/agents/runs/artifact-documents";
import { jalaliToGregorian } from "@/features/agents/runs/calendar-graphic";
import {
  approvedCampaignDocument,
  campaignContinuePrompt,
  campaignDocumentReady,
  campaignReplyStalled,
  downloadDocumentForPage,
  offersBareDownloadLink,
  sectionDocumentReady,
  stripDownloadOffer,
  approvedSocialDocument,
  socialDocumentReady,
  wantsGeneratedDownload,
  wantsSocialDownload,
  withCampaignDownloadQuestion,
  withSocialDownloadQuestion,
} from "@/features/agents/skill-services/question-resolution";

describe("agent artifact rails", () => {
  it("keeps media, files, and publications on their own agents", () => {
    expect(
      agentArtifactRail({
        agentKey: "IMAGE_GENERATOR",
        vipSkillKey: "skills-kondor-image-generator",
        skillRuntime: "IMAGE_GENERATOR",
      }),
    ).toBe("media");
    expect(
      agentArtifactRail({
        agentKey: "VIDEO_GENERATOR",
        vipSkillKey: "skills-kondor-video-generator",
        skillRuntime: "VIDEO_GENERATOR",
      }),
    ).toBe("media");
    expect(
      agentArtifactRail({
        agentKey: "CAMPAIGN_MAKER",
        vipSkillKey: "skills-kondor-campaign",
        skillRuntime: "CAMPAIGN_MAKER",
      }),
    ).toBe("file");
    expect(
      agentArtifactRail({
        agentKey: "SECURE_CHAT",
        vipSkillKey: "skills-kondor-video-director",
        skillRuntime: "VIDEO_DIRECTOR",
      }),
    ).toBe("media");
    expect(
      agentArtifactRail({
        agentKey: "SECURE_CHAT",
        vipSkillKey: "skills-kondor-publication",
        skillRuntime: "PUBLICATION",
      }),
    ).toBe("publication");
    expect(
      agentArtifactRail({
        agentKey: "SECURE_CHAT",
        vipSkillKey: "skills-kondor-social",
        skillRuntime: "SOCIAL",
      }),
    ).toBe("file");
    expect(
      agentArtifactRail({
        agentKey: "COPY_WRITER",
        vipSkillKey: "skills-kondor-copywriter",
        skillRuntime: "COPY_WRITER",
      }),
    ).toBe("file");
    expect(
      agentArtifactRail({
        agentKey: "SECURE_CHAT",
        vipSkillKey: "skills-kondor-calendar",
        skillRuntime: "CALENDAR",
      }),
    ).toBe("file");
  });

  it("builds an escaped campaign html file and a publication overlay", () => {
    const campaign = campaignDocumentHtml("Headline: Meet us\n\n<script>alert(1)</script>");
    expect(campaign).toContain("<h1>Campaign</h1>");
    expect(campaignDocumentHtml("A finished social post for the week.", "Social")).toContain(
      "<h1>Social</h1>",
    );
    expect(campaign).toContain('lang="en"');
    expect(campaign).toContain('dir="ltr"');
    expect(campaign).toContain("Meet us");
    expect(campaign).toContain(`background:${CAMPAIGN_FILE_SHELL_BG}`);
    expect(campaign).toContain("background:#ffffff");
    expect(campaign).not.toContain("<script>");
    const legacy = campaignDocumentDisplayHtml(
      "<html><head></head><body style=\"background:#f6f4ef\"><main>Old</main></body></html>",
    );
    expect(legacy).toContain('id="campaign-shell-override"');
    expect(legacy).toContain(`${CAMPAIGN_FILE_SHELL_BG}!important`);
    const withTitles = campaignDocumentBodyHtml(
      "#### Objective\nGrow trial starts.\n\n#### Audience\nParents of school-age children.",
    );
    expect(withTitles).toContain('class="section-title">Objective</h2>');
    expect(withTitles).toContain('class="section-rule"');
    expect(withTitles).toContain("Grow trial starts.");
    expect(withTitles).toContain('class="section-title">Audience</h2>');
    const persian = campaignDocumentHtml(
      "هدف کمپین رشد فروش است.\n\nمخاطب اصلی والدین هستند.",
    );
    expect(persian).toContain("<h1>کمپین</h1>");
    expect(persian).toContain('lang="fa"');
    const englishFile = campaignDocumentHtml(
      "هدف کمپین رشد فروش است.\n\nمخاطب اصلی والدین هستند.",
      "Campaign",
      "en",
    );
    expect(englishFile).toContain('lang="en"');
    expect(englishFile).toContain('dir="ltr"');
    expect(persian).not.toContain("data-content-calendar");
    const calendar = campaignDocumentHtml(
      [
        "آبان ۱۴۰۴",
        "۱۴۰۴/۰۸/۲۴ | اینستاگرام | معرفی محصول",
        "۱۴۰۴/۰۸/۲۵ | استوری | پشت صحنه",
      ].join("\n"),
      "Calendar",
    );
    expect(calendar).toContain("<h1>تقویم محتوایی</h1>");
    expect(calendar).toContain('data-content-calendar="1"');
    expect(calendar).toContain('class="cal-grid"');
    expect(calendar).toContain("آبان ۱۴۰۴");
    expect(calendar).toContain("معرفی محصول");
    expect(calendar).toContain("پشت صحنه");
    expect(calendar).toContain(">۲۴<");
    expect(jalaliToGregorian(1404, 8, 24)).toEqual({ gy: 2025, gm: 11, gd: 15 });
    const englishCalendar = campaignDocumentHtml(
      ["November 2026", "2026-11-15 | Instagram | Launch post"].join("\n"),
      "Calendar",
    );
    expect(englishCalendar).toContain('class="cal-grid"');
    expect(englishCalendar).toContain("November 2026");
    expect(englishCalendar).toContain("Launch post");
    expect(englishCalendar).toContain(">Sun<");
    expect(persian).toContain('lang="fa"');
    expect(persian).toContain('dir="rtl"');
    expect(persian).toContain("text-align:right");
    const overlay = publicationOverlayHtml("Visit the booth");
    expect(overlay).toContain("<p>Visit the booth</p>");
    const document = [
      "Campaign objective: grow trial starts.",
      "Target audience: parents of school-age children.",
      "Primary message: trust the routine.",
      "Channel plan: Instagram, search, and clinic posters.",
      "Timeline: four-week rollout with weekly creative refreshes.",
      "Budget: focus spend on the first two weeks.",
    ].join("\n\n");
    expect(campaignDocumentReady(document)).toBe(true);
    expect(sectionDocumentReady("skills-kondor-copywriter", document)).toBe(true);
    expect(sectionDocumentReady("skills-kondor-social", document)).toBe(true);
    expect(sectionDocumentReady("skills-kondor-calendar", document)).toBe(false);
    expect(
      sectionDocumentReady(
        "skills-kondor-calendar",
        [
          "تقویم محتوایی — آبان ۱۴۰۴. هر پست یک نقش جدا دارد و ادعای درمانی ندارد.",
          "۱۴۰۴/۰۸/۲۴ | اینستاگرام | معرفی محصول برای حافظه و حضور ذهن",
          "۱۴۰۴/۰۸/۲۵ | استوری | پشت صحنه مراقبت روزانه بدون وعده درمان",
        ].join("\n"),
      ),
    ).toBe(true);
    expect(sectionDocumentReady("skills-kondor-copywriter", "Which headline?")).toBe(
      false,
    );
    expect(sectionDocumentReady("skills-kondor-image-generator", document)).toBe(
      false,
    );
    expect(
      approvedCampaignDocument("skills-kondor-campaign", "تایید", [
        { prompt: "کمپین", answer: document },
      ]),
    ).toContain("Campaign objective");
    expect(
      approvedCampaignDocument("skills-kondor-campaign", "تایید", [
        {
          prompt: "کمپین",
          answer: "این مخاطب مناسب است؟ گزینه‌ها را بگو تا ادامه دهیم.",
        },
      ]),
    ).toBeNull();
    expect(
      campaignContinuePrompt("skills-kondor-campaign", "تایید"),
    ).toContain("finished campaign file");
    const downloadOffer = [
      "کمپین نهایی برای Memowell آماده شده است. شما می‌توانید آن را از طریق لینک زیر دانلود کنید:",
      "دانلود کمپین Memowell",
    ].join("\n\n");
    expect(offersBareDownloadLink(downloadOffer)).toBe(true);
    expect(stripDownloadOffer(downloadOffer)).toBe("");
    expect(stripDownloadOffer(`${document}\n\n${downloadOffer}`)).toBe(document);
    expect(
      downloadDocumentForPage("skills-kondor-campaign", downloadOffer, [document]),
    ).toBe(document);
    expect(
      downloadDocumentForPage("skills-kondor-campaign", "کدام محصول؟", [document]),
    ).toBeNull();
    expect(offersBareDownloadLink("فایل برای دانلود آماده است.")).toBe(false);
    const brief =
      "لطفاً brief را تأیید کنید تا کمپین را بنویسم: محصول‌ها Strowell و Memowell، رویکرد Storytelling، مخاطب medical، هدف آگاهی و آموزش، بازار UAE، خروجی اجرایی poster، و زبان متن داخل پوستر Persian.";
    expect(campaignDocumentReady(brief)).toBe(false);
    const decisionSummary = [
      "خلاصه‌ی تصمیم‌های این چت:",
      "محصول‌ها: Memowell و Strowell (فقط این دو)",
      "رویکرد: Storytelling",
      "مخاطب اصلی: مراقب بیمار (Caregiver)",
      "هدف: را خودم از دل پژوهش تعیین می‌کنم، طبق درخواست شما",
      "خروجی: فقط مرحله‌ی پژوهش کمپین (CampaignIntelligence). استراتژی، ایده، پیام‌ها، برنامه اجرا، سنجش و تولید تصویر یا ویدیو در این مرحله نیستند.",
      "بازار: پیش‌فرض برند، یعنی امارات/دبی و بعد کشورهای شورای همکاری خلیج فارس",
      "زبان خروجی: انگلیسی، چون پیش‌فرض برند است. اگر فارسی می‌خواهید همین الان بگویید.",
      "این کمپین در گفتگو نوشته شد. آن را دانلود می‌کنید؟",
    ].join("\n");
    expect(campaignDocumentReady(decisionSummary)).toBe(false);
    expect(
      approvedCampaignDocument("skills-kondor-campaign", "تایید", [
        { prompt: "کمپین", answer: decisionSummary },
      ]),
    ).toBeNull();
    expect(
      wantsGeneratedDownload("تایید", [
        { prompt: "کمپین", answer: decisionSummary },
      ]),
    ).toBe(false);
    expect(withCampaignDownloadQuestion(decisionSummary, "تایید")).toBe(
      decisionSummary.trim(),
    );
    const collectedInputs = [
      "تمام ورودی‌های لازم این مهارت در این گفتگو جمع شده است:",
      "",
      "- برند و محصولات: Kondor، یعنی Genuwell و Strowell",
      "- رویکرد: Storytelling",
      "- مخاطب: پزشکان و متخصصان (HCP / medical)",
      "- هدف: افزایش آگاهی",
      "- بازار: امارات",
      "- خروجی: فقط برنامه کمپین (پژوهش، راهبرد، ایده خلاق، پیام‌ها، اجرا و سنجش)، بدون تصویر آماده",
    ].join("\n");
    expect(campaignDocumentReady(collectedInputs)).toBe(false);
    expect(withCampaignDownloadQuestion(collectedInputs)).toBe(collectedInputs.trim());
    expect(
      wantsGeneratedDownload("بله", [{ prompt: "خروجی", answer: collectedInputs }]),
    ).toBe(false);
    expect(
      approvedCampaignDocument("skills-kondor-campaign", "بله", [
        { prompt: "خروجی", answer: collectedInputs },
      ]),
    ).toBeNull();
    expect(
      campaignReplyStalled(
        "skills-kondor-campaign",
        "بله",
        collectedInputs,
        [{ prompt: "خروجی", answer: collectedInputs }],
      ),
    ).toBe(true);
    expect(campaignContinuePrompt("skills-kondor-campaign", "بله")).toContain(
      "Write the finished campaign file",
    );
    expect(
      approvedCampaignDocument("skills-kondor-campaign", "تایید", [
        { prompt: "کمپین", answer: brief },
      ]),
    ).toBeNull();
    expect(withCampaignDownloadQuestion(document, "تایید")).toContain(
      "Do you want a file made for download?",
    );
    const persianCampaign = [
      "هدف این کمپین افزایش آگاهی پزشکان در امارات درباره Genuwell و Strowell است.",
      "مخاطب اصلی پزشکان و متخصصان هستند و پیام بر حمایت روزمره از بیمار تکیه دارد.",
      "برنامه رسانه ویزیت علمی و اینستاگرام را در چهار هفته پوشش می‌دهد.",
    ].join("\n\n");
    expect(withCampaignDownloadQuestion(persianCampaign)).toContain(
      "فایل آن را برای دانلود بسازم؟",
    );
    expect(
      wantsGeneratedDownload("تایید", [
        { prompt: "کمپین", answer: withCampaignDownloadQuestion(document, "تایید") },
      ]),
    ).toBe(true);
    expect(
      wantsGeneratedDownload("تایید", [{ prompt: "کمپین", answer: brief }]),
    ).toBe(false);
    expect(
      approvedCampaignDocument("skills-kondor-publication", "تایید", [
        { prompt: "کمپین", answer: document },
      ]),
    ).toBeNull();
  });

  it("writes a social calendar in the chat before saving a Social file", () => {
    const brief = [
      "بریف تقویم محتوایی (نسخه ۱)",
      "مسیر: content_mix",
      "محصولات: Memowell و Strowell",
      "بازه: ۳۰ روز، از ۲۰ آذر ۱۴۰۵ تا ۱۹ دی ۱۴۰۵",
      "هدف: آموزش مخاطب",
      "مخاطب: بیماران",
      "پلتفرم: Instagram",
      "آیا این بریف را تأیید می‌کنید؟",
    ].join("\n");
    expect(socialDocumentReady(brief)).toBe(false);
    expect(
      approvedSocialDocument("skills-kondor-social", "تایید", [
        { prompt: "تقویم", answer: brief },
      ]),
    ).toBeNull();
    expect(wantsSocialDownload("تایید", [{ prompt: "تقویم", answer: brief }])).toBe(
      false,
    );
    const calendar = [
      "تقویم محتوایی — آذر ۱۴۰۵. هر روز یک پست جدا دارد و ادعای درمانی ندارد.",
      "۱۴۰۵/۰۹/۲۰ | Instagram | Memowell cognitive health, no Alzheimer claim",
      "۱۴۰۵/۰۹/۲۱ | Instagram | Strowell stress resilience, no stroke claim",
      "۱۴۰۵/۰۹/۲۲ | Instagram | Caregiver education without a miracle promise",
    ].join("\n");
    const asked = withSocialDownloadQuestion(calendar, "fa");
    expect(asked).toContain("این تقویم نوشته شد. فایل آن را برای دانلود بسازم؟");
    expect(
      withSocialDownloadQuestion(calendar, "en"),
    ).toContain("The calendar is written. Do you want a file made for download?");
    expect(socialDocumentReady(asked)).toBe(true);
    expect(
      wantsSocialDownload("تایید", [{ prompt: "تقویم", answer: asked }]),
    ).toBe(true);
    const saved = approvedSocialDocument("skills-kondor-social", "تایید", [
      { prompt: "یک تقویم برای اینستاگرام", answer: asked },
    ]);
    expect(saved).toContain("۱۴۰۵/۰۹/۲۰");
    expect(saved).not.toContain("یک تقویم برای اینستاگرام");
    const html = campaignDocumentHtml(calendar, "Social", "fa");
    expect(html).toContain("<h1>Social</h1>");
    expect(downloadCardTitle(html)).toBe("Social");
  });
});
