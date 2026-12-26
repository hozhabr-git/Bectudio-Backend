import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const vault = join(root, "knowledge-base");
const generated = join(vault, "Generated");
const graphDirectory = join(vault, "Graph");

const ignoredDirectories = new Set([
  ".agents",
  ".claude",
  ".git",
  ".next",
  ".obsidian",
  ".vercel",
  "artifacts",
  "blob-report",
  "build",
  "coverage",
  "knowledge-base",
  "node_modules",
  "out",
  "output",
  "outputs",
  "playwright-report",
  "test-results",
  "tmp",
]);

const supportedExtensions = new Set([
  ".js",
  ".json",
  ".jsx",
  ".md",
  ".mjs",
  ".sql",
  ".ts",
  ".tsx",
]);

function toPosix(value) {
  return value.split(sep).join("/");
}

function repoPath(absolutePath) {
  return toPosix(relative(root, absolutePath));
}

function ensureDirectory(path) {
  mkdirSync(path, { recursive: true });
}

function writeText(path, value) {
  ensureDirectory(dirname(path));
  writeFileSync(path, value.replace(/\r?\n/g, "\n"), "utf8");
}

function walk(directory, output = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue;
    const absolutePath = join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(absolutePath, output);
    } else if (
      entry.isFile() &&
      supportedExtensions.has(extname(entry.name).toLowerCase())
    ) {
      output.push(absolutePath);
    }
  }
  return output;
}

function gitValue(...args) {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "unknown";
  }
}

function notePathForSource(sourcePath) {
  return `Generated/Files/${sourcePath}.md`;
}

function noteLinkForSource(sourcePath, label = sourcePath) {
  return `[[${notePathForSource(sourcePath).slice(0, -3)}|${label}]]`;
}

function moduleName(sourcePath) {
  return sourcePath.includes("/") ? sourcePath.split("/")[0] : "root";
}

function classify(sourcePath) {
  if (sourcePath.startsWith("tests/")) return "test";
  if (sourcePath.startsWith("supabase/migrations/")) return "migration";
  if (sourcePath.startsWith("app/") && /\/route\.tsx?$/.test(sourcePath))
    return "api-route";
  if (sourcePath.startsWith("app/") && /\/page\.tsx?$/.test(sourcePath))
    return "page";
  if (sourcePath.endsWith(".sql")) return "sql";
  if (sourcePath.endsWith(".md")) return "documentation";
  if (sourcePath.endsWith(".json")) return "configuration";
  return "source";
}

function parseImportSpecifiers(content) {
  const results = new Set();
  const patterns = [
    /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g,
    /import\(\s*["']([^"']+)["']\s*\)/g,
    /require\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) results.add(match[1]);
  }
  return [...results];
}

function resolveImport(sourcePath, specifier, sourceSet) {
  if (!specifier.startsWith(".") && !specifier.startsWith("@/")) return null;
  const base = specifier.startsWith("@/")
    ? specifier.slice(2)
    : toPosix(
        relative(
          root,
          resolve(root, dirname(sourcePath), specifier),
        ),
      );
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
    `${base}/index.js`,
    `${base}/index.jsx`,
  ];
  return candidates.find((candidate) => sourceSet.has(candidate)) ?? null;
}

function parseSqlTables(content) {
  const created = new Set();
  const dropped = new Set();
  const referenced = new Set();
  for (const match of content.matchAll(
    /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-zA-Z0-9_]+)/gi,
  )) {
    created.add(match[1]);
  }
  for (const match of content.matchAll(
    /drop\s+table\s+(?:if\s+exists\s+)?public\.([a-zA-Z0-9_]+)/gi,
  )) {
    dropped.add(match[1]);
  }
  for (const match of content.matchAll(
    /(?:references|from|join|into|update)\s+public\.([a-zA-Z0-9_]+)/gi,
  )) {
    referenced.add(match[1]);
  }
  return {
    created: [...created],
    dropped: [...dropped],
    referenced: [...referenced],
  };
}

function yamlString(value) {
  return JSON.stringify(value);
}

