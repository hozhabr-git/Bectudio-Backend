import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migrationPath = path.join(
  process.cwd(),
  "supabase",
  "migrations",
  "20260802200000_separate_campaign_phase2_approval.sql",
);
const migration = readFileSync(migrationPath, "utf8");

describe("Campaign Brain build request migration", () => {
  it("snapshots the five exact current document versions before creating one PENDING build", () => {
    expect(migration).toMatch(/pg_advisory_xact_lock/i);
    expect(migration).toMatch(/for update of document, version/i);
    for (const type of [
      "CLIENT_BRIEF",
      "RESEARCH_REPORT",
      "STRATEGIC_DIAGNOSIS",
      "CAMPAIGN_STRATEGY",
      "MEDIA_PLAN",
    ]) {
      expect(migration).toContain(`'${type}'`);
    }
    expect(migration).toMatch(/v_current_count <> 5/i);
    expect(migration).toMatch(
      /insert into public\.campaign_pilot_brain_builds[\s\S]*?'PENDING'/i,
    );
    expect(migration).toMatch(
      /insert into public\.campaign_pilot_brain_build_inputs[\s\S]*?get diagnostics v_inserted_input_count/i,
    );
    expect(migration).toMatch(/v_inserted_input_count <> 5/i);
  });

  it("keeps Phase 2 approval in its own atomic function", () => {
    expect(migration).toMatch(/approve_campaign_pilot_document_atomic/i);
    expect(migration).toMatch(/set review_status = 'APPROVED'/i);
    expect(migration).toMatch(/insert into public\.campaign_pilot_document_review_events[\s\S]*?'APPROVED'/i);
    expect(migration).toMatch(/grant execute on function public\.approve_campaign_pilot_document_atomic\(uuid, text, uuid\)\s*to service_role/i);
  });

  it("reuses the same active snapshot and keeps RPC execution service-role-only", () => {
    expect(migration).toMatch(/reused_existing_build/i);
    expect(migration).toMatch(/status in \('PENDING', 'BUILDING'\)/i);
    expect(migration).toMatch(
      /revoke all on function public\.request_campaign_pilot_brain_build_atomic\(uuid, uuid\)\s*from public, anon, authenticated, authenticator, service_role/i,
    );
    expect(migration).toMatch(
      /grant execute on function public\.request_campaign_pilot_brain_build_atomic\(uuid, uuid\)\s*to service_role/i,
    );
    expect(migration).not.toMatch(/openai|vector_store|embedding/i);
    expect(migration).not.toMatch(/\bexception\b[\s\S]*?\bwhen\b/i);
    const buildFunction = migration.slice(migration.indexOf("create or replace function public.request_campaign_pilot_brain_build_atomic"));
    expect(buildFunction).not.toMatch(/set review_status = 'APPROVED'/i);
    expect(buildFunction).not.toMatch(/insert into public\.campaign_pilot_document_review_events/i);
    expect(buildFunction).toMatch(/review_status <> 'APPROVED'/i);
  });
});
