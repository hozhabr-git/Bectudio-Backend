import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(join(process.cwd(), ...path.split("/")), "utf8");

describe("Campaign Studio six-agent routing", () => {
  it("defines exactly two editable agents for each of stages 5, 5.5 and 6", () => {
    const source = read("features/campaign-studio/agent-system-prompts.ts");
    const keys = [
      "CREATIVE_STRATEGY_BRAINSTORM",
      "CREATIVE_STRATEGY_EVALUATOR",
      "VISUAL_DEVELOPMENT_BRAINSTORM",
      "VISUAL_DEVELOPMENT_EVALUATOR",
      "CREATIVE_DEVELOPMENT_BRAINSTORM",
      "CREATIVE_DEVELOPMENT_EVALUATOR",
    ];
    for (const key of keys) expect(source).toContain(`"${key}"`);
    expect(source).toContain('stage: "5 · Creative Strategy"');
    expect(source).toContain('stage: "5.5 · Visual Development"');
    expect(source).toContain('stage: "6 · Creative Development"');
  });

  it("routes Creative Strategy to separate brainstorm and evaluator prompts", () => {
    const source = read("features/campaign-studio/creative-ideation/agents.ts");
    expect(source).toContain('"CREATIVE_STRATEGY_BRAINSTORM"');
    expect(source).toContain('"CREATIVE_STRATEGY_EVALUATOR"');
  });

  it("routes Visual Development operations through its two prompts", () => {
    const sources = [
      "art-direction.ts",
      "key-visual-concepts.ts",
      "key-visual-moodboard.ts",
    ]
      .map((name) =>
        read(`features/campaign-studio/visual-development/${name}`),
      )
      .join("\n");
    expect(sources).toContain('"VISUAL_DEVELOPMENT_BRAINSTORM"');
    expect(sources).toContain('"VISUAL_DEVELOPMENT_EVALUATOR"');
  });

  it("keeps Proposal brainstorm and evaluator rule stores independent", () => {
    const workflow = read(
      "features/campaign-studio/proposal-builder/proposal-workflow.ts",
    );
    expect(workflow).toContain('"CREATIVE_DEVELOPMENT_BRAINSTORM"');
    expect(workflow).toContain('"CREATIVE_DEVELOPMENT_EVALUATOR"');
    expect(workflow).toContain("resolveProposalBrainstormVectorStores");
    expect(workflow).toContain("resolveEvaluator6VectorStores");
  });

  it("routes Stage 6 draft and working-brief requests through the selected specialty", () => {
    const workflow = read(
      "features/campaign-studio/proposal-builder/proposal-workflow.ts",
    );
    expect(workflow).toContain(
      "Produce exactly one strong, distinctive execution idea",
    );
    expect(workflow).toContain(
      "Create a concise working brief for this exact Stage 6 execution department",
    );
    expect(workflow).toContain("Department specialty: ${definition.guidance}");
    expect(workflow).toContain(
      "campaignStudioSpecialtyVariable(input.specialty)",
    );
    expect(workflow).toContain("OPENAI_BRAINSTORM_6_MODEL");
  });

  it("fails closed instead of sharing evaluator and brainstorm rule stores", () => {
    const creative = read(
      "features/campaign-studio/creative-ideation/agents.ts",
    );
    const visual = read(
      "features/campaign-studio/visual-development/rule-vector-stores.ts",
    );
    expect(creative).not.toContain("evaluatorRules || brainstormRules");
    expect(creative).toContain("campaignVectorStoreId === globalRules");
    expect(visual).toContain("campaign === ruleVectorStoreId");
  });

  it("indexes the six approved Stage 5 sections as a DOCX campaign artifact", () => {
    const approval = read(
      "features/campaign-studio/creative-ideation/approval.ts",
    );
    expect(approval).toContain("createCreativeStrategyDocx");
    expect(approval).toContain('artifactKey: "creative-strategy"');
    expect(approval).toContain(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
  });

  it("gates Stage 5.5 and Stage 6 on indexed approved upstream artifacts", () => {
    const visual = read(
      "features/campaign-studio/visual-development/art-direction.ts",
    );
    const proposal = read(
      "features/campaign-studio/proposal-builder/proposal-workflow.ts",
    );
    const evaluator = read(
      "features/campaign-studio/proposal-builder/evaluator-6-scope.ts",
    );
    const approvedVisual = read(
      "features/campaign-studio/visual-development/approved-knowledge.ts",
    );
    expect(visual).toContain('.eq("artifact_key", "creative-strategy")');
    expect(visual).toContain('.eq("ingestion_status", "READY")');
    expect(proposal).toContain("loadReadyVisualDevelopmentKnowledge");
    expect(evaluator).toContain("loadReadyVisualDevelopmentKnowledge");
    expect(approvedVisual).toContain('"visual-development"');
    expect(approvedVisual).toContain('"key-visual-image-knowledge"');
    expect(approvedVisual).toContain('"moodboard-image-knowledge"');
    expect(approvedVisual).toContain('.eq("ingestion_status", "READY")');
  });

  it("injects a server-selected specialty variable into both Stage 6 agents", () => {
    const prompts = read("features/campaign-studio/agent-system-prompts.ts");
    const brainstorm = read(
      "features/campaign-studio/proposal-builder/build-agent.ts",
    );
    const evaluator = read(
      "features/campaign-studio/proposal-builder/evaluator-6.ts",
    );
    expect(prompts).toContain("SYSTEM SPECIALTY VARIABLE");
    expect(prompts).toContain("SPECIALTY_NAME");
    expect(prompts).toContain("SPECIALTY_BRIEF");
    expect(brainstorm).toContain("campaignStudioSpecialtyVariable");
    expect(evaluator).toContain("campaignStudioSpecialtyVariable");
  });

  it("forces File Search for evaluator paths rather than treating retrieval as optional", () => {
    const creative = read(
      "features/campaign-studio/creative-ideation/agents.ts",
    );
    const visual = [
      "art-direction.ts",
      "key-visual-concepts.ts",
      "key-visual-moodboard.ts",
    ]
      .map((name) =>
        read(`features/campaign-studio/visual-development/${name}`),
      )
      .join("\n");
    const proposal = read(
      "features/campaign-studio/proposal-builder/proposal-workflow.ts",
    );
    expect(creative).toContain("tool_choice:");
    expect(creative).toContain('type: "file_search" as const');
    expect(visual).toContain('tool_choice: { type: "file_search" }');
    expect(proposal).toContain('tool_choice: { type: "file_search" }');
  });

  it("does not let English fallback copy override a blank Persian request", () => {
    const keyVisual = read("features/campaign-studio/visual-development/key-visual-concepts.ts");
    const moodboard = read("features/campaign-studio/visual-development/key-visual-moodboard.ts");
    const proposal = read("features/campaign-studio/proposal-builder/proposal-workflow.ts");
    expect(keyVisual).toContain("requestedIntent || null");
    expect(moodboard).toContain("requestedIntent || null");
    expect(proposal).toContain("input.languageEvidence ?? upstreamLanguageEvidence");
    expect(proposal).not.toContain("conversationText: input.userContent");
  });

  it("keeps ambiguous historical locale nullable and records review provenance", () => {
    const migration = read("supabase/migrations/20260827141426_agent_output_locale_contract.sql");
    expect(migration).toContain("locale_source = 'REVIEW_REQUIRED'");
    expect(migration).not.toContain("case when lower(brief.language_code)");
    expect(migration).toContain("resolved_prompt_content_hash");
  });

  it("keeps public proposal logo slots physically stable in RTL", () => {
    const page = read("app/p/[token]/page.tsx");
    expect(page).toContain('<footer className="flex min-h-16');
    expect(page).toContain('dir="ltr"');
  });
});
