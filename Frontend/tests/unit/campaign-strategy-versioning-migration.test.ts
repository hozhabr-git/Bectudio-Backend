import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migrationPath = resolve(
  process.cwd(),
  "supabase/migrations/20260817135019_versioned_strategy_updates.sql",
);
const rpcFixMigrationPath = resolve(
  process.cwd(),
  "supabase/migrations/20260817162901_fix_strategy_change_set_rpc_ambiguity.sql",
);
const directionTriggerFixPath = resolve(
  process.cwd(),
  "supabase/migrations/20261021110000_fix_direction_dependency_trigger.sql",
);

describe("versioned Strategy update migration", () => {
  it("keeps one active Strategy and one open multi-section update", async () => {
    const sql = await readFile(migrationPath, "utf8");
    expect(sql).toContain("add column if not exists is_current boolean");
    expect(sql).toContain("campaign_creative_foundation_snapshots_one_current_idx");
    expect(sql).toContain("campaign_creative_strategy_change_sets_one_open_idx");
    expect(sql).toContain("unique (change_set_id, section_key)");
  });

  it("uses service-role-only atomic proposal, discard, and publish RPCs", async () => {
    const sql = await readFile(migrationPath, "utf8");
    expect(sql).toContain("upsert_campaign_creative_strategy_change_item_atomic");
    expect(sql).toContain("discard_campaign_creative_strategy_change_set_atomic");
    expect(sql).toContain("publish_campaign_creative_strategy_change_set_atomic");
    expect(sql).toContain("STRATEGY_UPDATE_CONFLICT");
    expect(sql).toContain("from public, anon, authenticated");
    expect(sql).toContain("to service_role");
  });

  it("uses the named unique constraint when upserting a change item", async () => {
    const sql = await readFile(rpcFixMigrationPath, "utf8");
    expect(sql).toContain(
      "on conflict on constraint campaign_creative_strategy_change_change_set_id_section_key_key",
    );
  });

  it("does not stale a published Strategy when a Direction candidate changes", async () => {
    const sql = await readFile(migrationPath, "utf8");
    const triggerBody = sql.slice(
      sql.indexOf("create or replace function public.invalidate_campaign_creative_foundation_direction_dependency"),
      sql.indexOf("create or replace function public.invalidate_campaign_creative_foundation_readiness_dependency"),
    );
    expect(triggerBody).not.toContain("update public.campaign_creative_foundation_snapshots");
  });

  it("stops the direction trigger from reading dropped approval columns", async () => {
    const sql = await readFile(directionTriggerFixPath, "utf8");
    expect(sql).toContain("old.approved_at is distinct from new.approved_at");
    expect(sql).toContain("old.approved_by is distinct from new.approved_by");
    expect(sql).not.toContain("old.development_state");
    expect(sql).not.toContain("old.is_selected");
    expect(sql).not.toContain("update public.campaign_creative_foundation_snapshots");
  });
});
