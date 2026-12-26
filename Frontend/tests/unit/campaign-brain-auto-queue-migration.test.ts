import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260803103000_auto_queue_campaign_brain_after_phase2_approval.sql",
  ),
  "utf8",
);

describe("Campaign Brain automatic build queue migration", () => {
  it("requires all five current documents before a Phase 02 approval", () => {
    expect(migration).toMatch(/v_current_document_count <> 5/i);
    expect(migration).toMatch(
      /Complete the three Campaign Reference Documents before approving Phase 02\./i,
    );
  });

  it("queues one build when the second newly approved Phase 02 document completes the inputs", () => {
    expect(migration).toMatch(/v_was_newly_approved := v_status <> 'APPROVED'/i);
    expect(migration).toMatch(/v_phase_two_approved_count = 2/i);
    expect(migration).toMatch(/perform public\.request_campaign_pilot_brain_build_atomic\(/i);
    expect(migration).toMatch(/pg_advisory_xact_lock/i);
    expect(migration).not.toMatch(/openai|vector_store|embedding/i);
  });

  it("does not schedule a duplicate build when an already approved version is approved again", () => {
    expect(migration).toMatch(/if v_was_newly_approved then[\s\S]*?v_phase_two_approved_count/i);
  });

  it("keeps a published Brain active while a Phase 02 replacement remains a draft", () => {
    expect(migration).toMatch(/prevent_campaign_brain_stale_during_phase_two_review/i);
    expect(migration).toMatch(/new\.status = 'STALE' and old\.status = 'READY'/i);
    expect(migration).toMatch(/version\.review_status = 'DRAFT'/i);
    expect(migration).toMatch(/create trigger campaign_brain_keep_published_during_review/i);
  });
});
