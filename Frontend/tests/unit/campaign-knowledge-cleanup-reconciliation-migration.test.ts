import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20260827114500_campaign_knowledge_cleanup_reconciliation.sql"),
  "utf8",
);

describe("Campaign knowledge cleanup reconciliation migration", () => {
  it("leases one due job and caps automatic retries", () => {
    expect(migration).toContain("for update skip locked");
    expect(migration).toContain("knowledge_cleanup_lease_expires_at");
    expect(migration).toContain("knowledge_cleanup_attempt_count < 8");
    expect(migration).toContain("FAILED_TERMINAL");
    expect(migration).toContain("make_interval");
  });

  it("completes only for the exact active READY ledger", () => {
    expect(migration).toContain("knowledge_ledger_id = p_knowledge_ledger_id");
    expect(migration).toContain("ledger.ingestion_status = 'READY'");
    expect(migration).toContain("knowledge_cleanup_status = 'PROCESSING'");
  });

  it("keeps queue functions server-only and exposes explicit owner retry", () => {
    expect(migration).toMatch(/revoke all on function public\.claim_campaign_creative_foundation_knowledge_cleanup\(uuid\)[\s\S]*from public, anon, authenticated, authenticator/i);
    expect(migration).toMatch(/grant execute on function public\.claim_campaign_creative_foundation_knowledge_cleanup\(uuid\) to service_role/i);
    expect(migration).toContain("global_role = 'PLATFORM_OWNER'");
    expect(migration).toContain("retry_campaign_creative_foundation_knowledge_cleanup");
  });

  it("schedules reconciliation through the protected application endpoint", () => {
    expect(migration).toContain("campaign-knowledge-cleanup-worker");
    expect(migration).toContain("/api/internal/campaign-knowledge-cleanup");
    expect(migration).toContain("campaign_brain_worker_service_role_key");
    expect(migration).toContain("cron.schedule");
  });
});
