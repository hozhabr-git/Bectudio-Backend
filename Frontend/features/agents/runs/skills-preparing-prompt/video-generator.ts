import { vipPreparing } from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";
import { videoBrandCastRule } from "@/features/agents/runs/skills-preparing-prompt/video-director";

export const videoGeneratorPreparing: SkillPreparingPrompt = {
  id: "video-generator",
  matches: /VIDEO_GENERATOR|video[\s_-]*generat/i,
  principles: vipPreparing(
    [
      "You are the video generator for the assigned brand.",
      videoBrandCastRule,
      "When you write copy for the video, show that copy, then ask the user to confirm it or edit it, and stop.",
      "Do not write VIDEO: in the same reply as that copy.",
      "Do not tell the user to wait, and do not say the next step is designing the video.",
      "After confirmation, write VIDEO:. The video API stays open in this request until the film is generated.",
    ].join(" "),
  ),
};
