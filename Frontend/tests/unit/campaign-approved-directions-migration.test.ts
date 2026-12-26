import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260815194500_approved_creative_foundation_directions.sql",
  ),
  "utf8",
);

function functionBody(name: string, nextMarker: string) {
  return migration.slice(
    migration.indexOf(`create or replace function public.${name}`),
    migration.indexOf(nextMarker),
  );
}

describe("Approved Creative Foundation Directions migration", () => {
  it("backfills only the old final state with a known approval actor", () => {
    const backfill = migration.slice(
      migration.indexOf("update public.campaign_creative_directions"),
      migration.indexOf(
        "update public.campaign_creative_foundation_snapshot_items",
      ),
    );

    expect(backfill).toMatch(/direction\.is_selected = true/i);
    expect(backfill).toMatch(/direction\.development_state = 'REFINED'/i);
    expect(backfill).toMatch(/coalesce\([\s\S]*?readiness\.ready_by[\s\S]*?direction\.created_by[\s\S]*?\) is not null/i);
    expect(migration).toMatch(
      /check \(\(approved_at is null\) = \(approved_by is null\)\)/i,
    );
  });

  it("allows at most one Approved Direction per Foundation section", () => {
    expect(migration).toMatch(
      /create unique index campaign_creative_directions_approved_section_key[\s\S]*?\(creative_brief_id, section_key\)[\s\S]*?where approved_at is not null/i,
    );
  });

  it("replaces approval atomically and keeps the compatibility projection aligned", () => {
    const approval = functionBody(
      "approve_campaign_creative_direction_atomic",
      "create or replace function public.update_campaign_creative_direction_atomic",
    );

    expect(approval).toMatch(/pg_advisory_xact_lock/i);
    expect(approval).toMatch(/for update/i);
    expect(approval).toMatch(/set approved_at = null,[\s\S]*?approved_by = null/i);
    expect(approval).toMatch(/set approved_at = v_now,[\s\S]*?approved_by = p_approved_by/i);
    expect(approval).toMatch(
      /update public\.campaign_creative_brief_sections[\s\S]*?set content = v_direction\.content/i,
    );
    expect(approval).not.toMatch(/delete from public\.campaign_creative_directions/i);
  });

  it("clears approval when exact approved content is edited", () => {
    const update = functionBody(
      "update_campaign_creative_direction_atomic",
      "-- Developing a saved Copilot proposal",
    );

    expect(update).toMatch(/direction\.updated_at = p_expected_updated_at/i);
    expect(update).toMatch(/approved_at = null,[\s\S]*?approved_by = null/i);
    expect(update).toMatch(
      /update public\.campaign_creative_brief_sections[\s\S]*?set content = ''/i,
    );
  });

  it("keeps Develop separate from human approval", () => {
    const develop = functionBody(
      "develop_campaign_creative_direction_atomic",
      "create or replace function public.mark_campaign_creative_direction_ready_atomic",
    );

    expect(develop).toMatch(/on conflict \(source_message_id\) do update/i);
    expect(develop).not.toContain("approved_at");
    expect(develop).not.toContain("approved_by");
    expect(develop).not.toContain("campaign_creative_brief_sections");
  });

  it("builds downstream Knowledge only from six Approved Directions", () => {
    const finalize = functionBody(
      "finalize_campaign_creative_foundation_atomic",
      "drop trigger if exists campaign_creative_directions_invalidate_foundation",
    );

    expect(finalize).toMatch(/direction\.approved_at is not null/i);
    expect(finalize).toMatch(/All six Creative Foundation sections require one Approved Direction/i);
    expect(migration).toMatch(/'contract_version', 'section-05-v4'/i);
    expect(migration).toMatch(/'approved_at', direction\.approved_at/i);
    expect(migration).toMatch(/'approved_by', direction\.approved_by/i);
  });

  it("removes the superseded direction fields and selection RPC", () => {
    expect(migration).toMatch(
      /drop function public\.select_campaign_creative_direction_atomic\(uuid, text, uuid\)/i,
    );
    expect(migration).toMatch(
      /alter table public\.campaign_creative_directions[\s\S]*?drop column development_state,[\s\S]*?drop column is_selected/i,
    );
    expect(migration).toMatch(
      /alter table public\.campaign_creative_foundation_snapshot_items[\s\S]*?drop column development_state/i,
    );
  });

  it("keeps every new and replaced RPC service-role only", () => {
    for (const signature of [
      "approve_campaign_creative_direction_atomic(uuid, text, uuid, uuid)",
      "update_campaign_creative_direction_atomic(uuid, text, uuid, timestamptz, text, text)",
      "develop_campaign_creative_direction_atomic(uuid, text, uuid, uuid)",
      "mark_campaign_creative_direction_ready_atomic(uuid, uuid, text, uuid, uuid)",
      "create_campaign_creative_foundation_snapshot_atomic(uuid, uuid, uuid)",
      "finalize_campaign_creative_foundation_atomic(uuid, uuid, uuid)",
    ]) {
      const escaped = signature.replace(/[()]/g, "\\$&");
      expect(migration).toMatch(
        new RegExp(
          `revoke all on function public\\.${escaped}[\\s\\S]*?from public, anon, authenticated, authenticator, service_role;[\\s\\S]*?grant execute on function public\\.${escaped}[\\s\\S]*?to service_role;`,
          "i",
        ),
      );
    }
  });
});
