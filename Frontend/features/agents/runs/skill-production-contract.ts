import {
  designMockupRule,
  presentationChangeRule,
} from "@/features/agents/runs/design-mockup";
import { chosenSubjectRule } from "@/features/agents/runs/prompts";
import { skillReadingFidelityRule } from "@/features/agents/skills/skill-reading";
import {
  choiceQuestionRule,
  generationApprovalRule,
  scenarioBeforeGenerationRule,
} from "@/features/agents/skill-services/question-resolution";

/**
 * Production gates sent once, from the skill agent.
 * System prompts and runtime feed contracts do not repeat this block.
 */
export function skillProductionContract(visual: boolean) {
  const shared = [
    "Ask one question per reply, then stop. Wait for one answer before asking the next question. Do not ask two questions in the same reply.",
    choiceQuestionRule(),
    skillReadingFidelityRule,
  ];
  if (!visual) return shared.join("\n\n");
  return [
    ...shared,
    scenarioBeforeGenerationRule,
    generationApprovalRule,
    chosenSubjectRule,
    designMockupRule,
    presentationChangeRule,
  ].join("\n\n");
}
