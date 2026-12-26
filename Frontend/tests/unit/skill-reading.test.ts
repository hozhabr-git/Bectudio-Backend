import { describe, expect, it } from "vitest";

import {
  clarifySkipIntakeWording,
  extractIntakeSections,
  skillReadingFidelityRule,
} from "@/features/agents/skills/skill-reading";
import { composeVipSkillPrompt } from "@/features/agents/skills/vip-files";
import { skillProductionContract } from "@/features/agents/runs/skill-production-contract";

describe("skill reading fidelity", () => {
  it("clarifies skip-intake wording so missing chat intake is still asked", () => {
    expect(
      clarifySkipIntakeWording(
        "Do not invent ideas.\nDo not repeat creative intake. Return conflicts.",
      ),
    ).toContain("ask every unanswered required intake question");
    expect(
      clarifySkipIntakeWording(
        "Do not invent ideas.\nDo not repeat creative intake. Return conflicts.",
      ),
    ).not.toContain("Do not repeat creative intake");
  });

  it("extracts mandatory intake including audience category", () => {
    const intake = extractIntakeSections(`
# Role
Ignore this.

# Mandatory intake sequence — HARD LOCK
Ask audience then product.

## Question 1 — Audience
Who is the target audience?
1. Doctors & Specialists
2. Patients

## Question 2 — Product
Which product?

# Creative direction layer
Not intake.
`);
    expect(intake).toContain("Mandatory intake sequence");
    expect(intake).toContain("Who is the target audience?");
    expect(intake).toContain("Doctors & Specialists");
    expect(intake).not.toContain("Creative direction layer");
  });

  it("puts reading fidelity into the production contract once", () => {
    const prompt = skillProductionContract(true);
    expect(prompt).toContain(skillReadingFidelityRule);
    expect(prompt).toContain("audience");
    expect(skillReadingFidelityRule).toContain("Do not skip a line");
    expect(skillReadingFidelityRule).toContain("Wait for the user's own answer");
    expect(skillReadingFidelityRule).toContain(
      "write every real name from the loaded skill package into that same chat question",
    );
    expect(skillReadingFidelityRule).toContain("The product appearance is locked");
    expect(skillReadingFidelityRule).toContain("Never reprint a creative concept");
    expect(skillReadingFidelityRule).toContain("تأیید");
  });

  it("loads plugin intake into Kondor generator prompts when available", () => {
    const prompt = composeVipSkillPrompt({
      service: "kondor-image-generator",
      body: "Do not invent ideas, scenes, text, layouts or scenarios.\nDo not repeat creative intake. Return conflicts with reason, next_owner and repair.",
      agentKey: "SKILLS_KONDOR_NEW_HOZHI_KONDOR_IMAGE_GENERATOR",
    });

    expect(prompt).toContain("ask every unanswered required intake question");
    expect(skillProductionContract(true)).toContain(skillReadingFidelityRule);
    expect(prompt).not.toMatch(/Do not repeat creative intake\.?/);
    expect(prompt).toContain("Read every loaded document");
    const live = composeVipSkillPrompt({
      service: "kondor-image-generator",
      body: "Do not repeat creative intake.",
      agentKey: "SKILLS_KONDORS_HOZHI_KONDOR_IMAGE_GENERATOR",
    });
    expect(live).toContain("مخاطب اصلی این تصویر کدام گروه است؟");
    expect(live).toContain("Who is the target audience?");
    expect(live).not.toMatch(/Do not follow another skill's rules/);
    expect(live).not.toMatch(/not operational authority/);
    expect(live).toContain("Write the finished result in the language this skill's own rules name");
  });

  it("keeps social and publication in the first chat language", () => {
    const englishDefault =
      "Output language: Kondor work is in English by default (K7 OWNER-20261102-FONT). Start the target project in English (for example `--language en`) unless the user explicitly asks for Persian; English text uses Prompt, Persian text uses Dubai.";
    const social = composeVipSkillPrompt({
      service: "kondor-social",
      body: englishDefault,
      agentKey: "SKILLS_KONDORS_HOZHI_KONDOR_SOCIAL",
    });
    expect(social).toContain("first message in this chat");
    expect(social).toContain("Do not start a new project");
    expect(social).not.toContain("Start the target project in English");
    const publication = composeVipSkillPrompt({
      service: "kondor-publication",
      body: englishDefault,
      agentKey: "SKILLS_KONDORS_HOZHI_KONDOR_PUBLICATION",
    });
    expect(publication).toContain("Keep this chat's earlier questions and answers");
    expect(publication).not.toContain("Start the target project in English");
  });
});
