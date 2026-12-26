import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptsDir, "..");
const migrationsDir = path.join(rootDir, "supabase", "migrations");

const migrationNames = fs
  .readdirSync(migrationsDir)
  .filter((name) => /^\d{14}_.+\.sql$/.test(name))
  .sort((left, right) => left.localeCompare(right));

if (migrationNames.length === 0) {
  throw new Error("No timestamped Supabase migrations were found.");
}

const latestMigration = migrationNames.at(-1);
const generatedHeader = `-- GENERATED FILE. DO NOT EDIT DIRECTLY.
-- Source: timestamped SQL files in supabase/migrations.
-- Latest migration: ${latestMigration}
-- Regenerate with: npm run db:generate-bundles
`;

// Normalize CRLF → LF so the bundles are byte-identical regardless of the
// checkout's line endings (Windows core.autocrlf otherwise yields a false
// "stale" result and an LF/CRLF-only diff).
const normalizeEol = (value) => value.replace(/\r\n/g, "\n");

const migrationBody = migrationNames
  .map((name) => {
    const sql = normalizeEol(
      fs.readFileSync(path.join(migrationsDir, name), "utf8"),
    ).trim();
    return `-- BEGIN ${name}\n${sql}\n-- END ${name}`;
  })
  .join("\n\n");

const grantsFooter = `
-- Keep server-side Supabase access explicit after fresh schema creation.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all routines in schema public to service_role;

notify pgrst, 'reload schema';
`;

const destructivePreamble = `
-- DESTRUCTIVE: this variant removes all public application data.
do $$
begin
  drop policy if exists brand_icons_public_read on storage.objects;
exception
  when insufficient_privilege then
    raise notice 'Skipping storage.objects policy cleanup (not owner).';
end $$;

drop schema if exists public cascade;
create schema public;

grant usage on schema public to anon, authenticated, service_role, postgres;
grant create on schema public to postgres, service_role;

alter default privileges in schema public
  grant all on tables to service_role;
alter default privileges in schema public
  grant all on sequences to service_role;
alter default privileges in schema public
  grant all on routines to service_role;
`;

// SETUP.md tells an operator which migrations to run against a database that
// already has the base schema. That list is the same set of files the bundles
// are built from, so it is spliced in from disk rather than kept by hand --
// hand-keeping it had already left it twelve migrations short, which reads as
// "these are not needed" to whoever follows it.
const setupPath = path.join(migrationsDir, "SETUP.md");
const listBegin = "<!-- BEGIN GENERATED MIGRATION LIST -->";
const listEnd = "<!-- END GENERATED MIGRATION LIST -->";

function renderSetupDoc() {
  const current = normalizeEol(fs.readFileSync(setupPath, "utf8"));
  const begin = current.indexOf(listBegin);
  const end = current.indexOf(listEnd);
  if (begin === -1 || end === -1 || end < begin) {
    throw new Error(
      `SETUP.md is missing the ${listBegin} / ${listEnd} markers around its migration list.`,
    );
  }
  const list = migrationNames.map((name) => `- \`${name}\``).join("\n");
  return `${current.slice(0, begin)}${listBegin}\n${list}\n${current.slice(end)}`;
}

const outputs = new Map([
  [
    path.join(migrationsDir, "setup-all.sql"),
    normalizeEol(`${generatedHeader}\n${migrationBody}\n${grantsFooter}`),
  ],
  [
    path.join(migrationsDir, "bootstrap-fresh.sql"),
    normalizeEol(
      `${generatedHeader}${destructivePreamble}\n${migrationBody}\n${grantsFooter}`,
    ),
  ],
  [setupPath, renderSetupDoc()],
]);

if (process.argv.includes("--check")) {
  const staleFiles = [...outputs].filter(
    ([filePath, expected]) =>
      !fs.existsSync(filePath) ||
      normalizeEol(fs.readFileSync(filePath, "utf8")) !== expected,
  );
  if (staleFiles.length > 0) {
    console.error(
      `Stale migration bundles: ${staleFiles
        .map(([filePath]) => path.basename(filePath))
        .join(", ")}`,
    );
    process.exit(1);
  }
} else {
  for (const [filePath, contents] of outputs) {
    fs.writeFileSync(filePath, contents);
  }
}

console.log(
  `Migration bundles are current through ${latestMigration}.`,
);
