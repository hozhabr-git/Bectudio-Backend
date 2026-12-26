import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260818184500_add_realtime_campaign_brain_build_status.sql",
  ),
  "utf8",
);

describe("Campaign Brain realtime status projection", () => {
  it("publishes only a minimal RLS-protected status row", () => {
    expect(migration).toMatch(
      /create table if not exists public\.campaign_pilot_brain_build_status/i,
    );
    expect(migration).toMatch(
      /alter table public\.campaign_pilot_brain_build_status enable row level security/i,
    );
    expect(migration).toMatch(
      /alter table public\.campaign_pilot_brain_build_status force row level security/i,
    );
    expect(migration).toMatch(/to authenticated\s+using/i);
    expect(migration).toMatch(
      /alter publication supabase_realtime\s+add table public\.campaign_pilot_brain_build_status/i,
    );
    expect(migration).not.toMatch(/vector_store_id/);
    expect(migration).not.toMatch(/sanitized_error/);
  });

  it("keeps the projection synchronized and prevents older builds replacing newer state", () => {
    expect(migration).toMatch(
      /after insert or update of status, started_at, completed_at, updated_at/i,
    );
    expect(migration).toMatch(
      /excluded\.build_number >= public\.campaign_pilot_brain_build_status\.build_number/i,
    );
    expect(migration).toMatch(/distinct on \(build\.campaign_pilot_id\)/i);
  });
});
