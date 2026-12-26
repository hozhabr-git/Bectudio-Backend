import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260808163916_campaign_creative_directions.sql",
  ),
  "utf8",
);

describe("Campaign Creative Directions migration", () => {
  it("creates independent USER, COPILOT, and LEGACY directions", () => {
    expect(migration).toMatch(
      /create table public\.campaign_creative_directions/i,
    );
    expect(migration).toMatch(/origin in \('USER','COPILOT','LEGACY'\)/i);
    expect(migration).toMatch(/development_state in \('EXPLORED','REFINED'\)/i);
    expect(migration).toMatch(/btrim\(content\) <> ''/i);
    expect(migration).toMatch(/source_message_id[\s\S]*?unique/i);
    expect(migration).toMatch(/origin = 'LEGACY' or created_by is not null/i);
  });

  it("enforces one selected direction per Brief section", () => {
    expect(migration).toMatch(
      /create unique index campaign_creative_directions_selected_section_key[\s\S]*?\(creative_brief_id, section_key\)[\s\S]*?where is_selected = true/i,
    );
  });

  it("backfills non-empty legacy content without deleting or rewriting it", () => {
    const backfill = migration.slice(
      migration.indexOf("insert into public.campaign_creative_directions"),
      migration.indexOf(
        "alter table public.campaign_creative_directions enable row level security",
      ),
    );
    expect(backfill).toMatch(/section\.content[\s\S]*?'LEGACY'/i);
    expect(backfill).toMatch(/'REFINED'[\s\S]*?true/i);
    expect(backfill).toMatch(/btrim\(section\.content\) <> ''/i);
    expect(backfill).toMatch(/not exists[\s\S]*?direction\.origin = 'LEGACY'/i);
    expect(backfill).not.toMatch(/update public\.campaign_creative_brief_sections/i);
    expect(backfill).not.toMatch(/delete from public\.campaign_creative_brief_sections/i);
  });

  it("links Creative Notes to a direction without rewriting historical rows", () => {
    expect(migration).toMatch(
      /alter table public\.campaign_creative_evaluations[\s\S]*?add column creative_direction_id uuid[\s\S]*?references public\.campaign_creative_directions\(id\) on delete set null/i,
    );
    expect(migration).toMatch(
      /campaign_creative_evaluations_direction_created_idx[\s\S]*?\(creative_direction_id, created_at desc\)/i,
    );
    expect(migration).not.toMatch(
      /delete from public\.campaign_creative_evaluations/i,
    );
  });

  it("selects atomically, mirrors compatibility content, and preserves saved directions", () => {
    const selection = migration.slice(
      migration.indexOf(
        "create or replace function public.select_campaign_creative_direction_atomic",
      ),
      migration.indexOf(
        "create or replace function public.develop_campaign_creative_direction_atomic",
      ),
    );
    expect(selection).toMatch(/security invoker/i);
    expect(selection).toMatch(/pg_advisory_xact_lock/i);
    expect(selection).toMatch(/for update/i);
    expect(selection).toMatch(/set is_selected = false/i);
    expect(selection).toMatch(/set is_selected = true/i);
    expect(selection).toMatch(
      /update public\.campaign_creative_brief_sections[\s\S]*?set content = v_direction\.content/i,
    );
    expect(selection).not.toMatch(/delete from public\.campaign_creative_directions/i);
    expect(selection).not.toMatch(/marked_done|approved_at|openai/i);
  });

  it("converts one persisted assistant message idempotently", () => {
    const develop = migration.slice(
      migration.indexOf(
        "create or replace function public.develop_campaign_creative_direction_atomic",
      ),
      migration.indexOf("revoke all on function"),
    );
    expect(develop).toMatch(/message\.role = 'ASSISTANT'/i);
    expect(develop).toMatch(/thread\.creative_brief_id = p_creative_brief_id/i);
    expect(develop).toMatch(/thread\.section_key = p_section_key/i);
    expect(develop).toMatch(/on conflict \(source_message_id\) do update/i);
    expect(develop).toMatch(/v_message\.content/i);
    expect(develop).toMatch(/'COPILOT'/i);
    expect(develop).toMatch(/'EXPLORED'/i);
  });

  it("forces RLS and exposes table and RPC access only to service_role", () => {
    expect(migration).toMatch(
      /alter table public\.campaign_creative_directions enable row level security/i,
    );
    expect(migration).toMatch(
      /alter table public\.campaign_creative_directions force row level security/i,
    );
    expect(migration).toMatch(
      /revoke all privileges on table public\.campaign_creative_directions[\s\S]*?from public, anon, authenticated, authenticator, service_role/i,
    );
    expect(migration).toMatch(
      /grant select, insert, update on table public\.campaign_creative_directions[\s\S]*?to service_role/i,
    );
    expect(migration).toMatch(
      /grant execute on function public\.select_campaign_creative_direction_atomic\(uuid, text, uuid\)[\s\S]*?to service_role/i,
    );
    expect(migration).toMatch(
      /grant execute on function public\.develop_campaign_creative_direction_atomic\(uuid, text, uuid, uuid\)[\s\S]*?to service_role/i,
    );
  });
});
