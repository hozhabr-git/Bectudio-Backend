import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  path.join(process.cwd(), "supabase", "migrations", "20260803153000_rebuild_stale_campaign_brain.sql"),
  "utf8",
);

describe("Campaign Brain stale rebuild migration", () => {
  it("allows a Phase 02 re-approval to queue a fresh Campaign-local snapshot", () => {
    expect(migration).toMatch(/if v_phase_two_approved_count = 2 then[\s\S]*?request_campaign_pilot_brain_build_atomic/i);
    expect(migration).toMatch(/document\.campaign_pilot_id = p_campaign_pilot_id/i);
    expect(migration).toMatch(/status in \('PENDING', 'BUILDING'\)/i);
  });

  it("detaches only a stale active association and creates fresh inputs", () => {
    expect(migration).toMatch(/build\.status = 'STALE'/i);
    expect(migration).toMatch(/set vector_store_id = null/i);
    expect(migration).toMatch(/insert into public\.campaign_pilot_brain_build_inputs/i);
    expect(migration).toMatch(/version\.file_id/i);
  });
});
