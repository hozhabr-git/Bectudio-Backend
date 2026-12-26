import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260802204000_fix_campaign_pilot_brain_build_request_ambiguity.sql",
  ),
  "utf8",
);

describe("Campaign Brain build request repair migration", () => {
  it("qualifies the build number column without changing the atomic request boundary", () => {
    expect(migration).toMatch(/max\(build\.build_number\)/i);
    expect(migration).toMatch(/from public\.campaign_pilot_brain_builds as build/i);
    expect(migration).toMatch(/pg_advisory_xact_lock/i);
    expect(migration).toMatch(/v_current_count <> 5/i);
    expect(migration).toMatch(/v_inserted_input_count <> 5/i);
    expect(migration).toMatch(/status in \('PENDING', 'BUILDING'\)/i);
    expect(migration).not.toMatch(/set review_status = 'APPROVED'/i);
    expect(migration).not.toMatch(/openai|vector_store|embedding/i);
  });

  it("keeps execution restricted to the service role", () => {
    expect(migration).toMatch(
      /revoke all on function public\.request_campaign_pilot_brain_build_atomic\(uuid, uuid\)\s*from public, anon, authenticated, authenticator, service_role/i,
    );
    expect(migration).toMatch(
      /grant execute on function public\.request_campaign_pilot_brain_build_atomic\(uuid, uuid\)\s*to service_role/i,
    );
  });
});
