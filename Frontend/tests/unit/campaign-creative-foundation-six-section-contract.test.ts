import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  creativeFoundationSectionDefinitions,
  isExactCreativeFoundationSectionSet,
  isCreativeFoundationSectionKey,
} from "@/features/campaign-studio/creative-ideation/types";

const root = process.cwd();
const taxonomyMigration = readFileSync(
  join(
    root,
    "supabase",
    "migrations",
    "20260810150000_remove_creative_platform_from_foundation.sql",
  ),
  "utf8",
);
const services = readFileSync(
  join(root, "features", "campaign-studio", "creative-ideation", "services.ts"),
  "utf8",
);
const agents = readFileSync(
  join(root, "features", "campaign-studio", "creative-ideation", "agents.ts"),
  "utf8",
);

describe("Creative Foundation six-section taxonomy", () => {
  it("exposes exactly the six active sections and excludes Creative Platform", () => {
    expect(creativeFoundationSectionDefinitions.map(({ key }) => key)).toEqual([
      "BIG_IDEA",
      "CAMPAIGN_THEME",
      "BRAND_NARRATIVE",
      "STORYTELLING",
      "MESSAGING_HIERARCHY",
      "CREATIVE_TERRITORIES",
    ]);
    expect(isCreativeFoundationSectionKey("CREATIVE_PLATFORM")).toBe(false);
    expect(
      isExactCreativeFoundationSectionSet(
        creativeFoundationSectionDefinitions.map(({ key }) => key),
      ),
    ).toBe(true);
    expect(
      isExactCreativeFoundationSectionSet([
        ...creativeFoundationSectionDefinitions.map(({ key }) => key),
        "CREATIVE_PLATFORM",
      ]),
    ).toBe(false);
    expect(services).toContain("creativeFoundationSectionDefinitions.map");
    expect(services).not.toContain("creativeBriefSectionDefinitions.map");
    expect(agents).not.toContain('"CREATIVE_PLATFORM"');
  });

  it("blocks new active Creative Platform directions and Agent runs", () => {
    expect(taxonomyMigration).toContain(
      "New Creative Directions require an active Creative Foundation section.",
    );
    expect(taxonomyMigration).toContain(
      "Creative Agent runs require an active Creative Foundation section.",
    );
    expect(taxonomyMigration).toContain("campaign_creative_agent_runs_active_section");
  });

  it("creates six-item snapshots and stales historical seven-item snapshots", () => {
    expect(taxonomyMigration).toContain("if v_item_count <> 6");
    expect(taxonomyMigration).toContain("All six selected Creative Directions require current human readiness.");
    expect(taxonomyMigration).toContain("'contract_version', 'section-05-v3'");
    expect(taxonomyMigration).toContain("CREATIVE_PLATFORM was retired from the active Creative Foundation contract.");
    expect(taxonomyMigration).not.toMatch(/delete from public\.campaign_creative_foundation_/i);
  });
});
