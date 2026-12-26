import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  path.join(process.cwd(), "supabase", "migrations", "20260803150000_enforce_campaign_brain_source_isolation.sql"),
  "utf8",
).replace(/\s+/g, " ").toLowerCase();

describe("Campaign Brain source-isolation migration", () => {
  it("blocks cross-Campaign snapshots at the database boundary", () => {
    expect(migration).toContain("enforce_campaign_pilot_brain_build_input_isolation");
    expect(migration).toContain("before insert or update of brain_build_id, document_version_id, document_type, file_id");
    expect(migration).toContain("document.campaign_pilot_id = v_campaign_pilot_id");
    expect(migration).toContain("version.file_id = new.file_id");
    expect(migration).toContain("campaign brain source isolation violation");
  });

  it("archives unsafe output instead of deleting it", () => {
    expect(migration).toContain("add column if not exists archived_at timestamptz");
    expect(migration).toContain("add column if not exists archived_reason text");
    expect(migration).toContain("where archived_at is null");
    expect(migration).not.toContain("delete from public.campaign_creative_messages");
    expect(migration).not.toContain("delete from public.campaign_creative_evaluations");
  });
});
