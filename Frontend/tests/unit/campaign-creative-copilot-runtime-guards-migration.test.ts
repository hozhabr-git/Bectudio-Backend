import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260815054734_fix_creative_copilot_runtime_guards.sql",
  ),
  "utf8",
);

const stalenessTrigger = migration.slice(
  migration.indexOf(
    "create or replace function public.stale_campaign_execution_assets_for_dependency",
  ),
  migration.indexOf(
    "create or replace function public.enforce_campaign_creative_agent_run_scope",
  ),
);

const agentRunScope = migration.slice(
  migration.indexOf(
    "create or replace function public.enforce_campaign_creative_agent_run_scope",
  ),
  migration.indexOf(
    "revoke all on function public.stale_campaign_execution_assets_for_dependency",
  ),
);

describe("Creative Copilot runtime guard repair migration", () => {
  it("reads table-specific trigger fields through a safe generic row contract", () => {
    expect(stalenessTrigger).toContain(
      "v_new jsonb := pg_catalog.to_jsonb(new)",
    );
    expect(stalenessTrigger).toContain(
      "v_old jsonb := pg_catalog.to_jsonb(old)",
    );
    expect(stalenessTrigger).not.toMatch(/new\.(?:snapshot_hash|content_hash)/i);
    expect(stalenessTrigger).not.toMatch(/old\.(?:snapshot_hash|content_hash)/i);
    expect(stalenessTrigger).toContain("'FOUNDATION_CHANGED'");
    expect(stalenessTrigger).toContain("'ART_DIRECTION_CHANGED'");
    expect(stalenessTrigger).toContain("'KEY_VISUAL_SELECTION_CHANGED'");
    expect(stalenessTrigger).toContain("'MOODBOARD_CHANGED'");
  });

  it("allows an exact persisted alternative Direction to be evaluated", () => {
    expect(agentRunScope).toContain(
      "direction.id = new.target_direction_id",
    );
    expect(agentRunScope).toContain(
      "direction.creative_brief_id = new.creative_brief_id",
    );
    expect(agentRunScope).toContain(
      "direction.section_key = new.section_key",
    );
    expect(agentRunScope).not.toContain("direction.is_selected = true");
  });

  it("preserves locking, hash, provenance and evidence validation", () => {
    expect(agentRunScope).toContain("pg_advisory_xact_lock");
    expect(agentRunScope).toContain("for update");
    expect(agentRunScope).toContain(
      "public.campaign_creative_direction_content_hash",
    );
    expect(agentRunScope).toContain(
      "Creative Agent run Direction input changed.",
    );
    expect(agentRunScope).toContain(
      "Creative Agent run rule provenance is not current.",
    );
    expect(agentRunScope).toContain(
      "Creative Agent evidence is outside the Campaign Brain snapshot.",
    );
    expect(migration).toMatch(
      /revoke all on function public\.enforce_campaign_creative_agent_run_scope\(\)[\s\S]*?service_role/i,
    );
  });
});
