import { describe, expect, it } from "vitest";

import {
  parseSkillAgentRuntime,
  skillAgentGeneratesImages,
} from "@/features/agents/runs/skill-agent-runtimes";

describe("skill agent runtimes", () => {
  it("defaults the skill agent to ChatGPT", () => {
    expect(parseSkillAgentRuntime(undefined)).toBe("openai-responses");
    expect(parseSkillAgentRuntime("openai-agents")).toBe("openai-agents");
    expect(parseSkillAgentRuntime("claude")).toBe("claude");
  });

  it("lets ChatGPT and OpenAI Agents generate the image themselves", () => {
    expect(skillAgentGeneratesImages("openai-responses")).toBe(true);
    expect(skillAgentGeneratesImages("openai-agents")).toBe(true);
    expect(skillAgentGeneratesImages("claude")).toBe(false);
  });
});
