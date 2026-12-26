import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const migration = fs.readFileSync(
  path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "20260729075719_harden_add_review_comment_execute_acl.sql",
  ),
  "utf8",
);

const executableSql = migration.replace(/--.*$/gm, "");

function normalizeStatement(statement: string) {
  return statement
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*/g, ",")
    .replace(/\(\s*/g, "(")
    .replace(/\s*\)/g, ")")
    .trim()
    .toLowerCase();
}

const statements = executableSql
  .split(";")
  .map(normalizeStatement)
  .filter(Boolean);

const signatures = [
  "public.add_review_comment(uuid,text,text,uuid,text,text,text,uuid,text,text,text,text)",
  "public.add_review_comment(uuid,text,text,uuid,text,text,text,uuid,text,text,text,text,integer,integer,text)",
];
const revokedRoles = ["public", "anon", "authenticated", "authenticator"];

describe("add_review_comment ACL hardening migration", () => {
  it("contains only the exact ACL changes for both supported overloads", () => {
    const expectedStatements = signatures.flatMap((signature) => [
      ...revokedRoles.map(
        (role) => `revoke execute on function ${signature} from ${role}`,
      ),
      `grant execute on function ${signature} to service_role`,
    ]);

    expect(statements).toEqual(expectedStatements);
  });

  it("revokes every client-facing role and grants only service_role", () => {
    for (const signature of signatures) {
      for (const role of revokedRoles) {
        expect(statements).toContain(
          `revoke execute on function ${signature} from ${role}`,
        );
      }
      expect(statements).toContain(
        `grant execute on function ${signature} to service_role`,
      );
    }

    expect(statements).toHaveLength(10);
  });

  it("does not change function definitions, policies, tables, or adjacent scope", () => {
    expect(executableSql).not.toMatch(
      /\bcreate\s+(?:or\s+replace\s+)?function\b/i,
    );
    expect(executableSql).not.toMatch(/\balter\s+function\b/i);
    expect(executableSql).not.toMatch(/\bdrop\s+function\b/i);
    expect(executableSql).not.toMatch(
      /\b(?:create|alter|drop)\s+policy\b/i,
    );
    expect(executableSql).not.toMatch(/\breview_comments\b/i);
    expect(executableSql).not.toMatch(/\bnotifications\b/i);
    expect(executableSql).not.toMatch(
      /\b(?:create|alter|drop|truncate)\s+table\b/i,
    );
    expect(executableSql).not.toMatch(/\bdefault\s+privileges\b/i);
    expect(executableSql).not.toContain("attach_city_model_district_file");
    expect(executableSql).not.toContain("CAMPAIGN_DOCUMENT_VERSION");
  });
});
