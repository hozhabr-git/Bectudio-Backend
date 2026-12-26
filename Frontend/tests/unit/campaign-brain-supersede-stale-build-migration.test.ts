import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260803121500_supersede_outdated_campaign_brain_builds.sql",
  ),
  "utf8",
);

describe("Campaign Brain supersede migration", () => {
  it("keeps a matching active build but supersedes a different snapshot", () => {
    expect(migration).toMatch(/v_existing_build_id is not null/i);
    expect(migration).toMatch(/status = 'STALE'/i);
    expect(migration).toMatch(/Superseded by a newer approved Campaign document version/i);
    expect(migration).toMatch(/build\.status in \('PENDING', 'BUILDING'\)/i);
  });

  it("keeps the request atomic and restricted to the service role", () => {
    expect(migration).toMatch(/pg_advisory_xact_lock/i);
    expect(migration).toMatch(/v_inserted_input_count <> 5/i);
    expect(migration).toMatch(/grant execute on function public\.request_campaign_pilot_brain_build_atomic\(uuid, uuid\)/i);
  });
});
