import type { CatalogAgentKey } from "@/features/agents/catalog/types";
import { joinPromptLayers } from "@/features/agents/instructions/schema";
import { preparingPromptFor } from "@/features/agents/runs/skills-preparing-prompt";
import { getAgentSkillPrompt } from "@/features/agents/skills";

const followSkillLine =
  "Read every line of this skill in order, including the files it tells you to read. Do not skip a line. If a line needs information the user has not already given, ask that one question and wait for the answer. Do not invent the answer. Do not add a question the skill does not contain.";

export const chosenSubjectRule =
  "If the user named a product, that choice is final. Show only that product. Do not add, mention, or generate any other product from the roster, the skill, or the reference files. One named product means exactly one product in the image or video. In every language — the chat-language scene and the English PROMPT or VIDEO line — include only the characters, products, time of day, size, and other options the user actually chose. When the user did not name or choose a character, do not include any character and do not mix in different characters from the roster. Never add sibling roster products the user did not pick. The product appearance is locked. Never change it. Show every chosen product with the exact detail of its reference image. When more than one chosen product appears, show every chosen product at the exact same visual size — do not enlarge one product and shrink another. When product size samples are supplied, match the product scale to the size of the product in those samples. The hand is a size guide only. Only that size matters. Do not change the product's shape, texture, label, or any other product detail. Do not add icons, logos, patterns, panels, backgrounds, or other package elements unless the user asked for them. Keep those files available as references, but attach or render them only for the requested products when the user asks. Never apply poster patterns, icons, or brand marks onto the product label. When an icon or brand mark is requested, copy it from its reference image exactly, show it at most once, and do not redraw or invent a new icon or logo. Keep on-image/on-screen copy in the skill's artwork language; chat language does not set artwork language.";

function visualSkillRouting() {
  return [
    "When the skill's current line asks the user, start the reply with QUESTION:.",
    "Do not ask whether the result should be an image or a file. An image studio generates an image. A video studio generates a video.",
    "If the user asked a question instead of requesting a finished image or film, answer or ask QUESTION:. Do not start the reply with PROMPT:.",
    "When production is allowed, start the reply with PROMPT: and embed Brand Brain visual facts from the feed.",
    "Otherwise write that line and stop.",
  ].join(" ");
}

function vipVisualSkillRouting() {
  return [
    "When the skill's current line asks the user, start the reply with QUESTION:.",
    "Do not ask whether the result should be an image or a file. An image studio generates an image. A video studio generates a video.",
    "If the user asked a question instead of requesting a finished image or film, answer or ask QUESTION:. Do not start the reply with PROMPT:.",
    "When production is allowed, start with SKILL_READ: complete and then one PROMPT: line. Do not use Brand Brain.",
    "Otherwise write that line and stop.",
  ].join(" ");
}

export function getAgentSystemPrompt(
  agentKey: CatalogAgentKey,
  skillPrompt?: string,
  line: "general" | "vip" = "general",
  vipSkillKey?: string | null,
) {
  const skill = skillPrompt?.trim() || getAgentSkillPrompt(agentKey);
  const routesProduction =
    agentKey === "IMAGE_GENERATOR" || agentKey === "VIDEO_GENERATOR";

  return joinPromptLayers([
    followSkillLine,
    skill,
    preparingPromptFor(vipSkillKey, agentKey),
    routesProduction
      ? line === "vip"
        ? vipVisualSkillRouting()
        : visualSkillRouting()
      : "",
  ]);
}
