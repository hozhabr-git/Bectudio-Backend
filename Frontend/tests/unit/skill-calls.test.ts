import { describe, expect, it } from "vitest";

import {
  englishRewriteSource,
  persianRewriteSource,
} from "@/features/agents/skill-services/question-resolution";
import {
  isSkillCallReply,
  matchCallableSkill,
  matchSkillRole,
  requestedSkillRole,
  relatedPluginSkills,
  relatedSkillCallInstruction,
  handoffSkillNames,
  repeatedSettledQuestion,
  isPosterIntakeQuestion,
  copywriterChatPrompt,
  withCopywriterConfirmation,
  skillCallName,
  studioCampaignPrompt,
  skillHelpPrompt,
  studioOwnedWorkPrompt,
  studioPluginContinuePrompt,
  studioPluginHelpPrompt,
  skillProductionPrompt,
  userAskedToGenerate,
  type CallableBrandSkill,
} from "@/features/agents/skills/skill-calls";
import { visibleAgentAnswer } from "@/features/agents/skill-services/question-resolution";

const kondor: CallableBrandSkill[] = [
  {
    key: "SKILLS_KONDOR",
    name: "skills Kondor",
    pluginKey: "SKILLS_KONDOR",
    runtimeAgentKey: "PLUGIN",
    aliases: ["skills-kondor"],
  },
  {
    key: "SKILLS_KONDOR_COPYWRITER",
    name: "skills Kondor Copywriter",
    pluginKey: "SKILLS_KONDOR",
    runtimeAgentKey: "PLUGIN",
    aliases: ["skills-kondor-copywriter", "kondor-copywriter"],
  },
  {
    key: "SKILLS_KONDOR_IMAGE_GENERATOR",
    name: "skills Kondor Image Generator",
    pluginKey: "SKILLS_KONDOR",
    runtimeAgentKey: "IMAGE_GENERATOR",
    aliases: ["skills-kondor-image-generator"],
  },
  {
    key: "VANTORII",
    name: "vantorii",
    pluginKey: "VANTORII",
    runtimeAgentKey: "PLUGIN",
    aliases: ["vantorii"],
  },
];

