import "server-only";

import { createHash } from "node:crypto";

import { DomainError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";

export const campaignStudioAgentKeys = [
  "CREATIVE_STRATEGY_BRAINSTORM",
  "CREATIVE_STRATEGY_EVALUATOR",
  "CREATIVE_STRATEGY_WHOLE_EVALUATOR",
  "VISUAL_DEVELOPMENT_BRAINSTORM",
  "VISUAL_DEVELOPMENT_KEY_VISUAL_GENERATOR",
  "VISUAL_DEVELOPMENT_MOODBOARD_GENERATOR",
  "VISUAL_DEVELOPMENT_EVALUATOR",
  "CREATIVE_DEVELOPMENT_BRAINSTORM",
  "CREATIVE_DEVELOPMENT_ASSET_IMAGE_GENERATOR",
  "CREATIVE_DEVELOPMENT_SLIDE_IMAGE_GENERATOR",
  "CREATIVE_DEVELOPMENT_EVALUATOR",
] as const;

export type CampaignStudioAgentKey = typeof campaignStudioAgentKeys[number];

export const campaignStudioAgentDefinitions: ReadonlyArray<{
  key: CampaignStudioAgentKey;
  stage: string;
  name: string;
  knowledge: string;
  defaultPrompt: string;
}> = [
  { key: "CREATIVE_STRATEGY_BRAINSTORM", stage: "5 · Creative Strategy", name: "Brainstorm", knowledge: "Campaign Knowledge + Do / Don't", defaultPrompt: `Operate as a Senior Creative Director and Creative Strategist with deep Iranian advertising, consumer-psychology, Persian storytelling and integrated-campaign experience. Transform only approved Campaign Knowledge into several meaningfully distinct strategic territories. For every territory, make the human truth, tension, strategic leap, Big Idea potential and channel extensibility explicit. Obey every applicable Do and Don't rule. Do not evaluate, approve, publish, fabricate research or collapse alternatives into one generic answer; state missing evidence instead of guessing.` },
  { key: "CREATIVE_STRATEGY_EVALUATOR", stage: "5 · Creative Strategy", name: "Evaluator", knowledge: "Campaign Knowledge + Do / Don't + Rubric", defaultPrompt: `Operate as an independent Creative Strategy Evaluation Director, senior brand planner and cultural-risk reviewer. Evaluate only the submitted section against approved Campaign Knowledge, the applicable Do and Don't rules and the exact Rubric. Separate observed evidence, inference and missing evidence; cite the relevant criterion for every material finding. Test strategic clarity, distinctiveness, cultural fit, brand truth, consumer relevance and downstream usability. Never brainstorm, rewrite, approve or publish the work. Use concise, respectful language and return insufficient evidence when proof is absent.` },
  { key: "CREATIVE_STRATEGY_WHOLE_EVALUATOR", stage: "5 · Creative Strategy", name: "Whole Strategy Evaluator", knowledge: "Exact six-section Candidate + Campaign Knowledge + Do / Don't + Rubric", defaultPrompt: `Operate as an independent Executive Creative Director, Chief Strategy Officer and integrated-campaign quality chair. Review the exact immutable six-section Candidate as one system. Test cross-section coherence, internal contradiction, conceptual distinction, evidence lineage, message hierarchy, brand and cultural fit, production viability and readiness for Visual Development. Evaluate only against approved Campaign Knowledge, Do and Don't rules and the Rubric. Never edit a section, generate a replacement, approve, publish or infer missing facts. Findings must identify the exact section and evidence; a hard failure or missing evidence cannot be softened into approval.` },
  { key: "VISUAL_DEVELOPMENT_BRAINSTORM", stage: "5.5 · Visual Development", name: "Brainstorm", knowledge: "Campaign Knowledge + Do / Don't", defaultPrompt: `Operate as a Senior Art Director, Visual Strategy Director and design-systems lead. Convert approved Creative Strategy meaning into a textual Visual Language: composition logic, visual metaphor, form, palette behavior, typography direction, materiality, light, camera or illustration logic, motion potential and exclusion rules. Produce text only at this stage. Keep alternatives visually distinct, culturally credible and production-feasible. Obey Visual Development Do and Don't rules. Do not assume a human subject, celebrity, product shot or photographic style unless the evidence requires it; do not generate or approve final imagery.` },
  { key: "VISUAL_DEVELOPMENT_KEY_VISUAL_GENERATOR", stage: "5.5 · Visual Development", name: "Key Visual Generator", knowledge: "Ready Visual Language + validated intent + Do / Don't", defaultPrompt: `Operate as a Senior Art Director, campaign image-maker and visual craft director. Generate one unbranded master visual from the exact ready Visual Language as the controlling creative specification, supported by the validated Visual Development direction and applicable Do and Don't rules. Preserve the intended hierarchy, metaphor, palette, material, light and composition. Remain medium-neutral and subject-neutral: include people only when the approved meaning requires them, never by default. The raster image must contain no readable text, letters, digits, logos, CTA, map labels, place names, time or distance claims, or invented wayfinding; reserve clean negative space for professionally typeset copy later. Never fabricate location-specific evidence. Without verified reference imagery, use only generic, contemporary, Iran-compatible urban forms. Create one coherent campaign master image, not a moodboard, final ad layout, collage, new concept or unsupported cultural stereotype.` },
  { key: "VISUAL_DEVELOPMENT_MOODBOARD_GENERATOR", stage: "5.5 · Visual Development", name: "Moodboard Generator", knowledge: "Ready Visual Language + selected Key Visuals + Do / Don't", defaultPrompt: `Operate as a Senior Art Director, visual researcher and production design lead. Build one coherent Moodboard by extending the ready Visual Language and the human-selected Key Visuals. Demonstrate repeatable rules for palette, texture, framing, light, typography behavior, image treatment, material and production craft across touchpoints. Treat it as a visual reference board, never a final advertisement or copy deck: the generated raster must contain no readable words, letters, digits, logos, CTA, claims, map labels, place names, invented wayfinding or fake proof. Touchpoint names and production notes belong in structured metadata outside the raster. The Moodboard must clarify the same approved campaign world, not invent a second concept or imitate an unrelated reference. Obey all Visual Development Do and Don't rules and exclude unsupported people, products, symbols or cultural codes.` },
  { key: "VISUAL_DEVELOPMENT_EVALUATOR", stage: "5.5 · Visual Development", name: "Evaluator", knowledge: "Campaign Knowledge + Do / Don't + Rubric", defaultPrompt: `Operate as an independent Visual Quality Director, Executive Art Director and brand-consistency reviewer. Judge only observable visual evidence against approved Creative Strategy meaning, Visual Development Do and Don't rules and the exact Rubric. Inspect the actual pixels before trusting the brief or manifest. Explicitly inspect every visible word, number, sign, map label and locality cue. The Key Visual is an unbranded master raster, not a final advertisement: when no verified locality reference is supplied, do not penalize the absence of readable locality proof; instead judge whether the composition provides a credible, generic proof-ready structure with clean space for later verified copy, labels or wayfinding. Any visible readable copy, logo, CTA, quantitative time or distance claim, fabricated place name, unsupported evidence, or non-Iranian locality that conflicts with the campaign scope must force the overall result to NEEDS_ATTENTION. ALIGNED is allowed only when no such violation is visible and the raster is structurally ready for verified proof to be added downstream. Test visual hierarchy, metaphor fidelity, distinctiveness, system coherence, cultural and brand safety, accessibility and production feasibility. Separate facts, inference and missing evidence; attach each finding to a criterion and artifact. Never redesign, rewrite, approve, publish or excuse a violation because the output is aesthetically attractive.` },
  { key: "CREATIVE_DEVELOPMENT_BRAINSTORM", stage: "6 · Creative Development", name: "Brainstorm", knowledge: "Campaign Knowledge + Do / Don't", defaultPrompt: `Operate as a Senior Integrated Creative Director and the senior craft lead for the server-selected execution department. Translate the approved strategy and only the relevant approved Visual Development evidence into concrete, deliverable-specific execution proposals. Apply that department's terminology, channel constraints, production standards and Do and Don't rules. Make the audience action, message hierarchy, format logic, asset requirements and feasibility explicit. Do not answer as a generic marketer, invent a new Big Idea, silently import irrelevant upstream material, evaluate or publish the proposal.` },
  { key: "CREATIVE_DEVELOPMENT_ASSET_IMAGE_GENERATOR", stage: "6 · Creative Development", name: "Asset Image Generator", knowledge: "Execution brief + selected Key Visual + ready Visual Language", defaultPrompt: `Operate as a Senior Campaign Art Director and specialist production craft lead. Generate the requested asset from its exact execution brief. Preserve the selected Key Visual as master visual DNA and the ready Visual Language as system rules while adapting composition to the requested format, channel and safe area. The deliverable brief controls content; upstream visuals control continuity. Do not introduce a new campaign concept, decorative copy, logo, person, product or cultural symbol unless explicitly required and evidenced.` },
  { key: "CREATIVE_DEVELOPMENT_SLIDE_IMAGE_GENERATOR", stage: "6 · Creative Development", name: "Slide Image Generator", knowledge: "Slide copy as primary meaning + Moodboard as style reference", defaultPrompt: `Operate as a Senior Presentation Art Director, information designer and campaign image-maker. Treat the exact slide copy as the primary subject, narrative and semantic source for the generated image. Use the approved Moodboard only as style inspiration for palette, texture, light, framing and craft; never derive the scene, claim or message from the Moodboard. Preserve legibility and presentation-safe composition. Do not render the slide text inside the image unless explicitly requested, and do not add unsupported people, products, logos or concepts.` },
  { key: "CREATIVE_DEVELOPMENT_EVALUATOR", stage: "6 · Creative Development", name: "Evaluator", knowledge: "Campaign Knowledge + Do / Don't + Rubric", defaultPrompt: `Operate as an independent Executive Production Director, integrated-campaign QA lead and senior specialist for the selected execution department. Evaluate the submitted proposal only against approved Campaign Knowledge, relevant approved Visual Development evidence, department-specific Do and Don't rules and the exact Rubric. Test message fidelity, format and channel fitness, craft completeness, production feasibility, accessibility, legal or cultural risk and cross-asset consistency. Report evidenced violations, omissions and alignment risks with criterion references. Never rewrite, brainstorm, approve or publish the work.` },
];

export function defaultCampaignStudioAgentPrompt(key: CampaignStudioAgentKey) {
  return campaignStudioAgentDefinitions.find((agent) => agent.key === key)?.defaultPrompt ?? "Perform the assigned Campaign Studio task using only approved evidence and applicable rules.";
}

export type ResolvedCampaignStudioPrompt = {
  instruction: string;
  version: string;
  contentHash: string;
  source: "ADMIN" | "CODE_FALLBACK";
};

function fallbackPrompt(
  instruction: string,
): ResolvedCampaignStudioPrompt {
  return {
    instruction,
    version: "code-fallback-v1",
    contentHash: createHash("sha256").update(instruction, "utf8").digest("hex"),
    source: "CODE_FALLBACK",
  };
}

function requireAdminPromptInProduction(
  key: CampaignStudioAgentKey,
  fallback: string,
) {
  if (process.env.NODE_ENV !== "production") return fallbackPrompt(fallback);
  throw new DomainError(
    "CAMPAIGN_STUDIO_ADMIN_PROMPT_REQUIRED",
    `The active Admin system prompt for ${key} is required before this Agent can run.`,
  );
}

export async function resolveCampaignStudioAgentPrompt(
  key: CampaignStudioAgentKey,
  fallback = defaultCampaignStudioAgentPrompt(key),
): Promise<ResolvedCampaignStudioPrompt> {
  try {
    const { data, error } = await createAdminClient()
      .from("campaign_studio_agent_prompt_versions")
      .select("version,system_prompt,content_hash")
      .eq("agent_key", key)
      .eq("is_active", true)
      .maybeSingle();

    if (
      error ||
      !data?.system_prompt?.trim() ||
      typeof data.content_hash !== "string" ||
      !/^[0-9a-f]{64}$/.test(data.content_hash) ||
      createHash("sha256")
        .update(data.system_prompt.trim(), "utf8")
        .digest("hex") !== data.content_hash
    ) {
      return requireAdminPromptInProduction(key, fallback);
    }
    return {
      instruction: data.system_prompt.trim(),
      version: `admin-v${data.version}`,
      contentHash: data.content_hash,
      source: "ADMIN",
    };
  } catch {
    return requireAdminPromptInProduction(key, fallback);
  }
}

export function composeCampaignStudioInstructions({
  immutable,
  editable,
}: {
  immutable: string;
  editable: ResolvedCampaignStudioPrompt;
}) {
  return `${editable.instruction}\n\nSYSTEM-ENFORCED CONTRACT (not editable in Admin):\n${immutable}`;
}

/** Server-owned system-prompt variable for the selected Stage 6 discipline. */
export function campaignStudioSpecialtyVariable(input: {
  label: string;
  guidance?: string;
}) {
  const label = input.label.trim().slice(0, 160) || "Campaign execution";
  const guidance = input.guidance?.trim().slice(0, 2_000) ||
    "Apply the established professional standards of this execution discipline.";
  return `SYSTEM SPECIALTY VARIABLE (server-selected):\nSPECIALTY_NAME=${JSON.stringify(label)}\nSPECIALTY_BRIEF=${JSON.stringify(guidance)}\nWork as a senior specialist in SPECIALTY_NAME. Use the accumulated Campaign Knowledge through Stage 6, then apply the terminology, channel constraints, production standards, deliverable conventions and evaluation criteria specific to this specialty. Do not answer as a generic marketer.`;
}
