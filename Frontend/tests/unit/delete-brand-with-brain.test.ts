import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase",
    "migrations",
    "20261028160000_delete_brand_with_brain.sql",
  ),
  "utf8",
);

const action = readFileSync(
  join(process.cwd(), "features", "admin", "brands", "actions.ts"),
  "utf8",
);

describe("Brand deletion with brain", () => {
  it("removes the knowledge brain and campaign file links before the brand", () => {
    const brainIndex = migration.indexOf("delete from public.knowledge_chunks");
    const knowledgeFilesIndex = migration.indexOf(
      "delete from public.knowledge_files",
    );
    const inputsIndex = migration.indexOf(
      "delete from public.campaign_pilot_brain_build_inputs",
    );
    const versionsIndex = migration.indexOf(
      "delete from public.campaign_pilot_document_versions",
    );
    const brandIndex = migration.indexOf("delete from public.brands");

    expect(brainIndex).toBeGreaterThan(-1);
    expect(knowledgeFilesIndex).toBeGreaterThan(brainIndex);
    expect(inputsIndex).toBeGreaterThan(knowledgeFilesIndex);
    expect(versionsIndex).toBeGreaterThan(inputsIndex);
    expect(brandIndex).toBeGreaterThan(versionsIndex);
  });

  it("drops creative rows that restrict campaign brain deletion", () => {
    const publicationsIndex = migration.indexOf(
      "delete from public.campaign_creative_foundation_publications",
    );
    const snapshotsIndex = migration.indexOf(
      "delete from public.campaign_creative_foundation_snapshots",
    );
    const pilotsIndex = migration.indexOf("delete from public.campaign_pilots");

    expect(publicationsIndex).toBeGreaterThan(-1);
    expect(snapshotsIndex).toBeGreaterThan(publicationsIndex);
    expect(pilotsIndex).toBeGreaterThan(snapshotsIndex);
    expect(migration).toContain(
      "disable trigger campaign_creative_foundation_candidate_items_immutable",
    );
    expect(migration).toContain(
      "enable trigger campaign_creative_foundation_candidate_items_immutable",
    );
  });

  it("exposes the delete function only to service_role", () => {
    expect(migration).toMatch(/security definer/i);
    expect(migration).toMatch(
      /revoke all on function public\.delete_brand_with_brain\(uuid\)[\s\S]*from public, anon, authenticated, authenticator, service_role;/i,
    );
    expect(migration).toMatch(
      /grant execute on function public\.delete_brand_with_brain\(uuid\)[\s\S]*to service_role;/i,
    );
    expect(migration).not.toMatch(
      /grant execute on function public\.delete_brand_with_brain\(uuid\)[\s\S]*to (anon|authenticated|authenticator);/i,
    );
  });

  it("deletes a brand through the brain-aware database function", () => {
    expect(action).toContain('admin.rpc("delete_brand_with_brain"');
    expect(action).not.toContain('.from("brands")\n      .delete()');
  });
});