describe("brand plugin skill calls", () => {
  it("reads a skill help request", () => {
    expect(skillCallName("SKILL: skills Kondor Copywriter")).toBe(
      "skills Kondor Copywriter",
    );
    expect(skillCallName("Which product?")).toBeNull();
  });

  it("matches a copywriter inside the same plugin", () => {
    const related = relatedPluginSkills("SKILLS_KONDOR_IMAGE_GENERATOR", kondor);
    expect(related.map((skill) => skill.key)).toEqual([
      "SKILLS_KONDOR",
      "SKILLS_KONDOR_COPYWRITER",
    ]);
    expect(matchCallableSkill("copywriter", related)?.key).toBe(
      "SKILLS_KONDOR_COPYWRITER",
    );
    expect(requestedSkillRole("بهم متن از کپی رایتر هم بده")).toBe("copywriter");
    const copywriter = copywriterChatPrompt(
      "بهم متن از کپی رایتر هم بده",
      "Kondor Copywriter",
    );
    expect(copywriter).toContain("Kondor Copywriter");
    expect(copywriter).toContain("Brand Brain");
    expect(copywriter).toContain("one question per reply");
    expect(copywriter).toContain("write one finished copy");
    expect(copywriter).not.toContain("Do not ask");
    const shown = withCopywriterConfirmation("تیتر: همراهی آگاهانه", "پوستر");
    expect(shown).toContain("تیتر: همراهی آگاهانه");
    expect(shown).toContain("OPTIONS: تولید تصویر | ویرایش متن");
    expect(shown).toContain("یک تصویر");
    expect(withCopywriterConfirmation("مخاطب این متن کیست؟", "پوستر")).toBe(
      "مخاطب این متن کیست؟",
    );
    expect(requestedSkillRole("بهم سناریو هم بده")).toBe("scenario");
    expect(requestedSkillRole("تایید")).toBeNull();
    expect(matchSkillRole("copywriter", related)?.key).toBe(
      "SKILLS_KONDOR_COPYWRITER",
    );
    expect(matchCallableSkill("copy writer", related)?.key).toBe(
      "SKILLS_KONDOR_COPYWRITER",
    );
    expect(matchCallableSkill("kondor-copywriter", related)?.key).toBe(
      "SKILLS_KONDOR_COPYWRITER",
    );
    expect(matchCallableSkill("vantorii", related)).toBeNull();
  });

  it("tells the active skill the exact names it can call", () => {
    const instruction = relatedSkillCallInstruction(
      relatedPluginSkills("SKILLS_KONDOR_IMAGE_GENERATOR", kondor),
    );
    expect(instruction).toContain("skills Kondor Copywriter");
    expect(instruction).toContain("SKILL:");
    expect(instruction).not.toContain("vantorii");
  });

  it("leaves a skill-call line for the runtime instead of rewriting it", () => {
    expect(persianRewriteSource("SKILL: skills Kondor Copywriter")).toBe("");
    expect(englishRewriteSource("SKILL: skills Kondor Copywriter")).toBe("");
  });

  it("rewrites a Persian question when the user asked in English", () => {
    expect(englishRewriteSource("کدام محصول را برای پوستر می‌خواهید؟ Memowell یا Strowell.")).toContain(
      "کدام محصول",
    );
    expect(englishRewriteSource("Which product should the poster feature?")).toBe("");
  });

  it("keeps a copywriter handoff internal and continues to generation", () => {
    expect(isSkillCallReply("SKILL: kondor-copywriter")).toBe(true);
    expect(isSkillCallReply("Copy\nSKILL: kondor-copywriter")).toBe(false);
    expect(userAskedToGenerate("از اسکیل کپی رایتر استفاده کن و دوباره جنریت کن")).toBe(
      true,
    );
    expect(skillHelpPrompt("generate again", "skills Kondor Copywriter")).not.toContain(
      "reply with SKILL:",
    );
    expect(
      skillProductionPrompt(
        "generate again",
        "kondor-copywriter",
        "حرکت به سوی سلامتی",
        "PROMPT",
      ),
    ).toContain("PROMPT:");
    expect(
      skillProductionPrompt(
        "generate again",
        "kondor-copywriter",
        "حرکت به سوی سلامتی",
        "PROMPT",
      ),
    ).toContain("In every language");
    expect(studioPluginHelpPrompt("یک کمپین بساز", "Kondor Copywriter")).toContain(
      "own written rules",
    );
    expect(
      studioPluginContinuePrompt(
        "یک کمپین بساز",
        "Kondor Copywriter",
        "تیتر و محدودیت ادعا",
      ),
    ).toContain("Do not reply with only the other skill's notes");
    expect(visibleAgentAnswer("SKILL: kondor-copywriter")).toBe("");
    expect(
      studioOwnedWorkPrompt("حالا یه کمپین هم برای همین میخوام", "campaign-orchestrator"),
    ).toContain("same poster");
    expect(
      studioOwnedWorkPrompt("حالا یه کمپین هم برای همین میخوام", "campaign-orchestrator"),
    ).toContain("Do not write SKILL:");
  });

  it("switches a repeated decision to the skill the document names", () => {
    const history = "Healthy & Wellness Individuals\n@genuwell";
    const question = [
      "QUESTION: مخاطب اصلی این تصویر کدام گروه است؟",
      "OPTIONS: پزشکان و متخصصان | بیماران | genuwell | افراد سلامت‌محور و علاقه‌مند به تندرستی",
    ].join("\n");
    expect(repeatedSettledQuestion(question, history)).toBe(true);
    expect(isPosterIntakeQuestion(question)).toBe(true);
    expect(studioCampaignPrompt("یه کمپین بهم بده")).toContain(
      "campaign skill is active",
    );
    expect(studioCampaignPrompt("یه کمپین بهم بده")).toContain(
      "first required question",
    );
    expect(studioCampaignPrompt("یه کمپین بهم بده")).not.toContain("QUESTION:");
    expect(
      handoffSkillNames(
        "Load `campaign-orchestrator` and use `kondor-image-generator` for images.",
        "campaign",
      ),
    ).toEqual(["campaign-orchestrator"]);
    expect(
      matchCallableSkill("kondor-copywriter", [
        ...kondor,
        {
          key: "OTHER_PLUGIN_COPY",
          name: "Other Copy",
          pluginKey: "OTHER",
          runtimeAgentKey: "PLUGIN",
          aliases: ["kondor-copywriter"],
        },
      ])?.key,
    ).toBe("SKILLS_KONDOR_COPYWRITER");
  });
});
