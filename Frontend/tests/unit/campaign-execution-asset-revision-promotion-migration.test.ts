import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260814181126_execution_asset_revision_promotion.sql",
  ),
  "utf8",
);

describe("Campaign execution Asset revision promotion migration", () => {
  it("backfills one current version and keeps earlier versions historical", () => {
    expect(migration).toMatch(
      /row_number\(\) over \(\s*partition by asset\.logical_asset_id\s*order by asset\.version desc/i,
    );
    expect(migration).toContain(
      "case when ranked.position = 1 then 'CURRENT' else 'HISTORICAL' end",
    );
    expect(migration).toContain(
      "campaign_execution_assets_one_current_version_idx",
    );
    expect(migration).toMatch(
      /where version_state = 'CURRENT'/i,
    );
    expect(migration).toContain(
      "campaign_execution_assets_one_active_revision_idx",
    );
    expect(migration).toMatch(
      /where version_state in \(\s*'DRAFT_REVISION', 'EVALUATION_PENDING', 'EVALUATION_FAILED'/i,
    );
  });

  it("binds every evaluation to the exact immutable Asset hash", () => {
    expect(migration).toContain("execution_asset_content_hash text");
    expect(migration).toContain(
      "foreign key (execution_asset_id, execution_asset_content_hash)",
    );
    expect(migration).toContain("references public.campaign_execution_assets(id, content_hash)");
    expect(migration).toContain(
      "campaign_execution_asset_evaluations_bind_hash",
    );
    expect(migration).toContain(
      "new.execution_asset_content_hash := v_content_hash",
    );
  });

  it("promotes only the exact pending candidate in the evaluation transaction", () => {
    expect(migration).toContain(
      "campaign_execution_asset_evaluations_promote_revision",
    );
    expect(migration).toMatch(
      /after insert on public\.campaign_execution_asset_evaluations/i,
    );
    expect(migration).toContain(
      "v_asset.version_state <> 'EVALUATION_PENDING'",
    );
    expect(migration).toMatch(
      /set version_state = 'HISTORICAL'[\s\S]*where logical_asset_id = v_asset\.logical_asset_id[\s\S]*version_state = 'CURRENT'/i,
    );
    expect(migration).toMatch(
      /set version_state = 'CURRENT'[\s\S]*where id = v_asset\.id[\s\S]*version_state = 'EVALUATION_PENDING'/i,
    );
    expect(migration).toContain(
      "The current Campaign execution Asset changed before revision promotion.",
    );
  });

  it("preserves failed candidates and retries the same immutable version", () => {
    expect(migration).toContain(
      "campaign_execution_asset_runs_begin_evaluation",
    );
    expect(migration).toMatch(
      /v_asset\.version_state in \('DRAFT_REVISION', 'EVALUATION_FAILED'\)[\s\S]*set version_state = 'EVALUATION_PENDING'/i,
    );
    expect(migration).toMatch(
      /where id = v_asset\.id\s+and version_state = v_asset\.version_state/i,
    );
    expect(migration).toContain(
      "fail_campaign_execution_asset_evaluation_atomic",
    );
    expect(migration).toMatch(
      /set version_state = 'EVALUATION_FAILED'/i,
    );
    expect(migration).toContain(
      "The active Campaign execution Asset evaluation run is required.",
    );
    expect(migration).toMatch(
      /v_parent\.version_state = 'EVALUATION_FAILED'[\s\S]*set version_state = 'HISTORICAL'/i,
    );
  });

  it("allows only the current non-stale version to be sent", () => {
    expect(migration).toContain("v_asset.version_state <> 'CURRENT'");
    expect(migration).toContain("v_version_state <> 'CURRENT'");
    expect(migration).toContain("v_asset.lifecycle_state = 'STALE'");
    expect(migration).not.toMatch(/evaluation_state\s*=\s*'ALIGNED'/i);
  });

  it("keeps mutation RPCs service-role only", () => {
    for (const signature of [
      "public.fail_campaign_execution_asset_evaluation_atomic",
      "public.finalize_campaign_execution_asset_atomic",
    ]) {
      expect(migration).toMatch(
        new RegExp(
          `revoke all on function ${signature.replaceAll(".", "\\.")}[\\s\\S]*?from public, anon, authenticated, authenticator, service_role;`,
          "i",
        ),
      );
      expect(migration).toMatch(
        new RegExp(
          `grant execute on function ${signature.replaceAll(".", "\\.")}[\\s\\S]*?to service_role;`,
          "i",
        ),
      );
    }
    for (const triggerFunction of [
      "enforce_campaign_execution_asset_version_state_transition",
      "prepare_campaign_execution_asset_version_state",
      "begin_campaign_execution_asset_evaluation",
      "bind_campaign_execution_asset_evaluation_hash",
      "promote_evaluated_campaign_execution_asset_revision",
    ]) {
      expect(migration).toContain(
        `revoke all on function public.${triggerFunction}()`,
      );
    }
  });
});