function uniqueEdges(edges) {
  const seen = new Set();
  return edges.filter((edge) => {
    const key = `${edge.source}\0${edge.relation}\0${edge.target}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

ensureDirectory(vault);
ensureDirectory(graphDirectory);

const expectedGenerated = resolve(vault, "Generated");
if (resolve(generated) !== expectedGenerated || !generated.startsWith(vault)) {
  throw new Error("Refusing to replace an unexpected generated directory.");
}
rmSync(generated, { recursive: true, force: true });
ensureDirectory(generated);

const absoluteFiles = walk(root).sort((a, b) =>
  repoPath(a).localeCompare(repoPath(b)),
);
const sources = absoluteFiles.map(repoPath);
const sourceSet = new Set(sources);
const commit = gitValue("rev-parse", "HEAD");
const shortCommit = gitValue("rev-parse", "--short", "HEAD");
const branch = gitValue("branch", "--show-current") || "detached";
const commitDate = gitValue("show", "-s", "--format=%cI", "HEAD");

const records = [];
const modules = new Map();
const tableCreators = new Map();
const nodes = [
  {
    id: "project:bextudio-platform",
    label: "Bextudio Platform",
    type: "project",
  },
];
const edges = [];

for (const sourcePath of sources) {
  const content = readFileSync(join(root, sourcePath), "utf8");
  const moduleKey = moduleName(sourcePath);
  const imports = parseImportSpecifiers(content)
    .map((specifier) => resolveImport(sourcePath, specifier, sourceSet))
    .filter(Boolean);
  const sql = sourcePath.endsWith(".sql")
    ? parseSqlTables(content)
    : { created: [], dropped: [], referenced: [] };
  const record = {
    sourcePath,
    module: moduleKey,
    kind: classify(sourcePath),
    bytes: statSync(join(root, sourcePath)).size,
    imports: [...new Set(imports)].sort(),
    sql,
  };
  records.push(record);
  if (!modules.has(moduleKey)) modules.set(moduleKey, []);
  modules.get(moduleKey).push(record);

  const fileId = `file:${sourcePath}`;
  nodes.push({
    id: fileId,
    label: sourcePath,
    type: record.kind,
    module: moduleKey,
  });
  edges.push({
    source: fileId,
    target: `module:${moduleKey}`,
    relation: "belongs-to",
  });
  for (const imported of record.imports) {
    edges.push({
      source: fileId,
      target: `file:${imported}`,
      relation: "imports",
    });
  }
  for (const table of sql.created) tableCreators.set(table, sourcePath);
  for (const table of sql.dropped) tableCreators.delete(table);
}

for (const [moduleKey, moduleRecords] of [...modules.entries()].sort()) {
  nodes.push({
    id: `module:${moduleKey}`,
    label: moduleKey,
    type: "module",
    fileCount: moduleRecords.length,
  });
  edges.push({
    source: `module:${moduleKey}`,
    target: "project:bextudio-platform",
    relation: "part-of",
  });
}

for (const table of [...tableCreators.keys()].sort()) {
  nodes.push({ id: `table:${table}`, label: table, type: "database-table" });
  edges.push({
    source: `table:${table}`,
    target: "module:supabase",
    relation: "defined-in",
  });
}

for (const record of records) {
  for (const table of record.sql.created) {
    if (!tableCreators.has(table)) continue;
    edges.push({
      source: `file:${record.sourcePath}`,
      target: `table:${table}`,
      relation: "creates",
    });
  }
  for (const table of record.sql.referenced) {
    if (!tableCreators.has(table)) continue;
    edges.push({
      source: `file:${record.sourcePath}`,
      target: `table:${table}`,
      relation: "references",
    });
  }
}

for (const record of records) {
  const imports = record.imports.length
    ? record.imports
        .map((target) => `- ${noteLinkForSource(target)}`)
        .join("\n")
    : "- None detected";
  const activeCreatedTables = record.sql.created.filter((table) =>
    tableCreators.has(table),
  );
  const createdTables = activeCreatedTables.length
    ? activeCreatedTables
        .map(
          (table) =>
            `- [[Generated/Database/${table}|${table}]]`,
        )
        .join("\n")
    : "- None";
  const referencedTables = record.sql.referenced.filter((table) =>
    tableCreators.has(table),
  );
  const tableReferences = referencedTables.length
    ? referencedTables
        .map(
          (table) =>
            `- [[Generated/Database/${table}|${table}]]`,
        )
        .join("\n")
    : "- None";
  writeText(
    join(vault, notePathForSource(record.sourcePath)),
    `---
type: repository-file
source_path: ${yamlString(record.sourcePath)}
module: ${yamlString(record.module)}
kind: ${yamlString(record.kind)}
bytes: ${record.bytes}
commit: ${yamlString(shortCommit)}
generated: true
---

# ${record.sourcePath}

Module: [[Generated/Modules/${record.module}|${record.module}]]

## Purpose

This note is generated from the repository structure. Read the source file for implementation details.

## Internal dependencies

${imports}

## Database tables created

${createdTables}

## Database tables referenced

${tableReferences}
`,
  );
}

for (const [moduleKey, moduleRecords] of [...modules.entries()].sort()) {
  const byKind = moduleRecords.reduce((result, record) => {
    result[record.kind] = (result[record.kind] ?? 0) + 1;
    return result;
  }, {});
  const files = moduleRecords
    .map((record) => `- ${noteLinkForSource(record.sourcePath)}`)
    .join("\n");
  writeText(
    join(generated, "Modules", `${moduleKey}.md`),
    `---
type: repository-module
module: ${yamlString(moduleKey)}
file_count: ${moduleRecords.length}
commit: ${yamlString(shortCommit)}
generated: true
---

# Module: ${moduleKey}

Part of [[Generated/Repository Map|Bextudio Platform]].

## Inventory

${Object.entries(byKind)
  .sort()
  .map(([kind, count]) => `- ${kind}: ${count}`)
  .join("\n")}

## Files

${files}
`,
  );
}

for (const table of [...tableCreators.keys()].sort()) {
  const creator = tableCreators.get(table);
  const related = records.filter(
    (record) =>
      record.sql.created.includes(table) ||
      record.sql.referenced.includes(table),
  );
  writeText(
    join(generated, "Database", `${table}.md`),
    `---
type: database-table
table: ${yamlString(table)}
commit: ${yamlString(shortCommit)}
generated: true
---

# Table: ${table}

Defined by ${noteLinkForSource(creator)}.

## Related repository files

${related.map((record) => `- ${noteLinkForSource(record.sourcePath)}`).join("\n")}
`,
  );
}

const moduleLinks = [...modules.entries()]
  .sort()
  .map(
    ([moduleKey, moduleRecords]) =>
      `- [[Generated/Modules/${moduleKey}|${moduleKey}]] — ${moduleRecords.length} files`,
  )
  .join("\n");

writeText(
  join(generated, "Repository Map.md"),
  `---
type: repository-map
project: bextudio-platform
branch: ${yamlString(branch)}
commit: ${yamlString(commit)}
commit_date: ${yamlString(commitDate)}
source_files: ${records.length}
generated: true
---

# Repository Map

This is the generated structural memory for the Bextudio Platform repository.

## Snapshot

- Branch: \`${branch}\`
- Commit: \`${commit}\`
- Commit date: \`${commitDate}\`
- Indexed source files: ${records.length}
- Modules: ${modules.size}
- Database tables discovered from SQL: ${tableCreators.size}

## Modules

${moduleLinks}

## Human-maintained memory

- [[00 Home]]
- [[Architecture]]
- [[Production Readiness - 10k Users]]
- [[Risks and Actions]]
- [[Decision Log]]
`,
);

writeText(
  join(vault, "LLM Context.md"),
  `---
type: llm-entrypoint
project: bextudio-platform
branch: ${yamlString(branch)}
commit: ${yamlString(commit)}
generated: true
---

# LLM Context

Use this note as the entry point for repository work.

## Required reading order

1. [[Generated/Repository Map]]
2. [[Architecture]]
3. The relevant note under \`Generated/Modules\`
4. The relevant generated source-file notes
5. [[Risks and Actions]] for production-impacting work

## Retrieval rules

- Treat generated notes as a structural index, not as a replacement for source code.
- Follow import links to recover implementation context.
- Use \`source_path\` to open the authoritative repository file.
- Regenerate memory after pulls or structural changes with \`npm run kb:update\`.
- Do not hand-edit files under \`knowledge-base/Generated\`.
`,
);

const graph = {
  schemaVersion: "2.0",
  generator: "scripts/generate-knowledge-base.mjs",
  snapshot: {
    project: "bextudio-platform",
    branch,
    commit,
    commitDate,
    sourceFiles: records.length,
    modules: modules.size,
    databaseTables: tableCreators.size,
  },
  nodes,
  edges: uniqueEdges(edges),
};
const serializedGraph = `${JSON.stringify(graph, null, 2)}\n`;
writeText(join(graphDirectory, "knowledge-graph.json"), serializedGraph);
writeText(
  join(graphDirectory, "knowledge-graph.sha256"),
  `${hash(serializedGraph)}  knowledge-graph.json\n`,
);

console.log(
  `Knowledge base updated: ${records.length} files, ${modules.size} modules, ${tableCreators.size} database tables, ${graph.edges.length} edges.`,
);
