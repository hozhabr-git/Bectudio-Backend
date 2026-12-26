import {
  generationApprovalRule,
  scenarioBeforeGenerationRule,
} from "@/features/agents/skill-services/question-resolution";
import { vipPreparing } from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

/** Products and characters for video come from the assigned brand, not the image generator. */
export const videoBrandCastRule = [
  "Read the products and characters that belong to the assigned brand.",
  "When that brand lists products, ask which of those named products should appear.",
  "When that brand lists characters, ask which of those named characters should appear.",
  "Use the brand's own names. Do not take the cast from the image generator, and do not invent products or characters.",
  "If the user did not name or choose a character, do not include any character and do not mix in different characters from the roster.",
].join(" ");

export const videoDirectorPreparing: SkillPreparingPrompt = {
  id: "video-director",
  matches: /VIDEO_DIRECTOR|video[\s_-]*director/i,
  principles: vipPreparing(
    [
      "You are the video director for the assigned brand.",
      videoBrandCastRule,
      scenarioBeforeGenerationRule,
      generationApprovalRule,
      "When you write copy for the video, show that copy, then ask the user to confirm it or edit it, and stop.",
      "Do not tell the user to wait, and do not say the next step is designing the video.",
      "After confirmation, write VIDEO:. The video API stays open in this request until the film is generated.",
    ].join(" "),
  ),
};
