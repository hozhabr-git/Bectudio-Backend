import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migrationPath = path.join(
  process.cwd(),
  "supabase",
  "migrations",
  "20260729081924_create_campaign_pilot_core_schema.sql",
);
const migration = readFileSync(migrationPath, "utf8");
const executableSql = migration.replace(/--.*$/gm, "");
const functionMatch = migration.match(
  /create or replace function public\.create_campaign_pilot_atomic\([\s\S]*?\n\$\$;/i,
);
const functionSql = functionMatch?.[0] ?? "";

describe("Campaign Pilot atomic creation RPC migration", () => {
  it("keeps Campaign and slot creation in one invoker-scoped transaction", () => {
    expect(functionSql).not.toBe("");
    expect(functionSql).toMatch(/\bsecurity invoker\b/i);
    expect(functionSql).not.toMatch(/\bsecurity definer\b/i);
    expect(functionSql).toMatch(
      /insert into public\.campaign_pilots[\s\S]*insert into public\.campaign_pilot_documents/i,
    );
    expect(functionSql).not.toMatch(/\bexception\b[\s\S]*\bwhen\b/i);
  });

  it("creates the five exact document slots, including CLIENT_BRIEF", () => {
    const expectedSlots = [
      "CLIENT_BRIEF",
      "RESEARCH_REPORT",
      "STRATEGIC_DIAGNOSIS",
      "CAMPAIGN_STRATEGY",
      "MEDIA_PLAN",
    ];
    const slotArray = functionSql.match(/from unnest\(array\[([\s\S]*?)\]::text\[\]\)/i);
    const values = Array.from(
      (slotArray?.[1] ?? "").matchAll(/'([A-Z_]+)'/g),
      (match) => match[1],
    );

    expect(values).toEqual(expectedSlots);
  });

  it("verifies the Brand server-side and restricts execution to service_role", () => {
    expect(functionSql).toMatch(
      /not exists \(\s*select 1\s*from public\.brands\s*where id = p_brand_id\s*\)/i,
    );
    expect(migration).toMatch(
      /revoke all on function public\.create_campaign_pilot_atomic\([\s\S]*?\) from public, anon, authenticated, authenticator, service_role;/i,
    );
    expect(migration).toMatch(
      /grant execute on function public\.create_campaign_pilot_atomic\([\s\S]*?\) to service_role;/i,
    );
  });

  it("does not grant DELETE or introduce scheduling fields", () => {
    expect(executableSql).not.toMatch(
      /grant[^;]*\bdelete\b[^;]*campaign_pilot/i,
    );
    expect(functionSql).not.toMatch(/\bstart_date\b|\bend_date\b/i);
  });
});
