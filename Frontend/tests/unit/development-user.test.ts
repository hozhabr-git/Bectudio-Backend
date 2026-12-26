import { describe, expect, it } from "vitest";

import {
  chosenSkillName,
  isDevelopmentUserBrand,
  skillDisplayName,
  skillPathForName,
  studioKindForSkill,
} from "@/features/development/access";
import { developmentTryPath } from "@/lib/routes";
import {
  composePluginTalkDocument,
  composeTrySkillDocument,
  isDocumentReply,
  readyToGenerate,
  studioTryContract,
  tryExecutionPrompt,
  trySkillKey,
  wantsWebSearch,
} from "@/features/development/try-skill";

describe("development user", () => {
  it("recognizes the development-user assignment", () => {
    expect(isDevelopmentUserBrand("development-user")).toBe(true);
    expect(isDevelopmentUserBrand(" Development-User ")).toBe(true);
    expect(isDevelopmentUserBrand("Acme")).toBe(false);
  });

  it("maps generated skills onto the studio chats", () => {
    expect(studioKindForSkill("plugins/image-studio/skills/poster/SKILL.md").label).toBe("Image");
    expect(studioKindForSkill("skills/video-director/SKILL.md").studioSlug).toBe("director");
    expect(studioKindForSkill("skills/social-writer/SKILL.md").label).toBe("Social");
    expect(studioKindForSkill("skills/campaign-planner/SKILL.md").studioSlug).toBe(
      "campaign-designer",
    );
    expect(skillDisplayName("skills/campaign-planner/SKILL.md")).toBe("campaign-planner");
    expect(
      skillDisplayName(
        "skills/poster/SKILL.md",
        '---\nname: "Kondor Poster"\n---\n\n# Poster\n',
      ),
    ).toBe("Kondor Poster");
    const files = [
      {
        path: "skills/poster/SKILL.md",
        content: '---\nname: "Kondor Poster"\n---\n',
      },
      {
        path: "skills/story/SKILL.md",
        content: '---\nname: "Brand Story"\n---\n',
      },
    ];
    expect(chosenSkillName(files, "Brand Story")).toBe("Brand Story");
    expect(chosenSkillName(files)).toBe("Kondor Poster");
    expect(
      skillPathForName(
        [
          { path: "skills/poster/SKILL.md", name: "Kondor Poster" },
          { path: "skills/story/SKILL.md", name: "Brand Story" },
        ],
        "brand story",
      ),
    ).toBe("skills/story/SKILL.md");
    expect(developmentTryPath("project-1", "Kondor Poster")).toBe(
      "/development/try?project=project-1&skill=Kondor+Poster",
    );
  });

  it("builds a try document from the chosen skill and its references", () => {
    const files = [
      { path: "skills/poster/SKILL.md", content: "Draw the poster." },
      { path: "skills/poster/references/palette.md", content: "Blue and gold." },
      { path: "skills/other/SKILL.md", content: "Leave this out." },
    ];
    const document = composeTrySkillDocument(files, "skills/poster/SKILL.md");
    expect(document).toContain("Draw the poster.");
    expect(document).toContain("palette.md");
    expect(document).not.toContain("Leave this out.");
    expect(composePluginTalkDocument(files, "Kondor").startsWith("Plugin: Kondor")).toBe(true);
    expect(trySkillKey("skills/poster/SKILL.md").startsWith("try-")).toBe(true);
    expect(trySkillKey("skills/poster/SKILL.md").length).toBeLessThanOrEqual(80);
    expect(studioTryContract("IMAGE_GENERATOR")).toContain("PROMPT:");
    expect(studioTryContract("VIDEO_GENERATOR")).toContain("VIDEO:");
    expect(studioTryContract("SECURE_CHAT")).toBe("");
  });

  it("reads the skill and waits for confirmation before a picture", () => {
    const prompt = tryExecutionPrompt("Draw the poster with the brand logo.", "picture");
    expect(prompt).toContain("Draw the poster with the brand logo.");
    expect(prompt).toContain("one question at a time");
    expect(prompt).toContain("Should I generate it now?");
    expect(prompt).toContain("بسازمش؟");
    const asked = [
      { role: "assistant", content: "Should I generate it now?" },
      { role: "user", content: "yes" },
    ];
    expect(readyToGenerate(asked, "picture")).toBe(true);
    expect(readyToGenerate(asked, "talk")).toBe(false);
    expect(wantsWebSearch("search the web for the logo rules")).toBe(true);
    expect(wantsWebSearch("جستجو کن")).toBe(true);
    expect(wantsWebSearch("Who is this for?")).toBe(false);
    expect(isDocumentReply(`${"Finished campaign copy. ".repeat(12)}`)).toBe(true);
    expect(isDocumentReply("Should I generate it now?")).toBe(false);
    expect(
      readyToGenerate(
        [
          { role: "assistant", content: "Who is this for?" },
          { role: "user", content: "yes" },
        ],
        "picture",
      ),
    ).toBe(false);
    expect(
      readyToGenerate([{ role: "user", content: "Make the background blue." }], "picture"),
    ).toBe(false);
    expect(
      readyToGenerate(
        [{ role: "user", content: "Make the background blue." }],
        "picture",
        true,
      ),
    ).toBe(true);
    expect(
      readyToGenerate([{ role: "user", content: "What color is the sky?" }], "picture", true),
    ).toBe(false);
  });
});
