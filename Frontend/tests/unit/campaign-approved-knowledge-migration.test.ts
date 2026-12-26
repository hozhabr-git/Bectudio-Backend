import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20260819093000_campaign_approved_knowledge_artifacts.sql"),
  "utf8",
);
const readyAtMigration = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20260819150000_add_ready_at_to_approved_knowledge_artifacts.sql"),
  "utf8",
);

describe("Approved Campaign knowledge outbox", () => {
  it("tracks all three agentic stages idempotently", () => {
    for (const stage of ["CREATIVE_STRATEGY", "VISUAL_DEVELOPMENT", "CREATIVE_DEVELOPMENT"])
      expect(migration).toContain(`'${stage}'`);
    expect(migration).toMatch(/unique \(campaign_pilot_id, brain_build_id, stage_key, artifact_key, content_hash\)/i);
    expect(migration).toMatch(/ingestion_status in \('UPLOADING','INDEXING','READY','FAILED','SUPERSEDED'\)/i);
  });

  it("keeps provider identifiers server-only", () => {
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/force row level security/i);
    expect(migration).toMatch(/revoke all .* authenticated/i);
    expect(migration).toMatch(/grant all .* service_role/i);
  });

  it("records and indexes the time an artifact becomes ready", () => {
    expect(readyAtMigration).toMatch(/add column if not exists ready_at timestamptz/i);
    expect(readyAtMigration).toMatch(/where ingestion_status = 'READY'/i);
    expect(readyAtMigration).toMatch(/ready_at desc/i);
  });
});
