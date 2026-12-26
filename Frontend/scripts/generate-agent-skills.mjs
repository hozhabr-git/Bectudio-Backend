#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const skillsDir = path.join(root, "agent-skills");
const skillPackagesDir = path.join(skillsDir, "skills");
const manifestPath = path.join(skillsDir, "manifest.json");
const instructionPath = path.join(skillsDir, "skill-generator-instruction.md");
const SERVICE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const outputPath = path.join(
  root,
  "features",
  "agents",
  "skills",
  "generated.ts",
);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function quote(value) {
  return JSON.stringify(value);
}

function readOptionalReferenceFiles(referenceDir) {
  if (!fs.existsSync(referenceDir)) return [];
  const names = fs
    .readdirSync(referenceDir)
    .filter((name) => name.endsWith(".md") || name.endsWith(".txt"))
    .sort();

  return names.flatMap((name) => {
    const filePath = path.join(referenceDir, name);
    const content = fs.readFileSync(filePath, "utf8").trim();
    // Unfilled brand-knowledge templates are not runtime instructions.
    if (content.includes("[[FILL:")) return [];
    return [{ file: name, content }];
  });
}

function readPromptTemplate() {
  if (!fs.existsSync(instructionPath)) {
    throw new Error(
      `Missing skill generator instruction: ${path.relative(root, instructionPath)}`,
    );
  }
  const instruction = fs.readFileSync(instructionPath, "utf8");
  const match = instruction.match(
    /<!-- generator:prompt-template -->([\s\S]*?)<!-- \/generator:prompt-template -->/,
  );
  const template = match?.[1]?.trim() ?? "";
  if (!template.includes("{{service}}") || !template.includes("{{body}}")) {
    throw new Error(
      "skill-generator-instruction.md prompt template must include {{service}} and {{body}}",
    );
  }
  return template;
}

function applyPromptTemplate(template, service, body) {
  return template
    .replaceAll("{{service}}", service)
    .replaceAll("{{body}}", body)
    .trim();
}

function generate() {
  const template = readPromptTemplate();
  const manifest = readJson(manifestPath);
  const agents = Array.isArray(manifest.agents) ? manifest.agents : [];

  const entries = agents.map((agent) => {
    const service = typeof agent.service === "string" ? agent.service.trim() : "";
    if (!SERVICE_SLUG.test(service)) {
      throw new Error(
        `Manifest service must be a lowercase slug (example: graphic-designer): ${agent.key ?? agent.dir}`,
      );
    }
    const skillDirPath = path.join(skillPackagesDir, agent.dir);
    const mainSkillPath = path.join(skillDirPath, "skill.md");
    if (!fs.existsSync(mainSkillPath)) {
      throw new Error(
        `Missing skill.md: ${path.relative(root, mainSkillPath)}`,
      );
    }
    const mainSkill = fs.readFileSync(mainSkillPath, "utf8").trim();
    const references = readOptionalReferenceFiles(
      path.join(skillDirPath, "references"),
    );
    const referencesBlock =
      references.length > 0
        ? `\n\nReference context:\n${references
            .map((reference) => `- ${reference.file}\n${reference.content}`)
            .join("\n\n")}`
        : "";
    const body = `${mainSkill}${referencesBlock}`.trim();
    const content = applyPromptTemplate(template, service, body);
    return {
      key: agent.key,
      name: agent.name,
      service,
      dir: agent.dir,
      referenceCount: references.length,
      content,
    };
  });

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const lines = [];
  lines.push("// GENERATED FILE. DO NOT EDIT DIRECTLY.");
  lines.push(
    "// Source: agent-skills/skill-generator-instruction.md + agent-skills/skills + agent-skills/manifest.json",
  );
  lines.push("// Regenerate with: npm run skills:generate");
  lines.push("");
  lines.push('import type { CatalogAgentKey } from "@/features/agents/catalog/types";');
  lines.push("");
  lines.push("export const agentSkillsByKey: Partial<Record<CatalogAgentKey, string>> = {");
  for (const entry of entries) {
    lines.push(`  ${entry.key}: ${quote(entry.content)},`);
  }
  lines.push("};");
  lines.push("");
  lines.push("export const agentSkillManifest = [");
  for (const entry of entries) {
    lines.push(
      `  { key: ${quote(entry.key)}, name: ${quote(entry.name)}, service: ${quote(entry.service)}, dir: ${quote(entry.dir)}, referenceCount: ${entry.referenceCount} },`,
    );
  }
  lines.push("] as const;");
  lines.push("");

  fs.writeFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
  console.log(
    `Generated ${path.relative(root, outputPath)} for ${entries.length} agents.`,
  );
}

generate();
