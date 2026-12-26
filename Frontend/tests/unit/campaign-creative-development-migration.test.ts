import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260813120000_campaign_creative_development_assets.sql",
  ),
  "utf8",
);
const creativeAssetActions = readFileSync(
  resolve(
    process.cwd(),
    "features/campaign-studio/proposal-builder/creative-assets-actions.ts",
  ),
  "utf8",
);
const textAssetService = readFileSync(
  resolve(
    process.cwd(),
    "features/campaign-studio/proposal-builder/text-assets.ts",
  ),
  "utf8",
);
const imageAssetService = readFileSync(
  resolve(
    process.cwd(),
    "features/campaign-studio/proposal-builder/execution-assets.ts",
  ),
  "utf8",
);

describe("Campaign Creative Development migration", () => {
  it("creates text Assets atomically without an incomplete image-shaped row", () => {
    const textRpc = migration.slice(
      migration.indexOf(
        "create or replace function public.create_campaign_execution_text_asset_atomic",
      ),
      migration.indexOf("-- 3 ----------------------------------------------------------- finalization"),
    );

    expect(textRpc).toContain("insert into public.campaign_execution_assets");
    expect(textRpc).toContain("content_text");
    expect(textRpc).toContain("v_body");
    expect(textRpc).not.toContain(
      "public.create_campaign_execution_asset_version_atomic(",
    );
    expect(textRpc).not.toMatch(
      /update public\.campaign_execution_assets\s+set content_text/i,
    );
  });

  it("keeps text creation service-only and validates pinned dependencies", () => {
    expect(migration).toContain(
      "grant execute on function public.create_campaign_execution_text_asset_atomic",
    );
    expect(migration).toContain("to service_role;");
    expect(migration).toContain("The exact five Campaign Brain inputs are required.");
    expect(migration).toContain(
      "The exact human-confirmed READY_FOR_PROPOSAL Moodboard is required.",
    );
    expect(migration).toContain(
      "Campaign execution Asset dependency snapshot is inconsistent.",
    );
  });

  it("keeps the use-server action module limited to async runtime exports", () => {
    expect(creativeAssetActions).toMatch(/^"use server";/);
    expect(creativeAssetActions).not.toMatch(
      /^export\s+(?:const|let|var|class)\s+/m,
    );
    expect(creativeAssetActions).toContain(
      'import type { CreativeAssetActionState } from "@/features/campaign-studio/proposal-builder/creative-assets-action-state";',
    );
  });

  it("creates edits as verified new versions instead of mutating Assets", () => {
    expect(creativeAssetActions).toContain(
      'origin: parentAssetVersionId ? "EDITED" : "UPLOADED"',
    );
    expect(creativeAssetActions).toContain(
      "parentAssetVersionId: parentAssetVersionId || null",
    );
    for (const service of [textAssetService, imageAssetService]) {
      expect(service).toContain('parent.lifecycle_state !== "DRAFT"');
      expect(service).toContain("parent.asset_type !== input.assetType");
      expect(service).toContain("parent.touchpoint !== input.touchpoint");
    }
  });
});
