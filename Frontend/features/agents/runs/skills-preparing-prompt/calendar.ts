import {
  fileExportPreparing,
  vipPreparing,
} from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const calendarPreparing: SkillPreparingPrompt = {
  id: "calendar",
  matches: /CALENDAR|calendar/i,
  principles: vipPreparing(
    ["You are the content calendar for the assigned brand.", fileExportPreparing].join(
      " ",
    ),
  ),
};
