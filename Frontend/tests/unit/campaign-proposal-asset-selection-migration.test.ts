import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260814181044_allow_all_execution_asset_statuses_in_proposal.sql",
  ),
  "utf8",
);

describe("Campaign Proposal Asset selection migration", () => {
  it("allows every evaluation status while retaining the human handoff record", () => {
    expect(migration).toContain(
      "drop constraint campaign_execution_assets_finalized_shape",
    );
    expect(migration).toContain("finalized_by is not null");
    expect(migration).toContain("finalized_at is not null");
    expect(migration).not.toMatch(/evaluation_state\s*=\s*'ALIGNED'/i);
  });

  it("keeps stale and duplicate logical versions out of the Proposal", () => {
    expect(migration).toContain("v_asset.lifecycle_state = 'STALE'");
    expect(migration).toContain(
      "sibling.lifecycle_state = 'FINALIZED_FOR_PROPOSAL'",
    );
    expect(migration).toContain("pg_advisory_xact_lock");
  });

  it("keeps the mutation service-only", () => {
    expect(migration).toContain(
      "revoke all on function public.finalize_campaign_execution_asset_atomic(uuid, uuid, uuid)",
    );
    expect(migration).toContain("from public, anon, authenticated, authenticator;");
    expect(migration).toContain(
      "grant execute on function public.finalize_campaign_execution_asset_atomic(uuid, uuid, uuid)",
    );
    expect(migration).toContain("to service_role;");
  });
});
