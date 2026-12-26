import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migration = fs.readFileSync(
  path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260720101625_brand_ai_usage_summary.sql",
  ),
  "utf8",
);

describe("brand AI usage summary migration", () => {
  it("aggregates settled usage and active reservations for the UTC month", () => {
    expect(migration).toMatch(/date_trunc\('month',[\s\S]+time zone 'utc'/i);
    expect(migration).toMatch(/status = 'RESERVED'[\s\S]+expires_at > now\(\)/i);
    expect(migration).toContain("text_cost_cents");
    expect(migration).toContain("image_cost_cents");
  });

  it("keeps the reporting RPC server-only", () => {
    expect(migration).toMatch(
      /revoke all on function public\.get_brand_ai_usage_summary\(uuid\)[\s\S]+from public, anon, authenticated;/i,
    );
    expect(migration).toMatch(
      /grant execute on function public\.get_brand_ai_usage_summary\(uuid\)[\s\S]+to service_role;/i,
    );
  });
});
