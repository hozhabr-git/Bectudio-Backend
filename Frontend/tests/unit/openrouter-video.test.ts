import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { agentSkillManifest, agentSkillsByKey } from "@/features/agents/skills/generated";

const videoSource = readFileSync(
  resolve(process.cwd(), "lib/video/openrouter-strategy.ts"),
  "utf8",
);

describe("Director video generation contract", () => {
  it("submits async OpenRouter video jobs and polls for mp4 content", () => {
    expect(videoSource).toContain("https://openrouter.ai/api/v1/videos");
    expect(videoSource).toContain("resolution: selectedQuality");
    expect(videoSource).toContain("generate_audio: true");
    expect(videoSource).toContain("/content?index=0");
  });

  it("packages the brand video director skill with Brand Brain references", () => {
    expect(agentSkillManifest).toContainEqual(
      expect.objectContaining({
        key: "VIDEO_GENERATOR",
        name: "Director",
        referenceCount: 5,
      }),
    );
    const skill = agentSkillsByKey.VIDEO_GENERATOR ?? "";
    expect(skill).toContain("# Director Skill");
    expect(skill).toContain("Brand Brain");
    expect(skill).toContain("prompt-director.md");
    expect(skill).toContain("brain-usage.md");
    expect(skill).toContain("@FileName");
    expect(skill).toContain("exact hex values");
  });

  it("follows the director skill without a platform color policy", () => {
    const llmSource = readFileSync(
      resolve(process.cwd(), "features/agents/runs/llm.ts"),
      "utf8",
    );
    const serviceSource = readFileSync(
      resolve(process.cwd(), "features/agents/runs/services.ts"),
      "utf8",
    );
    expect(llmSource).toContain("getAgentSystemPrompt(");
    expect(llmSource).toContain("\"VIDEO_GENERATOR\"");
    expect(llmSource).toContain("resolveRuntimeSkillPrompt");
    expect(llmSource).not.toContain("exact color codes or palette with hex values");
    expect(llmSource).toContain("visualBrandKnowledgeQuery");
    expect(llmSource).toContain("loadSkillBrainKnowledge");
    expect(llmSource).not.toContain("do not dump Brand Brain");
    expect(serviceSource).toContain("loadSkillBrainKnowledge");
    expect(serviceSource).not.toContain("getLayeredBrandInstruction");
    expect(serviceSource).toContain("brandStills.map((still) => still.id)");
    expect(serviceSource).toContain("referenceAssetNames: collected.names");
  });
});
