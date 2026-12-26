import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = [
  "20260819090000_campaign_studio_agent_prompt_versions.sql",
  "20260826180000_campaign_creative_foundation_candidates.sql",
].map((file) => readFileSync(join(process.cwd(), "supabase", "migrations", file), "utf8")).join("\n");

describe("Campaign Studio agent prompt control plane", () => {
  it("allows every runtime planner, evaluator, and image generator", () => {
    for (const key of [
      "CREATIVE_STRATEGY_BRAINSTORM",
      "CREATIVE_STRATEGY_EVALUATOR",
      "CREATIVE_STRATEGY_WHOLE_EVALUATOR",
      "VISUAL_DEVELOPMENT_BRAINSTORM",
      "VISUAL_DEVELOPMENT_KEY_VISUAL_GENERATOR",
      "VISUAL_DEVELOPMENT_MOODBOARD_GENERATOR",
      "VISUAL_DEVELOPMENT_EVALUATOR",
      "CREATIVE_DEVELOPMENT_BRAINSTORM",
      "CREATIVE_DEVELOPMENT_ASSET_IMAGE_GENERATOR",
      "CREATIVE_DEVELOPMENT_SLIDE_IMAGE_GENERATOR",
      "CREATIVE_DEVELOPMENT_EVALUATOR",
    ]) expect(migration).toContain(`'${key}'`);
  });

  it("keeps versions immutable to clients and publication atomic", () => {
    expect(migration).toMatch(/unique \(agent_key, version\)/i);
    expect(migration).toMatch(/where is_active/i);
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/force row level security/i);
    expect(migration).toMatch(/revoke all .* authenticated/i);
    expect(migration).toMatch(/pg_advisory_xact_lock/i);
    expect(migration).toMatch(/global_role = 'PLATFORM_OWNER'/i);
  });
});
