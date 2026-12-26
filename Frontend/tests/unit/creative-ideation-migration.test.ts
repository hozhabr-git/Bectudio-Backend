import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(join(process.cwd(), "supabase", "migrations", "20260802183000_campaign_creative_ideation.sql"), "utf8")
  .replace(/\s+/g, " ")
  .toLowerCase();
const evaluatorRepairSql = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20260803143000_align_campaign_creative_evaluator_schema.sql"),
  "utf8",
)
  .replace(/\s+/g, " ")
  .toLowerCase();
const servicesSource = readFileSync(
  join(process.cwd(), "features", "campaign-studio", "creative-ideation", "services.ts"),
  "utf8",
);
const actionsSource = readFileSync(
  join(process.cwd(), "features", "campaign-studio", "creative-ideation", "actions.ts"),
  "utf8",
);
const isolationSql = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20260803150000_enforce_campaign_brain_source_isolation.sql"),
  "utf8",
).replace(/\s+/g, " ").toLowerCase();

describe("Campaign Creative Ideation migration", () => {
  it("keeps Campaign Knowledge campaign-local and linked to Client Brand", () => {
    expect(sql).toContain("create table public.campaign_knowledge_sets");
    expect(sql).toContain("campaign_pilot_id uuid not null references public.campaign_pilots");
    expect(sql).toContain("brand_id uuid not null references public.brands");
    expect(sql).toContain("unique (campaign_pilot_id)");
  });

  it("adds Creative Brief as the sixth knowledge source without altering upstream slots", () => {
    expect(sql).toContain("'media_plan','creative_brief'");
    expect(sql).not.toContain("alter table public.campaign_pilot_documents add");
  });

  it("forces RLS and restricts final approval RPC to the server role", () => {
    expect(sql).toContain("alter table public.campaign_creative_briefs force row level security");
    expect(sql).toContain("revoke all on function public.approve_campaign_creative_brief_atomic");
    expect(sql).toContain("to service_role");
  });

  it("keeps the existing Evaluator contract fields in the base table", () => {
    expect(sql).toContain("status text not null");
    expect(sql).toContain("recommended_text text");
    expect(sql).toContain("sources jsonb not null default '[]'::jsonb");
  });

  it("repairs only the Evaluator fields introduced by the runtime contract", () => {
    expect(evaluatorRepairSql).toContain("add column if not exists violated_criteria jsonb not null default '[]'::jsonb");
    expect(evaluatorRepairSql).toContain("add column if not exists evidence_source text");
    expect(evaluatorRepairSql).not.toContain("add column if not exists status");
    expect(evaluatorRepairSql).not.toContain("add column if not exists recommended_text");
    expect(evaluatorRepairSql).not.toContain("add column if not exists sources");
  });

  it("keeps legacy evaluations readable and persists new Evaluator findings", () => {
    expect(servicesSource).toContain("Array.isArray(row.violated_criteria)");
    expect(servicesSource).toContain("typeof row.evidence_source === \"string\" ? row.evidence_source : null");
    expect(actionsSource).toContain("violated_criteria: evaluation.violatedCriteria");
    expect(actionsSource).toContain("evidence_source: evaluation.evidenceSource");
    expect(actionsSource).toContain("confidence: evaluation.confidence");
    expect(actionsSource).not.toContain("recommended_text: evaluation.recommendedText");
    expect(actionsSource).toContain("sources: campaignSources");
  });

  it("keeps archived stale output out of active Creative Ideation and approval", () => {
    expect(servicesSource).toContain('.is("archived_at", null)');
    expect(isolationSql).toContain("evaluation.archived_at is null");
    expect(isolationSql).toContain("campaign_creative_messages_archive_reason_check");
  });
});
