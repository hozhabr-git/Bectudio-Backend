import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

function readRepoFile(...parts: string[]) {
  return fs.readFileSync(path.join(process.cwd(), ...parts), "utf8");
}

function envExampleKeys() {
  return readRepoFile(".env.example")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split("=")[0])
    .sort();
}

describe("release readiness docs", () => {
  it("documents the latest Supabase migration and seed order", () => {
    const setup = readRepoFile("supabase", "migrations", "SETUP.md");
    const runbook = readRepoFile("docs", "MVP_RELEASE_RUNBOOK.md");
    const latestMigration = fs
      .readdirSync(path.join(process.cwd(), "supabase", "migrations"))
      .filter((name) => /^\d{14}_.+\.sql$/.test(name))
      .sort()
      .at(-1);

    expect(latestMigration).toBeTruthy();
    expect(setup).toContain(latestMigration);
    expect(runbook).toContain(latestMigration);
    expect(setup).toContain("supabase/seeds/plans.sql");
    expect(setup).toContain("supabase/seeds/agents.sql");
    expect(setup).toContain("supabase/seeds/questions_sections.sql");
    expect(setup).toContain("NOTIFY pgrst, 'reload schema';");
    expect(runbook).toContain("npm run test:smoke");
    expect(runbook).toContain("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH");
    expect(readRepoFile("docs", "MONITORING.md")).toContain("/api/health");
  });

  it("keeps .env.example limited to currently used runtime keys", () => {
    expect(envExampleKeys()).toEqual([
      "ADMIN_BASE_URL",
      "AI_MODEL_IMAGE",
      "AI_MODEL_VIDEO",
      "ANTHROPIC_API_KEY",
      "ANTHROPIC_MODEL",
      "APP_BASE_URL",
      "CHAT_ITEM_SUGGESTIONS",
      "CLAUDE_BRAIN_BRAND_ID",
      "CLAUDE_BRAIN_ENTRY_SKILL",
      "CLAUDE_BRAIN_PRIVATE_PLUGIN_KEY",
      "CLAUDE_BRAIN_SHARED_PLUGIN_KEYS",
      "CLAUDE_PREVIEW_ENABLED",
      "CLAUDE_PREVIEW_EXECUTABLE",
      "CLAUDE_PREVIEW_MODEL",
      "CREATIVE_IDEATION_TEST_BYPASS_APPROVALS",
      "EMAIL_FROM",
      "HF_API_KEY_ID",
      "HF_API_KEY_SECRET",
      "HF_CREDENTIALS",
      "HIGGSFIELD_API_FALLBACK",
      "HIGGSFIELD_TRANSPORT",
      "HIGGSFIELD_WORKSPACE_ID",
      "IMAGE_ASPECT_RATIO",
      "IMAGE_PROVIDER",
      "IMAGE_QUALITY",
      "IMAGE_RESOLUTION",
      "KEY_ENCRYPTION_ACTIVE_KEY_ID",
      "KEY_ENCRYPTION_KEY",
      "KEY_ENCRYPTION_KEYS",
      "LLM_PROVIDER",
      "NEXT_PUBLIC_CHAT_ITEM_SUGGESTIONS",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_TENANT_ROOT_DOMAIN",
      "OPENAI_API_KEY",
      "OPENAI_ART_DIRECTION_EVALUATOR_MODEL",
      "OPENAI_ART_DIRECTION_GENERATOR_MODEL",
      "OPENAI_BRAINSTORM_6_MODEL",
      "OPENAI_CREATIVE_BIG_IDEA_BRAINSTORMER_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_BIG_IDEA_EVALUATOR_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_BRAINSTORMER_PROMPT_ID",
      "OPENAI_CREATIVE_BRAINSTORMER_PROMPT_VERSION",
      "OPENAI_CREATIVE_BRAINSTORM_MODEL",
      "OPENAI_CREATIVE_BRAINSTORM_RULES_VECTOR_STORE_ID",
      "OPENAI_CREATIVE_BRAINSTORM_VERBOSITY",
      "OPENAI_CREATIVE_BRAND_NARRATIVE_BRAINSTORMER_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_BRAND_NARRATIVE_EVALUATOR_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_CAMPAIGN_THEME_BRAINSTORMER_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_CAMPAIGN_THEME_EVALUATOR_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_CREATIVE_TERRITORIES_BRAINSTORMER_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_CREATIVE_TERRITORIES_EVALUATOR_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_EVALUATOR_MODEL",
      "OPENAI_CREATIVE_EVALUATOR_PROMPT_ID",
      "OPENAI_CREATIVE_EVALUATOR_PROMPT_VERSION",
      "OPENAI_CREATIVE_EVALUATOR_RULES_VECTOR_STORE_ID",
      "OPENAI_CREATIVE_EVALUATOR_VERBOSITY",
      "OPENAI_CREATIVE_FULL_BRIEF_EVALUATOR_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_MESSAGING_HIERARCHY_BRAINSTORMER_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_MESSAGING_HIERARCHY_EVALUATOR_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_MODEL",
      "OPENAI_CREATIVE_STORYTELLING_BRAINSTORMER_MAX_OUTPUT_TOKENS",
      "OPENAI_CREATIVE_STORYTELLING_EVALUATOR_MAX_OUTPUT_TOKENS",
      "OPENAI_EVALUATOR_6_MODEL",
      "OPENAI_EVALUATOR_6_PROMPT_VERSION",
      "OPENAI_KEY_VISUAL_EVALUATOR_MODEL",
      "OPENAI_KEY_VISUAL_PLANNER_MODEL",
      "OPENAI_MODEL",
      "OPENAI_MOODBOARD_EVALUATOR_MODEL",
      "OPENAI_MOODBOARD_PLANNER_MODEL",
      "OPENAI_PROPOSAL_BRAINSTORM_RULES_VECTOR_STORE_ID",
      "OPENAI_PROPOSAL_BUILDER_MODEL",
      "OPENAI_PROPOSAL_BUILDER_PROMPT_ID",
      "OPENAI_PROPOSAL_BUILDER_PROMPT_VERSION",
      "OPENAI_PROPOSAL_BUILDER_VERBOSITY",
      "OPENAI_PROPOSAL_EVALUATOR_MODEL",
      "OPENAI_PROPOSAL_EVALUATOR_PROMPT_ID",
      "OPENAI_PROPOSAL_EVALUATOR_PROMPT_VERSION",
      "OPENAI_PROPOSAL_EVALUATOR_RULES_VECTOR_STORE_ID",
      "OPENAI_PROPOSAL_EVALUATOR_VERBOSITY",
      "OPENAI_PROPOSAL_MODEL",
      "OPENAI_PROPOSAL_VISION_MODEL",
      "OPENAI_RESPONSE_STORE",
      "OPENAI_VISUAL_BRAINSTORM_RULES_VECTOR_STORE_ID",
      "OPENAI_VISUAL_EVALUATOR_RULES_VECTOR_STORE_ID",
      "OPENROUTER_API_KEY",
      "OPENROUTER_MODEL",
      "OPENROUTER_PUBLICATION_MODEL",
      "OPENROUTER_MOODBOARD_IMAGE_MODEL",
      "REDIS_URL",
      "RESEND_API_KEY",
      "SEED_LOGIN_ACCOUNTS",
      "SEED_TEST_BRAND_NAME",
      "SEED_TEST_BRAND_OWNER_EMAIL",
      "SKILL_IMAGE_COUNT",
      "SKILL_VIDEO_DURATION_SECONDS",
      "SUPABASE_JWKS_URL",
      "SUPABASE_SECRET_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "VIDEO_PROVIDER",
      "VIDEO_QUALITY",
    ]);

    const envExample = readRepoFile(".env.example");
    expect(envExample).not.toMatch(/DATABASE_URL|STRIPE|SMTP_/);
  });

  it("keeps the consolidated setup script aligned with private MVP hardening", () => {
    const setupAll = readRepoFile("supabase", "migrations", "setup-all.sql");
    const migrationNames = fs
      .readdirSync(path.join(process.cwd(), "supabase", "migrations"))
      .filter((name) => /^\d{14}_.+\.sql$/.test(name))
      .sort();

    migrationNames.forEach((name) => {
      expect(setupAll).toContain(`-- BEGIN ${name}`);
      expect(setupAll).toContain(`-- END ${name}`);
    });
    expect(setupAll).toContain(
      `-- Latest migration: ${migrationNames.at(-1)}`,
    );
    expect(setupAll).toContain(
      "alter table public.audit_logs force row level security;",
    );
    expect(setupAll).toContain(
      "revoke all on all tables in schema public from anon, authenticated;",
    );
    // storage.objects RLS is owned by supabase_storage_admin on Supabase
    // Cloud and is enabled by default — setup-all.sql intentionally does
    // not toggle it (would fail with ERROR 42501 in the SQL Editor).
    expect(setupAll).not.toContain(
      "alter table storage.objects force row level security;",
    );
  });

  it("adds private-app robots and low-risk security headers", () => {
    const robots = readRepoFile("app", "robots.ts");
    const nextConfig = readRepoFile("next.config.ts");
    const healthRoute = readRepoFile("app", "api", "health", "route.ts");

    expect(robots).toContain('disallow: "/"');
    expect(healthRoute).toContain("getHealthStatus");
    expect(nextConfig).toContain("X-Content-Type-Options");
    expect(nextConfig).toContain("X-Frame-Options");
    expect(nextConfig).toContain('value: "SAMEORIGIN"');
    expect(nextConfig).toContain("Referrer-Policy");
    expect(nextConfig).toContain("Permissions-Policy");
  });
});
