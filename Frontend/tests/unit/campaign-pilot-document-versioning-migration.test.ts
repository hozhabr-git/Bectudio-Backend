import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migration = fs.readFileSync(
  path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260801163038_campaign_pilot_document_versioning.sql",
  ),
  "utf8",
);

const executableSql = migration.replace(/--.*$/gm, "");
const normalizedSql = executableSql
  .replace(/\s+/g, " ")
  .replace(/\s*,\s*/g, ",")
  .replace(/\(\s*/g, "(")
  .replace(/\s*\)/g, ")")
  .trim()
  .toLowerCase();

const signature =
  "public.attach_campaign_pilot_document_version_atomic(uuid,uuid,uuid,uuid,uuid,uuid,text,text,text,bigint)";

describe("Campaign Pilot document-versioning migration", () => {
  it("defines one transaction-scoped, least-privilege RPC", () => {
    expect(normalizedSql).toMatch(
      /create or replace function public\.attach_campaign_pilot_document_version_atomic\([\s\S]+security invoker set search_path = pg_catalog,public/,
    );
    expect(normalizedSql).not.toContain("security definer");
    expect(normalizedSql).toContain(
      `revoke all on function ${signature} from public,anon,authenticated,authenticator,service_role;`,
    );
    expect(normalizedSql).toContain(
      `grant execute on function ${signature} to service_role;`,
    );
    expect(normalizedSql).not.toMatch(
      /grant execute on function[\s\S]+to (?:public|anon|authenticated|authenticator);/,
    );
  });

  it("derives scope, status, and version identity inside database locks", () => {
    expect(normalizedSql).toContain(
      "pg_advisory_xact_lock(hashtextextended(p_campaign_pilot_id::text,0))",
    );
    expect(normalizedSql).toMatch(
      /from public\.campaign_pilots as campaign join public\.campaign_pilot_documents as document[\s\S]+for update of campaign,document;/,
    );
    expect(normalizedSql).toMatch(
      /from public\.campaign_pilot_document_versions as version where version\.document_id = p_document_id and version\.is_current = true for update;/,
    );
    expect(normalizedSql).toContain(
      "v_replaced_version_id is distinct from p_expected_current_version_id",
    );
    expect(normalizedSql).toContain(
      "coalesce(max(version.version_number),0) + 1",
    );
    expect(normalizedSql).toContain(
      "p_storage_path not like v_brand_id::text || '/' || p_file_id::text || '/%'",
    );
    expect(normalizedSql).toContain(
      "lower(btrim(p_original_name)) not like '%.pdf'",
    );
    expect(normalizedSql).toContain(
      "p_mime_type is distinct from 'application/pdf'",
    );
    expect(normalizedSql).toContain("p_size_bytes > 10485760");

    for (const documentType of [
      "client_brief",
      "research_report",
      "strategic_diagnosis",
    ]) {
      expect(normalizedSql).toContain(`'${documentType}'`);
    }
    expect(normalizedSql).toContain("v_review_status := 'not_required'");
    expect(normalizedSql).toContain("'campaign_strategy','media_plan'");
    expect(normalizedSql).toContain("v_review_status := 'draft'");
  });

  it("preserves history while switching exactly one current version", () => {
    expect(normalizedSql).toMatch(
      /update public\.campaign_pilot_document_versions set is_current = false where id = v_replaced_version_id;/,
    );
    expect(normalizedSql).toMatch(
      /insert into public\.campaign_pilot_document_versions[\s\S]+v_next_version,true,v_review_status,p_uploaded_by/,
    );
    expect(normalizedSql).toMatch(
      /insert into public\.files[\s\S]+'owner_only','uploaded',p_uploaded_by/,
    );
    expect(normalizedSql).not.toMatch(
      /delete from public\.(?:files|campaign_pilot_document_versions|campaign_pilot_brain_build_inputs)/,
    );
  });

  it("marks only the latest READY Campaign Brain build stale", () => {
    expect(normalizedSql).toMatch(
      /from public\.campaign_pilot_brain_builds as build[\s\S]+build\.status = 'ready' order by build\.build_number desc limit 1 for update;/,
    );
    expect(normalizedSql).toMatch(
      /update public\.campaign_pilot_brain_builds set status = 'stale',updated_at = v_now where id = v_stale_brain_build_id;/,
    );
    expect(normalizedSql).not.toMatch(
      /insert into public\.campaign_pilot_(?:brain_builds|brain_build_inputs)/,
    );
  });

  it("stays within document versioning scope", () => {
    expect(executableSql).not.toMatch(
      /\b(?:create|alter|drop|truncate)\s+table\b/i,
    );
    expect(executableSql).not.toMatch(/\bcreate\s+policy\b/i);
    expect(executableSql).not.toMatch(/\bopenai\b/i);
    expect(executableSql).not.toMatch(/\bapproval\b/i);
    expect(executableSql).not.toMatch(
      /\b(?:asset|proposal|agent_output)\b/i,
    );
  });
});
