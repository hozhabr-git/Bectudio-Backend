import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260824135036_brand_character_and_logo_sources.sql",
  ),
  "utf8",
);

describe("brand character and logo source migration", () => {
  it("stores a logo master and protects character metadata", () => {
    expect(migration).toContain("add column if not exists logo_source_path text");
    expect(migration).toContain(
      "create table if not exists public.brand_character_assets",
    );
    expect(migration).toContain("force row level security");
    expect(migration).toContain(
      "revoke all on table public.brand_character_assets from anon, authenticated",
    );
    expect(migration).toContain("file_size_limit = 12582912");
  });
});
