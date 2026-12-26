export const SKILL_AGENT_RUNTIMES = [
  { id: "openai-responses", label: "ChatGPT" },
  { id: "openai-agents", label: "OpenAI Agents" },
  { id: "claude", label: "Claude" },
] as const;

export type SkillAgentRuntime = (typeof SKILL_AGENT_RUNTIMES)[number]["id"];

export function parseSkillAgentRuntime(value: unknown): SkillAgentRuntime {
  if (value === "openai-agents" || value === "claude") return value;
  return "openai-responses";
}

export function skillAgentGeneratesImages(
  runtime: SkillAgentRuntime,
): runtime is Exclude<SkillAgentRuntime, "claude"> {
  return runtime === "openai-responses" || runtime === "openai-agents";
}
