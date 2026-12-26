import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migration = fs.readFileSync(
  path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260729081924_create_campaign_pilot_core_schema.sql",
  ),
  "utf8",
);

const executableSql = migration.replace(/--.*$/gm, "");
const normalizedSql = executableSql
  .replace(/\s+/g, " ")
  .replace(/\s*,\s*/g, ",")
  .trim()
  .toLowerCase();

const expectedTables = [
  "campaign_pilots",
  "campaign_pilot_documents",
  "campaign_pilot_document_versions",
  "campaign_pilot_document_review_events",
  "campaign_pilot_brain_builds",
  "campaign_pilot_brain_build_inputs",
];

const createdTables = Array.from(
  executableSql.matchAll(/\bcreate\s+table\s+public\.([a-z_]+)\s*\(/gi),
  (match) => match[1].toLowerCase(),
);

const campaignPilotsTable =
  executableSql.match(
    /\bcreate\s+table\s+public\.campaign_pilots\s*\(([\s\S]*?)\n\);/i,
  )?.[1] ?? "";

describe("Campaign Pilot core-schema migration", () => {
  it("creates exactly the six provisional Campaign Pilot tables", () => {
    expect(createdTables).toEqual(expectedTables);

    const forbiddenTableFragments = [
      "asset",
      "proposal",
      "agent_output",
      "agency_member",
      "assignment",
      "workspace",
      "entitlement",
    ];

    for (const fragment of forbiddenTableFragments) {
      expect(createdTables.some((table) => table.includes(fragment))).toBe(
        false,
      );
    }

    for (const table of expectedTables) {
      expect(normalizedSql).toContain(`comment on table public.${table} is`);
    }
  });

  it("keeps Campaigns free of scheduling fields", () => {
    const campaignPilotColumns = Array.from(
      campaignPilotsTable.matchAll(
        /^\s{2}([a-z_]+)\s+(?:uuid|text|date|timestamptz|boolean|integer|bigint|numeric|jsonb)\b/gim,
      ),
      (match) => match[1].toLowerCase(),
    );

    expect(campaignPilotColumns).toEqual([
      "id",
      "brand_id",
      "name",
      "description",
      "lifecycle_status",
      "created_by",
      "created_at",
      "updated_at",
    ]);
    expect(executableSql).not.toMatch(/\b(?:start_date|end_date)\b/i);
    expect(executableSql).not.toContain("campaign_pilots_date_range_check");
    expect(campaignPilotsTable).not.toMatch(
      /\b(?:launch_date|deadline|duration|timeline|schedule|scheduled_at|target_date|due_date)\b/i,
    );
    expect(campaignPilotsTable).not.toMatch(
      /\b(?:start_date|end_date)\b[\s\S]*(?:>=|<=|>|<)/i,
    );
  });

  it("defines document slots, immutable versions, and review decisions", () => {
    const documentTypes = [
      "CLIENT_BRIEF",
      "RESEARCH_REPORT",
      "STRATEGIC_DIAGNOSIS",
      "CAMPAIGN_STRATEGY",
      "MEDIA_PLAN",
    ];

    for (const documentType of documentTypes) {
      expect(migration.match(new RegExp(`'${documentType}'`, "g"))).toHaveLength(
        3,
      );
    }

    expect(migration).toContain("'CLIENT_BRIEF'");
    expect(migration).toMatch(
      /event_type\s+in\s*\(\s*'SUBMITTED_FOR_REVIEW',\s*'CHANGES_REQUESTED',\s*'APPROVED'\s*\)/i,
    );
    expect(normalizedSql).toContain("check (version_number > 0)");
    expect(normalizedSql).toContain(
      "unique (document_id,version_number)",
    );
    expect(normalizedSql).toMatch(
      /create unique index campaign_pilot_document_versions_one_current_idx on public\.campaign_pilot_document_versions \(document_id\) where is_current = true;/,
    );
  });

  it("preserves reproducible Brain build history and input identity", () => {
    expect(normalizedSql).toContain("check (build_number > 0)");
    expect(normalizedSql).toContain(
      "unique (campaign_pilot_id,build_number)",
    );
    expect(normalizedSql).toMatch(
      /create unique index campaign_pilot_brain_builds_one_building_idx on public\.campaign_pilot_brain_builds \(campaign_pilot_id\) where status = 'building';/,
    );
    expect(normalizedSql).toContain(
      "unique (brain_build_id,document_type)",
    );
    expect(normalizedSql).toContain(
      "unique (brain_build_id,document_version_id)",
    );
    expect(normalizedSql).toContain("unique (vector_store_id)");
    expect(normalizedSql).toMatch(
      /create index campaign_pilot_brain_build_inputs_retry_idx[\s\S]+where ingestion_status <> 'ready';/,
    );
  });

  it("uses deny-by-default FORCE RLS and explicit least-privilege ACLs", () => {
    for (const table of expectedTables) {
      expect(normalizedSql).toContain(
        `alter table public.${table} owner to postgres;`,
      );
      expect(normalizedSql).toContain(
        `alter table public.${table} enable row level security;`,
      );
      expect(normalizedSql).toContain(
        `alter table public.${table} force row level security;`,
      );
    }

    const revoke = normalizedSql.match(
      /revoke all privileges on table ([\s\S]+?) from ([a-z_, ]+);/,
    );
    expect(revoke).not.toBeNull();
    for (const table of expectedTables) {
      expect(revoke?.[1]).toContain(`public.${table}`);
    }
    for (const role of [
      "public",
      "anon",
      "authenticated",
      "authenticator",
      "service_role",
    ]) {
      expect(revoke?.[2].split(",")).toContain(role);
    }

    const grantRecipients = Array.from(
      normalizedSql.matchAll(/\bgrant\b[\s\S]*?\bto\s+([a-z_]+);/g),
      (match) => match[1],
    );
    expect(grantRecipients).toHaveLength(12);
    expect(new Set(grantRecipients)).toEqual(new Set(["service_role"]));
    expect(normalizedSql).toContain(
      "grant select,insert on table public.campaign_pilot_document_review_events to service_role;",
    );
    expect(normalizedSql).not.toMatch(
      /\bgrant\s+(?:all|delete|truncate|references|trigger)\b/,
    );
    expect(executableSql).not.toMatch(/\bcreate\s+policy\b/i);
  });

  it("does not alter existing schema objects or introduce privileged code", () => {
    const alteredTables = Array.from(
      executableSql.matchAll(/\balter\s+table\s+public\.([a-z_]+)/gi),
      (match) => match[1].toLowerCase(),
    );
    expect(alteredTables).toHaveLength(expectedTables.length * 3);
    expect(new Set(alteredTables)).toEqual(new Set(expectedTables));

    const allowedPublicObjects = new Set([
      ...expectedTables,
      "brands",
      "create_campaign_pilot_atomic",
      "files",
      "users_profile",
    ]);
    const referencedPublicObjects = new Set(
      Array.from(
        executableSql.matchAll(/\bpublic\.([a-z_]+)/gi),
        (match) => match[1].toLowerCase(),
      ),
    );
    expect(referencedPublicObjects).toEqual(allowedPublicObjects);

    expect(
      Array.from(
        executableSql.matchAll(
          /\bcreate\s+(?:or\s+replace\s+)?function\s+public\.([a-z_]+)/gi,
        ),
        (match) => match[1].toLowerCase(),
      ),
    ).toEqual(["create_campaign_pilot_atomic"]);
    expect(executableSql).toMatch(
      /\bcreate\s+or\s+replace\s+function\s+public\.create_campaign_pilot_atomic[\s\S]*?\bsecurity\s+invoker\b/i,
    );
    expect(executableSql).not.toMatch(/\bsecurity\s+definer\b/i);
    expect(executableSql).not.toMatch(/\balter\s+function\b/i);
    expect(executableSql).not.toMatch(/\balter\s+default\s+privileges\b/i);
    expect(executableSql).not.toMatch(/\b(?:drop|truncate)\b/i);
    expect(executableSql).not.toMatch(
      /\b(?:secret|api_key|access_token)\s+[a-z]/i,
    );
    expect(executableSql).not.toMatch(
      /\b(?:review_comments|notifications|add_review_comment|attach_city_model_district_file)\b/i,
    );
  });
});
