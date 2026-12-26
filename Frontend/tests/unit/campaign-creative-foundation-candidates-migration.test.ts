import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260826180000_campaign_creative_foundation_candidates.sql",
  ),
  "utf8",
);

const activationAmbiguityFix = readFileSync(
  join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260827133000_fix_candidate_activation_snapshot_hash_ambiguity.sql",
  ),
  "utf8",
);

describe("Creative Foundation candidate publication migration", () => {
  it("separates immutable candidates, evaluations, and publications", () => {
    expect(migration).toContain(
      "create table public.campaign_creative_foundation_candidates",
    );
    expect(migration).toContain(
      "create table public.campaign_creative_foundation_candidate_items",
    );
    expect(migration).toContain(
      "create table public.campaign_creative_foundation_evaluation_summaries",
    );
    expect(migration).toContain(
      "create table public.campaign_creative_foundation_publications",
    );
    expect(migration).toContain(
      "campaign_creative_foundation_candidate_items_immutable",
    );
    expect(migration).toMatch(/unique \(candidate_id, section_key\)/i);
    expect(migration).toContain("jsonb_array_length(v_items) <> 6");
  });

  it("pins whole evaluations to one exact candidate without response history", () => {
    expect(migration).toContain("target_foundation_candidate_id uuid");
    expect(migration).toContain("input_foundation_candidate_hash text");
    expect(migration).toContain(
      "Whole Evaluator runs require one immutable Candidate and no response history.",
    );
    expect(migration).toContain(
      "new.input_foundation_candidate_hash is distinct from v_candidate.candidate_hash",
    );
    expect(migration).toContain("new.previous_response_id is not null");
  });

  it("hard-blocks insufficient evidence and audits needs-attention overrides", () => {
    expect(migration).toContain(
      "v_summary.verdict in ('INSUFFICIENT_EVIDENCE','REJECTED')",
    );
    expect(migration).toContain(
      "Explicit risk acceptance is required for NEEDS_ATTENTION.",
    );
    expect(migration).toContain("global_role = 'PLATFORM_OWNER'");
    expect(migration).toContain("risk_acceptance text");
  });

  it("activates only after a matching READY knowledge artifact", () => {
    const activation = migration.slice(
      migration.indexOf(
        "create or replace function public.activate_campaign_creative_foundation_publication_atomic",
      ),
      migration.indexOf(
        "-- New whole-Strategy evaluations target Candidates.",
      ),
    );
    expect(activation).toContain("stage_key = 'CREATIVE_STRATEGY'");
    expect(activation).toContain("artifact_key = 'creative-strategy'");
    expect(activation).toContain(
      "content_hash = v_candidate.knowledge_content_hash",
    );
    expect(activation).toContain("ingestion_status = 'READY'");
    expect(activation.indexOf("update public.campaign_creative_foundation_snapshots set is_current = false"))
      .toBeLessThan(activation.indexOf("insert into public.campaign_creative_foundation_snapshots"));
    expect(activation).toContain("approved_knowledge_artifact_id");
  });

  it("qualifies snapshot_hash inside the table-returning activation RPC", () => {
    expect(activationAmbiguityFix).toContain(
      "existing_snapshot.snapshot_hash = v_candidate.candidate_hash",
    );
    expect(activationAmbiguityFix).not.toMatch(
      /where creative_brief_id = v_candidate\.creative_brief_id and snapshot_hash =/i,
    );
  });

  it("closes all direct publication bypasses", () => {
    expect(migration).toMatch(
      /revoke execute on function public\.create_campaign_creative_foundation_snapshot_atomic\(uuid, uuid, uuid\) from service_role/i,
    );
    expect(migration).toMatch(
      /revoke execute on function public\.finalize_campaign_creative_foundation_atomic\(uuid, uuid, uuid\) from service_role/i,
    );
    expect(migration).toMatch(
      /revoke execute on function public\.publish_campaign_creative_strategy_change_set_atomic\(uuid, text, uuid\) from service_role/i,
    );
  });

  it("does not reuse stale candidates with the same content", () => {
    expect(migration).not.toMatch(/unique \(creative_brief_id, candidate_hash\)/i);
    expect(migration).toContain(
      "candidate.status in ('PENDING_EVALUATION','EVALUATED','PUBLICATION_PENDING')",
    );
  });

  it("keeps post-activation provider cleanup durable and retryable", () => {
    expect(migration).toContain("knowledge_cleanup_status text not null");
    expect(migration).toContain("'PENDING','COMPLETE','FAILED'");
    expect(migration).toContain(
      "campaign_creative_foundation_publications_cleanup_idx",
    );
    expect(migration).toContain("knowledge_cleanup_status = 'PENDING'");
  });

  it("keeps candidate workflow tables server-only", () => {
    for (const table of [
      "campaign_creative_foundation_candidates",
      "campaign_creative_foundation_candidate_items",
      "campaign_creative_foundation_evaluation_summaries",
      "campaign_creative_foundation_publications",
    ]) {
      expect(migration).toContain(
        `alter table public.${table} enable row level security`,
      );
      expect(migration).toContain(
        `alter table public.${table} force row level security`,
      );
      expect(migration).toContain(
        `revoke all on public.${table} from public, anon, authenticated`,
      );
    }
  });
});
