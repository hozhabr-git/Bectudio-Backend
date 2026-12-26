import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260820233011_delete_campaign_pilot_atomic.sql",
  ),
  "utf8",
);

describe("Campaign deletion migration", () => {
  it("authorizes the locked Campaign creator or an authoritative Platform Owner", () => {
    expect(migration).toMatch(/select created_by[\s\S]*for update;/i);
    expect(migration).toMatch(
      /select global_role[\s\S]*from public\.users_profile[\s\S]*where id = p_actor_profile_id;/i,
    );
    expect(migration).toMatch(
      /v_actor_role <> 'PLATFORM_OWNER'[\s\S]*v_created_by <> p_actor_profile_id/i,
    );
    expect(migration).toContain("errcode = '42501'");
  });

  it("queues uploaded files before deleting the Campaign and file records", () => {
    const queueIndex = migration.indexOf("enqueue_storage_cleanup");
    const campaignDeleteIndex = migration.indexOf(
      "delete from public.campaign_pilots",
    );
    const fileDeleteIndex = migration.indexOf("delete from public.files");

    expect(queueIndex).toBeGreaterThan(-1);
    expect(campaignDeleteIndex).toBeGreaterThan(queueIndex);
    expect(fileDeleteIndex).toBeGreaterThan(campaignDeleteIndex);
    expect(migration).toContain("'CAMPAIGN_DELETED'");
  });

  it("exposes only the role-enforcing RPC to service_role", () => {
    expect(migration).toMatch(/security definer/i);
    expect(migration).toMatch(
      /revoke all on function public\.delete_campaign_pilot_atomic\(uuid, uuid\)[\s\S]*from public, anon, authenticated, authenticator, service_role;/i,
    );
    expect(migration).toMatch(
      /grant execute on function public\.delete_campaign_pilot_atomic\(uuid, uuid\)[\s\S]*to service_role;/i,
    );
    expect(migration).not.toMatch(
      /grant execute on function public\.delete_campaign_pilot_atomic\(uuid, uuid\)[\s\S]*to (anon|authenticated|authenticator);/i,
    );
  });
});
