import "server-only";

import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

import {
  catalogAgentDefinitionForKey,
  catalogAgentDefinitions,
  isCatalogAgentKey,
} from "@/features/agents/catalog/schema";
import { skillReferenceFidelity } from "@/features/agents/runs/chat-attachment";
import { textMentionsName } from "@/features/agents/skills/character-names";
import {
  describeSkillAssetPath,
  readSkillProjectAssetAsDataUrl,
  selectSkillProjectAssetsForMentions,
  type SkillProjectAsset,
  type SkillProjectAssetKind,
} from "@/features/agents/skills/project-assets";
import { skillPackageChars } from "@/features/agents/runs/generation-limits";
import { productPhotoLock } from "@/features/agents/runs/product-photo-lock";
import {
  clarifySkipIntakeWording,
  extractIntakeSections,
  pluginRequiredIntakeBlock,
} from "@/features/agents/skills/skill-reading";

export { productPhotoLock };

const AGENT_KEY = /^[A-Z][A-Z0-9_]*$/;
const SERVICE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_BODY = 200_000;

export type VipSkillPackage = {
  key: string;
  name: string;
  service: string;
  body: string;
  referenceCount: number;
  assetCount: number;
};

function vipRoot() {
  return path.join(process.cwd(), "vip-skills");
}

function manifestDir(agentKey: string) {
  const match = readManifestAgents().find((agent) => {
    if (!agent || typeof agent !== "object") return false;
    return (agent as { key?: unknown }).key === agentKey;
  }) as { dir?: unknown } | undefined;
  const dir = typeof match?.dir === "string" ? match.dir.trim().replaceAll("\\", "/") : "";
  if (!dir || dir.split("/").some((part) => !part || part === "." || part === "..")) {
    return "";
  }
  if (dir.startsWith("plugins/") || dir.startsWith("skills/")) return dir;
  return "";
}

function discoverSkillDir(agentKey: string) {
  const skillsDir = path.join(vipRoot(), "skills");
  if (!fs.existsSync(skillsDir)) return "";
  const parentHint = pluginStorageName(agentKey);
  let best = "";
  let bestScore = -1;
  for (const plugin of fs.readdirSync(skillsDir)) {
    const pluginDir = path.join(skillsDir, plugin);
    let entries: fs.Dirent[] = [];
    try {
      if (!fs.statSync(pluginDir).isDirectory()) continue;
      entries = fs.readdirSync(pluginDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (!fs.existsSync(path.join(pluginDir, entry.name, "skill.md"))) continue;
      const folderKey = entry.name
        .replace(/[^A-Za-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .toUpperCase();
      if (folderKey.length < 3) continue;
      if (agentKey !== folderKey && !agentKey.endsWith(`_${folderKey}`)) continue;
      const score = folderKey.length + (plugin === parentHint ? 1000 : 0);
      if (score <= bestScore) continue;
      bestScore = score;
      best = path.join(pluginDir, entry.name);
    }
  }
  return best;
}

const packageContextCache = new Map<
  string,
  { packages: string[]; owners: Record<string, string> }
>();

function isZipPackageDir(dir: string) {
  if (fs.existsSync(path.join(dir, "skill.md"))) return false;
  return (
    fs.existsSync(path.join(dir, "plugin.json")) ||
    fs.existsSync(path.join(dir, "manifest.json"))
  );
}

function zipPackageDirs(pluginRoot: string) {
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(pluginRoot, { withFileTypes: true });
  } catch {
    return [];
  }
  const packages: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const base = path.join(pluginRoot, entry.name);
    if (fs.existsSync(path.join(base, "skill.md"))) continue;
    if (isZipPackageDir(base)) {
      packages.push(entry.name);
      continue;
    }
    // A studio upload can sit one level down, such as kondor-studio-sdk-2/core-studio.
    let nested: fs.Dirent[] = [];
    try {
      nested = fs.readdirSync(base, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const child of nested) {
      if (!child.isDirectory() || child.name.startsWith(".")) continue;
      const childDir = path.join(base, child.name);
      if (!isZipPackageDir(childDir)) continue;
      packages.push(path.join(entry.name, child.name));
    }
  }
  return packages;
}

function skillOwners(pluginRoot: string, packages: string[]) {
  const owners: Record<string, string> = {};
  const namedSkill = /skills\/([a-z0-9][a-z0-9-]*)\//gi;
  const visit = (dir: string, pkg: string) => {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full, pkg);
        continue;
      }
      if (!/\.(?:json|md|txt)$/i.test(entry.name)) continue;
      let text = "";
      try {
        if (fs.statSync(full).size > 200_000) continue;
        text = fs.readFileSync(full, "utf8");
      } catch {
        continue;
      }
      for (const match of text.matchAll(namedSkill)) {
        const folder = match[1]?.toLowerCase();
        if (folder && !owners[folder]) owners[folder] = pkg;
      }
    }
  };
  for (const pkg of packages) visit(path.join(pluginRoot, pkg), pkg);
  return owners;
}

export function vipSkillPackageContext(agentKey: string) {
  let dir = "";
  try {
    dir = skillDir(assertVipSkillKey(agentKey));
  } catch {
    return null;
  }
  if (!dir || !fs.existsSync(path.join(dir, "skill.md"))) return null;
  const pluginRoot = path.dirname(dir);
  const cached = packageContextCache.get(pluginRoot);
  if (cached) {
    return { folder: path.basename(dir), ...cached };
  }
  const packages = zipPackageDirs(pluginRoot);
  const context = { packages, owners: skillOwners(pluginRoot, packages) };
  packageContextCache.set(pluginRoot, context);
  return { folder: path.basename(dir), ...context };
}

function skillDir(agentKey: string) {
  const recorded = manifestDir(agentKey);
  if (recorded) {
    const recordedDir = path.join(vipRoot(), recorded);
    if (fs.existsSync(path.join(recordedDir, "skill.md"))) return recordedDir;
  }
  const direct = path.join(vipRoot(), "skills", agentKey);
  if (fs.existsSync(path.join(direct, "skill.md"))) return direct;
  return discoverSkillDir(agentKey) || direct;
}

export function assertVipSkillKey(value: string) {
  const key = value.trim();
  if (!AGENT_KEY.test(key)) {
    throw new Error("That VIP skill could not be found.");
  }
  return key;
}

export function vipSkillIdentityFromName(name: string) {
  const trimmed = name.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (trimmed.length < 1 || trimmed.length > 80) {
    throw new Error("Enter a skill name up to 80 characters.");
  }
  const catalog = catalogAgentDefinitions.find(
    (agent) => agent.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (catalog) {
    return { key: catalog.key, name: trimmed, service: catalog.slug };
  }
  const service = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const key = service.replaceAll("-", "_").toUpperCase();
  if (!SERVICE_SLUG.test(service) || !AGENT_KEY.test(key)) {
    throw new Error("Use a skill name with letters or numbers.");
  }
  return { key, name: trimmed, service };
}

export function allocateVipSkillIdentity(
  name: string,
  taken: Iterable<string> = [],
) {
  const used = new Set(taken);
  const base = vipSkillIdentityFromName(name);
  if (!used.has(base.key)) return base;
  for (let index = 2; index < 1000; index += 1) {
    const key = `${base.key}_${index}`;
    const service = `${base.service}-${index}`;
    if (!AGENT_KEY.test(key) || !SERVICE_SLUG.test(service) || used.has(key)) {
      continue;
    }
    return { key, name: base.name, service };
  }
  throw new Error("Enter a different skill name.");
}

export function normalizeVipSkillBody(value: string) {
  const body = value.replace(/^\uFEFF/, "").trim();
  if (body.length < 1 || body.length > MAX_BODY) {
    throw new Error("VIP skill text must be between 1 and 200000 characters.");
  }
  return body;
}

function readPromptTemplate() {
  const instructionPath = path.join(
    process.cwd(),
    "agent-skills",
    "skill-generator-instruction.md",
  );
  if (!fs.existsSync(instructionPath)) return null;
  const instruction = fs.readFileSync(instructionPath, "utf8");
  const match = instruction.match(
    /<!-- generator:prompt-template -->([\s\S]*?)<!-- \/generator:prompt-template -->/,
  );
  const template = match?.[1]?.trim() ?? "";
  if (!template.includes("{{service}}") || !template.includes("{{body}}")) {
    return null;
  }
  return template;
}

export function wrapVipSkillPrompt(service: string, body: string) {
  const template = readPromptTemplate();
  if (!template) {
    return `# ${service} service\n\n${body}`.trim();
  }
  return template
    .replaceAll("{{service}}", service)
    .replaceAll("{{body}}", body)
    .trim();
}

const IMAGE_EXTENSIONS = new Map<string, "image/png" | "image/jpeg" | "image/webp">([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
]);
const ROSTER_EXTENSIONS = new Set([
  ...IMAGE_EXTENSIONS.keys(),
  ".gif",
  ".svg",
]);

export type VipAssetKind = "character" | "pattern" | "product" | "logo" | "reference";

export function vipAssetDescriptor(relativePath: string): {
  kind: VipAssetKind;
  label: string;
} {
  return describeSkillAssetPath(relativePath);
}

function walkDirectory(dir: string, prefix: string, files: string[]) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkDirectory(full, relative, files);
    else files.push(relative);
  }
}

function pluginStorageName(pluginKey: string) {
  const key = pluginKey.trim();
  if (key.startsWith("SKILLS_")) {
    const token = key.slice("SKILLS_".length).split("_")[0]?.toLowerCase() ?? "";
    if (/^[a-z0-9]+$/.test(token)) return token;
  }
  if (key.startsWith("VANTORI")) return "vantori";
  return key.toLowerCase().replaceAll("_", "-");
}

function recordedSkillDir(dir: string) {
  const relative = path.relative(vipRoot(), dir).split(path.sep).join("/");
  if (relative.startsWith("skills/") || relative.startsWith("plugins/")) return relative;
  return `skills/${path.basename(dir)}`;
}

function pluginSharedRelativePaths(skillRoot: string) {
  const pluginRoot = path.dirname(skillRoot);
  const container = path.basename(path.dirname(pluginRoot));
  if (container !== "plugins" && container !== "skills") return [];
  const skillFolders = new Set(
    fs.readdirSync(pluginRoot).filter((name) =>
      fs.existsSync(path.join(pluginRoot, name, "skill.md")),
    ),
  );
  const shared: string[] = [];
  const visit = (dir: string, prefix: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      if (!prefix && skillFolders.has(entry.name)) continue;
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full, relative);
      else shared.push(`../${relative}`);
    }
  };
  visit(pluginRoot, "");
  return shared;
}

function walkSkillFiles(agentKey: string) {
  const root = skillDir(assertVipSkillKey(agentKey));
  if (!fs.existsSync(root)) return [];
  const files: string[] = [];
  walkDirectory(root, "", files);
  files.push(...pluginSharedRelativePaths(root));
  return files.sort();
}

const TEXT_DOCUMENT = /\.(?:md|txt|json|jsonl|ya?ml)$/i;
const MAX_SKILL_DOCUMENT = 100_000;

function documentText(filePath: string) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return "";
  if (!TEXT_DOCUMENT.test(filePath)) return "";
  const content = fs.readFileSync(filePath, "utf8").trim();
  if (!content || content.includes("[[FILL:") || content.length > MAX_SKILL_DOCUMENT) {
    return "";
  }
  return content;
}

function citedPaths(text: string) {
  const found: string[] = [];
  const add = (raw: string) => {
    const value = raw.trim().replace(/[?#].*$/, "");
    if (!value || /^(?:https?:|mailto:|#)/i.test(value)) return;
    if (!TEXT_DOCUMENT.test(value)) return;
    found.push(value);
  };
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) add(match[1] ?? "");
  for (const match of text.matchAll(/`([^`\n]+)`/g)) add(match[1] ?? "");
  return found;
}

/** A backtick name is not a file path. Load it when the skill says to load that skill. */
function explicitSkillLoads(text: string) {
  const slugs: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(
    /Load the actual `([a-z0-9]+(?:-[a-z0-9]+)*)`/gi,
  )) {
    const slug = match[1]?.toLowerCase() ?? "";
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    slugs.push(slug);
  }
  return slugs;
}

function linkedSkillSlug(relative: string) {
  const parts = relative
    .replaceAll("\\", "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..");
  const skillIndex = parts.findIndex((part) => /^skill\.md$/i.test(part));
  if (skillIndex <= 0) return "";
  return parts[skillIndex - 1]?.toLowerCase() ?? "";
}

function listSkillKeys() {
  const keys = new Set<string>();
  const skillsDir = path.join(vipRoot(), "skills");
  if (fs.existsSync(skillsDir)) {
    for (const name of fs.readdirSync(skillsDir)) {
      if (!AGENT_KEY.test(name)) continue;
      if (fs.existsSync(path.join(skillsDir, name, "skill.md"))) keys.add(name);
    }
  }
  for (const agent of readManifestAgents()) {
    if (!agent || typeof agent !== "object") continue;
    const key = (agent as { key?: unknown }).key;
    if (typeof key !== "string" || !AGENT_KEY.test(key)) continue;
    if (fs.existsSync(path.join(skillDir(key), "skill.md"))) keys.add(key);
  }
  return [...keys];
}

export function vipSkillDeclaredName(agentKey: string) {
  try {
    return skillSlug(agentKey);
  } catch {
    return "";
  }
}

function skillSlug(agentKey: string) {
  const filePath = path.join(skillDir(agentKey), "skill.md");
  if (!fs.existsSync(filePath)) return "";
  const match = fs.readFileSync(filePath, "utf8").match(/^name:\s*["']?([^"'\n]+)/m);
  return match?.[1]?.trim().toLowerCase() ?? "";
}

function skillKeyForSlug(slug: string) {
  const wanted = slug.trim().toLowerCase();
  if (!wanted) return "";
  for (const key of listSkillKeys()) {
    if (skillSlug(key) === wanted) return key;
  }
  const compact = wanted.replaceAll("-", "_").toUpperCase();
  return (
    listSkillKeys().find(
      (key) => key === compact || key.endsWith(`_${compact}`),
    ) ?? ""
  );
}

const HOST_SKILL_FOOTER = /\n+Brand skills you can call by name:[\s\S]*$/i;

function skillRules(body: string) {
  return body.replace(HOST_SKILL_FOOTER, "").trim();
}

function existingFile(candidate: string) {
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  const dir = path.dirname(candidate);
  if (!fs.existsSync(dir)) return "";
  const base = path.basename(candidate).toLowerCase();
  const match = fs.readdirSync(dir).find((name) => name.toLowerCase() === base);
  if (!match) return "";
  const full = path.join(dir, match);
  return fs.statSync(full).isFile() ? full : "";
}

function pluginFiles(pluginRoot: string) {
  const files: string[] = [];
  const walk = (dir: string) => {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (TEXT_DOCUMENT.test(entry.name)) files.push(full);
    }
  };
  walk(pluginRoot);
  return files;
}

function findCitedPluginFile(pluginRoot: string, skillRoot: string, relative: string) {
  const tail = relative
    .replaceAll("\\", "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/")
    .toLowerCase();
  if (!tail) return "";
  const token = path.basename(skillRoot).split("-")[0]?.toLowerCase() ?? "";
  const hits = pluginFiles(pluginRoot).filter((file) =>
    path.relative(pluginRoot, file).split(path.sep).join("/").toLowerCase().endsWith(tail),
  );
  const rank = (file: string) => {
    const rel = path.relative(pluginRoot, file).split(path.sep).join("/").toLowerCase();
    const studio =
      token && (rel.startsWith(`${token}-studio/`) || rel.startsWith(`${token}-studio(`))
        ? 0
        : /-studio(?:\(\d+\))?\//.test(rel)
          ? 1
          : 2;
    return studio * 10 + (/\(\d+\)/.test(rel) ? 1 : 0);
  };
  hits.sort((left, right) => rank(left) - rank(right) || left.length - right.length);
  return hits[0] ?? "";
}

function resolveFromSkillDir(rootDir: string, relative: string) {
  const root = path.resolve(rootDir);
  const pluginRoot = path.resolve(path.dirname(root));
  const parts = relative
    .replaceAll("\\", "/")
    .split("/")
    .filter((part) => part && part !== ".");
  if (parts.length === 0 || parts.some((part) => part !== ".." && part.startsWith("."))) {
    return "";
  }
  const boundary = `${pluginRoot}${path.sep}`;
  const inside = parts.filter((part) => part !== "..");
  const candidates = [path.resolve(root, ...parts)];
  if (inside.length > 0) {
    candidates.push(path.resolve(pluginRoot, ...inside), path.resolve(root, ...inside));
  }
  for (const candidate of candidates) {
    if (candidate !== pluginRoot && !candidate.startsWith(boundary)) continue;
    const found = existingFile(candidate);
    if (found) return found;
  }
  return findCitedPluginFile(pluginRoot, root, relative);
}

function resolveInsideSkill(agentKey: string, relative: string) {
  return resolveFromSkillDir(skillDir(agentKey), relative);
}

function isSkillDocument(file: string) {
  const normalized = file.replaceAll("\\", "/");
  return /(?:^|\/)skill\.md$/i.test(normalized);
}

function fitSkillPackage(intake: string, knowledge: string) {
  const limit = skillPackageChars();
  const intakeText = intake.trim().slice(0, limit).trim();
  const room = limit - intakeText.length;
  const knowledgeText = room > 0 ? knowledge.trim().slice(0, room).trim() : "";
  return { intake: intakeText, knowledge: knowledgeText };
}

function readPackagedKnowledge(agentKey: string) {
  const root = skillDir(agentKey);
  const seen = new Set<string>();
  const notes: Array<{ file: string; content: string }> = [];
  const push = (file: string, content: string) => {
    const key = file.replaceAll("\\", "/");
    if (!content || seen.has(key)) return;
    seen.add(key);
    notes.push({ file: key, content });
  };

  for (const relative of walkSkillFiles(agentKey)) {
    const normalized = relative.replaceAll("\\", "/");
    if (normalized.toLowerCase() === "skill.md" || normalized.split("/").includes("..")) {
      continue;
    }
    const content = documentText(path.join(root, relative));
    if (content) push(relative, content);
  }

  const bodyPath = path.join(root, "skill.md");
  const body = fs.existsSync(bodyPath) ? fs.readFileSync(bodyPath, "utf8") : "";
  const seenSkills = new Set<string>([path.resolve(root)]);
  const absorb = (skillRoot: string, cited: string, depth: number) => {
    const slug = linkedSkillSlug(cited);
    const linkedKey = slug ? skillKeyForSlug(slug) : "";
    const linkedRoot = linkedKey ? skillDir(linkedKey) : "";
    const filePath =
      resolveFromSkillDir(skillRoot, cited) ||
      (linkedRoot ? existingFile(path.join(linkedRoot, "skill.md")) : "");
    if (!filePath) return;
    const content = documentText(filePath);
    if (!content) return;
    const skillFile = /skill\.md$/i.test(path.basename(filePath));
    const labelRoot = skillFile ? path.dirname(filePath) : skillRoot;
    push(path.relative(root, filePath), skillFile ? skillRules(content) : content);
    if (!skillFile || depth >= 1 || seenSkills.has(path.resolve(labelRoot))) return;
    seenSkills.add(path.resolve(labelRoot));
    for (const nested of citedPaths(skillRules(content))) {
      if (linkedSkillSlug(nested)) {
        absorb(labelRoot, nested, depth + 1);
        continue;
      }
      const nestedPath = resolveFromSkillDir(labelRoot, nested);
      const nestedContent = nestedPath ? documentText(nestedPath) : "";
      if (!nestedPath || !nestedContent) continue;
      push(path.relative(root, nestedPath), nestedContent);
    }
  };
  const rules = skillRules(body);
  for (const cited of citedPaths(rules)) absorb(root, cited, 0);
  for (const slug of explicitSkillLoads(rules)) {
    const linkedKey = skillKeyForSlug(slug);
    const linkedRoot = linkedKey ? skillDir(linkedKey) : "";
    if (!linkedRoot || !fs.existsSync(path.join(linkedRoot, "skill.md"))) continue;
    absorb(linkedRoot, "skill.md", 0);
  }

  const promptNotes: Array<{ file: string; content: string; intake: boolean }> = [];
  for (const note of notes) {
    const intake = !isSkillDocument(note.file);
    const text = (intake ? extractIntakeSections(note.content) : skillRules(note.content)).trim();
    if (!text) continue;
    promptNotes.push({ file: note.file, content: text, intake });
  }
  promptNotes.sort(
    (left, right) =>
      Number(right.intake) - Number(left.intake) || left.file.localeCompare(right.file),
  );
  if (promptNotes.length === 0) return { block: "", count: 0 };
  const kept: Array<{ file: string; content: string }> = [];
  let used = 0;
  const packageChars = skillPackageChars();
  for (const note of promptNotes) {
    if (used >= packageChars) break;
    const room = packageChars - used;
    const content =
      note.content.length > room ? note.content.slice(0, room).trim() : note.content;
    if (!content) continue;
    kept.push({ file: note.file, content });
    used += content.length;
  }
  if (kept.length === 0) return { block: "", count: 0 };
  return {
    count: kept.length,
    block: `\n\nSkill package. These documents belong to this skill. Read every loaded document, including linked skills and source files. Follow the required intake in those documents, including audience, product, and format, when this chat has not answered it.\n${kept
      .map((note) => `## ${note.file}\n${note.content}`)
      .join("\n\n")}`,
  };
}

function imageRosterLine(label: string, names: string[]) {
  return names.length > 0 ? `${label}: ${names.map((name) => `@${name}`).join(", ")}` : "";
}

function pluginSkillDirs(agentKey: string) {
  const root = skillDir(assertVipSkillKey(agentKey));
  if (!fs.existsSync(root)) return [];
  const pluginRoot = path.dirname(root);
  const container = path.basename(path.dirname(pluginRoot));
  if (container !== "plugins" && container !== "skills") return [root];
  const dirs = fs
    .readdirSync(pluginRoot)
    .map((name) => path.join(pluginRoot, name))
    .filter((dir) => fs.existsSync(path.join(dir, "skill.md")));
  const rank = (dir: string) =>
    /knowledge/i.test(path.basename(dir)) ? 0 : dir === root ? 1 : 2;
  return dirs.sort((left, right) => rank(left) - rank(right) || left.localeCompare(right));
}

function filesInDir(dir: string) {
  const files: string[] = [];
  walkDirectory(dir, "", files);
  return files;
}

function fontNamesInDir(dir: string) {
  const names: string[] = [];
  for (const root of [path.join(dir, "assets", "fonts"), path.join(dir, "fonts")]) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root)) {
      if (entry.startsWith(".")) continue;
      const full = path.join(root, entry);
      if (fs.statSync(full).isDirectory()) {
        if (!names.includes(entry)) names.push(entry);
        continue;
      }
      const extension = path.extname(entry);
      const name = extension ? path.basename(entry, extension) : entry;
      if (name && !names.includes(name)) names.push(name);
    }
  }
  return names;
}

function productChoiceNames(names: string[]) {
  const prefix = sharedNamePrefix(names);
  const choices: string[] = [];
  for (const name of names) {
    const tokens = familyTokens(name, prefix);
    const label = tokens[0] || name;
    if (choices.some((item) => item.toLowerCase() === label.toLowerCase())) continue;
    choices.push(label);
  }
  return choices;
}

function isPersianFont(name: string) {
  return /dubai|vazir|iran|persian|farsi|nastaliq/i.test(name);
}

export function generationFontLine(
  agentKey: string,
  artworkLanguage?: "fa" | "en",
) {
  let names: string[] = [];
  try {
    names = pluginSkillDirs(agentKey).flatMap((dir) => fontNamesInDir(dir));
  } catch {
    return "";
  }
  const unique = [...new Set(names)];
  if (unique.length === 0) return "";
  const selected =
    artworkLanguage === "fa"
      ? unique.filter(isPersianFont)
      : artworkLanguage === "en"
        ? unique.filter((name) => !isPersianFont(name))
        : unique;
  const used = selected.length > 0 ? selected : unique;
  const files = `Text uses these skill font files: ${used.map((name) => `@${name}`).join(", ")}. Match the letter color, weight, and size to the supplied type reference. Do not force bold when that reference is light.`;
  if (artworkLanguage === "en") {
    return `${files} On-image text is English. Chat language does not choose these letters. Do not paint Persian. Do not use a Persian font.`;
  }
  if (artworkLanguage === "fa") {
    return `${files} On-image text is Persian. Chat language does not choose these letters. Do not paint English sentences. Do not use a Latin font for the panel text.`;
  }
  return `${files} Use the font that matches the language of the text. Do not invent a different typeface.`;
}

export function vipSkillPackageFeed(agentKey: string) {
  const grouped = new Map<string, string[]>();
  const seen = new Set<string>();
  const pushFile = (relative: string) => {
    const extension = path.extname(relative).toLowerCase();
    if (!ROSTER_EXTENSIONS.has(extension)) return;
    const name = path.basename(relative, extension);
    const described = vipAssetDescriptor(relative);
    const nameKey = name.trim().toLowerCase();
    const key = `${described.label === "Product sizes" ? "size:" : ""}${nameKey}`;
    if (!nameKey || seen.has(key)) return;
    seen.add(key);
    const { label } = vipAssetDescriptor(relative);
    const names = grouped.get(label) ?? [];
    names.push(name);
    grouped.set(label, names);
  };
  const dirs = pluginSkillDirs(agentKey);
  const knowledgeDirs = dirs.filter((dir) => /knowledge/i.test(path.basename(dir)));
  const productSourceDirs = knowledgeDirs.length > 0 ? knowledgeDirs : dirs;
  for (const dir of dirs) {
    const allowProducts = productSourceDirs.includes(dir);
    for (const relative of filesInDir(dir)) {
      const { label } = vipAssetDescriptor(relative);
      if (label === "Products" && !allowProducts) continue;
      pushFile(relative);
    }
  }
  for (const relative of walkSkillFiles(agentKey)) {
    if (!relative.split("/").includes("..")) continue;
    const { label } = vipAssetDescriptor(relative);
    if (label === "Products" && knowledgeDirs.length > 0) continue;
    pushFile(relative);
  }
  const fonts = [...new Set(dirs.flatMap((dir) => fontNamesInDir(dir)))];
  if (fonts.length > 0) grouped.set("Fonts", fonts);
  const productFiles = grouped.get("Products") ?? [];
  if (productFiles.length > 0) {
    grouped.set("Products", productChoiceNames(productFiles));
    grouped.set("Product files", productFiles);
  }
  const labelOrder = [
    "Characters",
    "Icons",
    "Patterns",
    "Panel curves",
    "Product sizes",
    "Products",
    "Product files",
    "Packaging",
    "Brand",
    "Logo",
    "Backgrounds",
    "Moods",
    "Fonts",
    "Sizes",
    "Media types",
    "References",
    "Images",
  ];
  for (const kind of ["size", "media"] as const) {
    const folder =
      kind === "size"
        ? /(^|\/)(product-sizes?|sizes?|dimensions?)(\/|$)/i
        : /(^|\/)media-types?(\/|$)/i;
    const label = kind === "size" ? "Sizes" : "Media types";
    const names = [
      ...new Set(
        [
          ...dirs.flatMap((dir) => filesInDir(dir)),
          ...walkSkillFiles(agentKey),
        ].flatMap((relative) => {
          if (!folder.test(relative)) return [];
          const extension = path.extname(relative).toLowerCase();
          if (!ROSTER_EXTENSIONS.has(extension)) return [];
          return [path.basename(relative, extension)];
        }),
      ),
    ];
    if (names.length >= 2 && !(kind === "size" && grouped.has("Product sizes"))) {
      grouped.set(label, names);
    }
  }
  const lines = [...grouped.entries()]
    .sort((left, right) => {
      const leftIndex = labelOrder.indexOf(left[0]);
      const rightIndex = labelOrder.indexOf(right[0]);
      return (leftIndex === -1 ? labelOrder.length : leftIndex) -
        (rightIndex === -1 ? labelOrder.length : rightIndex);
    })
    .map(([label, names]) => imageRosterLine(label, names));
  if (lines.length === 0) return "";
  return [
    "Visual files shipped with this skill. Read icons, fonts, characters, brand, backgrounds, patterns, knowledge assets/references boards, canonical translucent text-panel references, product-size references, and products from the skill package. Use product photographs only from knowledge/assets/products. Do not use brand-creative product photos or nested external-skills product copies when knowledge products exist. For posters, always use the translucent organic text-panel halo from panels/canonical and the type-and-logo-scale board in assets/references behind the copy. Whenever a product is generated, send that product's panel curve from panels/shape-templates and make the text panel follow that exact curve. Product shape panels under panels/product are on request only. Whenever a product is generated, read the product-size files and send them as product size samples. Only the size of the product in those samples matters. Add icons, logos, product shape panels, backgrounds, or other elements only when the user asks for them. Copy a tag into the generation prompt when that file is used. These files are part of the skill package, not Brand Brain.",
    ...lines,
  ].join("\n");
}

export function listVipSkillDocuments(agentKey: string) {
  return walkSkillFiles(agentKey).filter((relative) => {
    if (relative.toLowerCase() === "skill.md") return false;
    return /\.(md|txt)$/i.test(relative);
  });
}

export function listVipSkillMentionNames(agentKey: string) {
  return walkSkillFiles(agentKey).flatMap((relative) => {
    const extension = path.extname(relative).toLowerCase();
    if (!ROSTER_EXTENSIONS.has(extension)) return [];
    return [path.basename(relative, extension)];
  });
}

const GENERIC_ASSET_TOKENS = new Set([
  "front",
  "back",
  "side",
  "left",
  "right",
  "pack",
  "product",
  "products",
  "image",
  "images",
  "ref",
  "reference",
  "references",
  "asset",
  "assets",
  "photo",
  "label",
  "icon",
  "icons",
  "logo",
  "logos",
  "panel",
  "panels",
  "pattern",
  "patterns",
  "background",
  "backgrounds",
  "font",
  "fonts",
  "brand",
  "shape",
  "shapes",
  "canonical",
  "mood",
]);

function promptContainsTerm(prompt: string, term: string) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9_])@?${escaped}(?=$|[^A-Za-z0-9_])`, "i").test(
    prompt,
  );
}

function nameTokens(name: string) {
  return name
    .toLowerCase()
    .split(/[^a-z0-9\u0600-\u06ff]+/u)
    .filter(
      (token) =>
        token.length >= 3 &&
        !GENERIC_ASSET_TOKENS.has(token) &&
        !/^\d+$/.test(token),
    );
}

function sharedNamePrefix(names: string[]) {
  const counts = new Map<string, number>();
  for (const name of names) {
    const first = nameTokens(name)[0];
    if (!first) continue;
    counts.set(first, (counts.get(first) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [token, count] of counts) {
    if (count > bestCount) {
      best = token;
      bestCount = count;
    }
  }
  if (bestCount >= 2 && bestCount >= Math.ceil(names.length * 0.6)) return best;
  return "";
}

function familyTokens(name: string, prefix: string) {
  return nameTokens(name).filter((token) => token !== prefix);
}

function assetPath(asset: SkillProjectAsset) {
  return asset.filePath.replaceAll("\\", "/");
}

function inFolder(asset: SkillProjectAsset, folder: RegExp) {
  return folder.test(assetPath(asset));
}

function isIconAsset(asset: SkillProjectAsset) {
  return inFolder(asset, /(^|\/)icons?(\/|$)/i);
}

function isBrandAsset(asset: SkillProjectAsset) {
  return (
    !isIconAsset(asset) &&
    (inFolder(asset, /(^|\/)(brand|logos?)(\/|$)/i) || asset.kind === "logo")
  );
}

function isBackgroundAsset(asset: SkillProjectAsset) {
  return inFolder(asset, /(^|\/)backgrounds?(\/|$)/i);
}

function isProductSizeAsset(asset: SkillProjectAsset) {
  return inFolder(asset, /(^|\/)product-sizes?(\/|$)/i);
}

function isAssetsReferenceAsset(asset: SkillProjectAsset) {
  // Knowledge `assets/references` style boards (not panel-references / object-references).
  return (
    inFolder(asset, /(^|\/)references?(\/|$)/i) &&
    !inFolder(
      asset,
      /(^|\/)(panel-references?|object-references?|visual-references?|product-sizes?)(\/|$)/i,
    )
  );
}

function isCanonicalTextPanelAsset(asset: SkillProjectAsset) {
  // Colourless translucent text-panel halo: panels/canonical or panel-references.
  return (
    /canonical[-_]?panel/i.test(asset.name) ||
    inFolder(asset, /(^|\/)panels?\/canonical(\/|$)/i) ||
    inFolder(asset, /(^|\/)panel-references?(\/|$)/i)
  );
}

function isPanelShapeTemplate(asset: SkillProjectAsset) {
  return (
    /\/shape-templates?\//i.test(assetPath(asset)) ||
    /panel-shape/i.test(asset.name)
  );
}

function isProductShapePanelAsset(asset: SkillProjectAsset) {
  if (isPanelShapeTemplate(asset)) return false;
  return (
    inFolder(asset, /(^|\/)panels?\/product(\/|$)/i) ||
    (/(?:^|[^a-z0-9])panels?(?:[^a-z0-9]|$)/i.test(asset.name) &&
      !isCanonicalTextPanelAsset(asset) &&
      !isAssetsReferenceAsset(asset))
  );
}

function isPatternAsset(asset: SkillProjectAsset) {
  return (
    asset.kind === "pattern" ||
    isAssetsReferenceAsset(asset) ||
    isCanonicalTextPanelAsset(asset) ||
    inFolder(
      asset,
      /(^|\/)(patterns?|panels?|panel-references?|object-references?|visual-references?)(\/|$)/i,
    )
  );
}

function sharesProduct(left: string, right: string, prefix: string) {
  const tokens = familyTokens(left, prefix);
  const other = new Set(familyTokens(right, prefix));
  return tokens.some((token) => other.has(token));
}

function mentionsMood(text: string) {
  return /\bmoods?\b|مود|حال\s*و\s*هوا/iu.test(text);
}

function isRearProductView(asset: SkillProjectAsset) {
  return /(?:^|[^a-z0-9])backs?(?:[^a-z0-9]|$)/i.test(asset.name);
}

function isProductViewName(name: string) {
  return /(?:^|[^a-z0-9])(front|back|angle|side)(?:[^a-z0-9]|$)/i.test(name);
}

function isExactFamilyProductName(name: string) {
  const family = nameTokens(name)[0];
  if (!family) return false;
  const compact = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/gu, "");
  return compact === family;
}

function preferProductViews(assets: SkillProjectAsset[]) {
  const familiesWithView = new Set(
    assets.flatMap((asset) => {
      if (asset.kind !== "product" || !isProductViewName(asset.name)) return [];
      const family = nameTokens(asset.name)[0];
      return family ? [family] : [];
    }),
  );
  if (familiesWithView.size === 0) return assets;
  return assets.filter((asset) => {
    if (asset.kind !== "product" || !isExactFamilyProductName(asset.name)) {
      return true;
    }
    const family = nameTokens(asset.name)[0];
    return !family || !familiesWithView.has(family);
  });
}

function asksForRearView(text: string) {
  return /(?:^|[^a-z0-9])backs?(?:[^a-z0-9]|$)|rear|پشت/iu.test(text);
}

function isMoodAsset(asset: SkillProjectAsset) {
  return inFolder(asset, /(^|\/)moods?(\/|$)/i);
}

function nameIsInText(text: string, name: string) {
  const tokens = nameTokens(name);
  if (tokens.length > 0) {
    return tokens.some((token) => promptContainsTerm(text, token));
  }
  const trimmed = name.trim();
  return trimmed.length >= 2 && promptContainsTerm(text, trimmed);
}

function assetIsNamed(text: string, asset: SkillProjectAsset) {
  if (asset.kind === "character") return textMentionsName(text, asset.name);
  return nameIsInText(text, asset.name);
}

const APPEARANCE_CHANGE =
  /makeup|make-up|lipstick|eyeshadow|mascara|blush|cosmetic|wardrobe|outfit|hairstyle|hair\s*color|glasses|hijab|آرایش|میکاپ|رژ|سایه|ریمل|رژگونه|عینک|حجاب|روسری|لباس|مدل مو|رنگ مو/iu;

const PEOPLE_IN_SCENE =
  /people|person|character|doctor|woman|man|face|دکتر|خانم|آقا|چهره|شخصیت|کاراکتر/iu;

export function appearanceChangeSentences(text: string) {
  const parts = text
    .split(/\n+|(?<=[.!?؟])\s+/u)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part.length <= 400 && APPEARANCE_CHANGE.test(part));
  return [...new Set(parts)];
}

function productIsNamed(prompt: string, asset: SkillProjectAsset) {
  if (asset.kind !== "product") return false;
  const filePath = asset.filePath.replaceAll("\\", "/").toLowerCase();
  if (filePath.includes("/packaging/")) return false;
  return nameIsInText(prompt, asset.name);
}

export const productFidelityLock =
  `${productPhotoLock} The product appearance is locked. Never change it. Show every product named in the scenario, each with the exact detail of its reference image. When the scenario names more than one product, show all of them and do not leave one out. When more than one named product appears, show every named product at the exact same visual size — do not enlarge one product and shrink another. Copy the product photograph. Do not redraw it and do not rebuild it from a panel, icon, or logo. Do not change any product detail: shape, texture, proportions, cap, closure, label, logo, typography, colors, materials, or packaging. Never restyle, retexture, overpaint, or decorate the product label with poster patterns, icons, brand marks, panel graphics, or type-and-logo-scale guidance. Those references are for scene/layout only, not for rewriting the product label. When product size samples are supplied, match only the size of the product in those samples. The hand is a size guide only. Do not copy the hand, person, scene, background, or product appearance from a product size sample. A requested blur, mockup, crop, or other presentation change applies around the product and leaves the product image unchanged.`;

export const markFidelityLock =
  "Copy every requested icon and brand mark from its reference image exactly. Paste each supplied icon or logo file into the scene at most once. Do not repeat, duplicate, tile, or stamp the same logo or icon across the image. Do not redraw, recolor, restyle, distort, simplify, or invent a new icon, logo, or brand mark. Keep shape, colors, proportions, and typography identical to the supplied file.";

export const logoOnceLock =
  "Show each logo or brand mark at most once. Do not repeat the same logo in multiple places in the image.";

export const textPanelFidelityLock =
  "Place the promotional copy inside the translucent organic text-panel halo from the supplied canonical panel and type-and-logo-scale reference images. Keep that panel frosted, colourless, irregular and freeform — not a rectangle, card, rounded box, or UI container. When a panel curve is supplied, follow the publication panel appearance: the silhouette, orientation, and proportions must match that curve. Scale it only to fit. Do not turn, mirror, or redraw it. Canonical panels guide translucency and layout only. Do not omit the panel halo behind the text. " +
  skillReferenceFidelity;

export function panelShapeLine(names: string[]) {
  const tags = names.map((name) => `@${name}`).join(", ");
  return `Panel curve: ${tags}. Follow the publication panel appearance. The text panel must use this exact curved silhouette, orientation, and proportions. Scale it only to fit the reserved area. Do not turn it, mirror it, or redraw the curve, and do not replace it with a rectangle, rounded box, pill, circle, or bubble.`;
}

/** True when `pattern` appears as a positive request, not under no/without/don't. */
function keywordRequested(text: string, pattern: RegExp) {
  const global = new RegExp(
    pattern.source,
    pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`,
  );
  for (const match of text.matchAll(global)) {
    const index = match.index ?? 0;
    const prefix = text.slice(Math.max(0, index - 48), index);
    if (
      /(?:^|[^\p{L}\p{N}_])(?:no|not|without|never|avoid|exclude|omit|don't|dont|do\s+not|no\s+extra|بدون|نه)(?:\s+[\p{L}\p{N}_&/-]+){0,5}\s*$/iu.test(
        prefix,
      )
    ) {
      continue;
    }
    return true;
  }
  return false;
}

function asksForIcons(text: string) {
  return keywordRequested(text, /\bicons?\b|آیکون|آیکن|ایکون/iu);
}

function asksForBrandMarks(text: string) {
  return keywordRequested(
    text,
    /\blogos?\b|\bbrand marks?\b|لوگو|نشان(?:\s*تجاری)?|برند\s*مارک/iu,
  );
}

function asksForPatterns(text: string) {
  return keywordRequested(text, /\bpatterns?\b|پترن|الگو/iu);
}

function asksForPanelsOrElements(text: string) {
  return (
    asksForPatterns(text) ||
    keywordRequested(
      text,
      /\bpanels?\b|\belements?\b|\bshapes?\b|پنل|المان|عناصر|شکل/iu,
    )
  );
}

function asksForTextPanelHalo(text: string) {
  return /\bhalo\b|\btext[\s-]*panel\b|\btranslucent\b|\breferences?\b|هاله|ریفرنس|رفرنس|پنل\s*نوشته|هاله\s*نوشته/iu.test(
    text,
  );
}

function asksForBackgrounds(text: string) {
  return /\bbackgrounds?\b|پس[\s\u200c-]*زمینه/iu.test(text);
}

function asksForProductSizeRefs(text: string) {
  return /\bproduct[\s-]*sizes?\b|\bscale\b|سایز\s*محصول|مقیاس|اندازه\s*واقعی/iu.test(
    text,
  );
}

export function productSizeSampleId(name: string) {
  const trimmed = name.trim();
  if (/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(trimmed) && /size/i.test(trimmed)) {
    return trimmed;
  }
  const compact = trimmed
    .replace(/[()]/g, " ")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  const withSize = /size/i.test(compact) ? compact : `${compact}-size`;
  const safe = withSize.replace(/^[^A-Za-z]+/, "").slice(0, 64);
  return safe || "product-size";
}

export function productSizeSampleLine(names: string[]) {
  const tags = names.map((name) => `@${name}`).join(", ");
  return `Product size samples: ${tags}. These samples are the scale side. Observe only the size of the product in these samples and match that scale before generating, editing, or making any new image. The hand is a size guide only. Do not copy the hand, person, scene, background, or product appearance from a product size sample.`;
}

export function productSizeSampleNames(
  stills: Array<{ id?: string; sample?: string }>,
) {
  return [
    ...new Set(
      stills.flatMap((still) =>
        still.id &&
        (still.sample === "product-size" || /product-size/i.test(still.id))
          ? [still.id]
          : [],
      ),
    ),
  ];
}

const TIME_OF_DAY = [
  { pattern: /(^|[^\u0600-\u06FF])صبح(?=$|[^\u0600-\u06FF])/u, label: "morning" },
  { pattern: /(^|[^\u0600-\u06FF])بعدازظهر(?=$|[^\u0600-\u06FF])/u, label: "afternoon" },
  { pattern: /(^|[^\u0600-\u06FF])عصر(?=$|[^\u0600-\u06FF])/u, label: "evening" },
  { pattern: /(^|[^\u0600-\u06FF])شب(?=$|[^\u0600-\u06FF])/u, label: "night" },
  { pattern: /\bmorning\b/i, label: "morning" },
  { pattern: /\bafternoon\b/i, label: "afternoon" },
  { pattern: /\bevening\b/i, label: "evening" },
  { pattern: /\bnight\b/i, label: "night" },
] as const;

/** Keep every product the scenario names. A single user choice does not drop the others. */
export function alignPromptToChosenProducts(
  prompt: string,
  userSelection: string,
  productNames: string[],
) {
  const names = [
    ...new Set(productNames.map((name) => name.trim()).filter((name) => name.length >= 2)),
  ];
  if (!prompt.trim() || names.length === 0 || !userSelection.trim()) return prompt;
  const namedInScenario = names.filter((name) => nameIsInText(prompt, name));
  if (namedInScenario.length > 1) return prompt.trim();
  const chosen = names.filter((name) => nameIsInText(userSelection, name));
  if (chosen.length === 0) return prompt;
  const chosenTokens = new Set(
    chosen.flatMap((name) => {
      const tokens = nameTokens(name);
      return tokens.length > 0 ? tokens : [name.toLowerCase()];
    }),
  );
  let next = prompt;
  for (const name of names) {
    const tokens = nameTokens(name);
    const family = tokens[0] ?? name.toLowerCase();
    if (chosenTokens.has(family)) continue;
    for (const token of tokens.length > 0 ? tokens : [name]) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      next = next.replace(
        new RegExp(`(^|[^A-Za-z0-9_])@?${escaped}(?=$|[^A-Za-z0-9_])`, "gi"),
        "$1",
      );
    }
  }
  next = next
    .replace(/\s{2,}/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/,\s*,+/g, ",")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+\./g, ".");
  if (chosen.length === 1) {
    next = next
      .replace(/\bexactly\s+(?:two|2|three|3|four|4)\s+products?\b/gi, "exactly one product")
      .replace(/\bboth\s+(?:at\s+the\s+exact\s+same\s+visual\s+size|products?)\b/gi, "the product")
      .replace(/\bshow\s+exactly\s+two\s+products?\s+only\b/gi, "show exactly one product only")
      .replace(/\b(?:two|2)\s+products?\s+only\b/gi, "one product only");
  }
  return next.replace(/\n{3,}/g, "\n\n").trim();
}

function asksForEveryProduct(text: string) {
  return /all products|every product|همه(?:ی)? محصولات|تمام محصولات/iu.test(text);
}

function userNamedProduct(userText: string, name: string) {
  if (textMentionsName(userText, name)) return true;
  const tokens = nameTokens(name);
  return tokens.length > 0 && tokens.every((token) => promptContainsTerm(userText, token));
}

/** Product names the user wrote. Skill replies that list the roster do not count. */
export function productsNamedByUser(userText: string, productNames: string[]) {
  const names = [
    ...new Set(productNames.map((name) => name.trim()).filter((name) => name.length >= 2)),
  ];
  if (asksForEveryProduct(userText)) return names;
  return names.filter((name) => userNamedProduct(userText, name));
}

/** Drop character files the user did not name. No selection means no characters. */
export function keepRequestedCharacterStills<T extends { id?: string; role?: string }>(
  stills: T[],
  userSelection: string,
) {
  const characterIds = stills.flatMap((still) =>
    still.role === "character" && still.id?.trim() ? [still.id.trim()] : [],
  );
  if (characterIds.length === 0) return stills;
  const chosen = characterIds.filter((name) => textMentionsName(userSelection, name));
  if (chosen.length === 0) return stills.filter((still) => still.role !== "character");
  if (chosen.length === characterIds.length) return stills;
  const keep = new Set(chosen.map((name) => name.toLowerCase()));
  return stills.filter(
    (still) =>
      still.role !== "character" ||
      (still.id != null && keep.has(still.id.trim().toLowerCase())),
  );
}

const VIDEO_LAYOUT_REFERENCE =
  /panel-shape|type-and-logo|logo-scale|tags-board|canonical-panel/i;

function isVideoSizeSample(id: string) {
  return /product-size|(?:^|[^a-z0-9])size(?:[^a-z0-9]|$)/i.test(id);
}

/**
 * A video follows the first references. The product photographs go first.
 * Size crops and panel shapes stay out of that lead so the model does not
 * invent a pack from them.
 */
export function orderVideoReferenceStills<T extends { id?: string; role?: string }>(
  stills: T[],
) {
  const products: T[] = [];
  const characters: T[] = [];
  const sizes: T[] = [];
  const rest: T[] = [];
  for (const still of stills) {
    const id = still.id ?? "";
    if (VIDEO_LAYOUT_REFERENCE.test(id)) continue;
    if (still.role === "product" && !isVideoSizeSample(id)) {
      products.push(still);
      continue;
    }
    if (still.role === "character") {
      characters.push(still);
      continue;
    }
    if (isVideoSizeSample(id)) {
      sizes.push(still);
      continue;
    }
    rest.push(still);
  }
  return [...products, ...characters, ...sizes, ...rest];
}

/** Drop product files the user did not name. Other reference roles stay. */
export function keepRequestedProductStills<T extends { id?: string; role?: string }>(
  stills: T[],
  userSelection: string,
) {
  const productIds = stills.flatMap((still) =>
    still.role === "product" && still.id?.trim() ? [still.id.trim()] : [],
  );
  const chosen = productsNamedByUser(userSelection, productIds);
  if (chosen.length === 0 || chosen.length === productIds.length) return stills;
  const keep = new Set(chosen.map((name) => name.toLowerCase()));
  return stills.filter(
    (still) =>
      still.role !== "product" ||
      (still.id != null && keep.has(still.id.trim().toLowerCase())),
  );
}

function keepRequestedProductAssets(
  assets: SkillProjectAsset[],
  userSelection: string,
) {
  const names = assets.flatMap((asset) =>
    asset.kind === "product" ? [asset.name] : [],
  );
  const chosen = productsNamedByUser(userSelection, names);
  if (chosen.length === 0 || chosen.length === names.length) return assets;
  const keep = new Set(chosen.map((name) => name.toLowerCase()));
  return assets.filter(
    (asset) => asset.kind !== "product" || keep.has(asset.name.toLowerCase()),
  );
}

/** Tell the model to stay on the products the user actually named. */
export function requestedProductInstruction(userText: string, productNames: string[]) {
  const names = [
    ...new Set(productNames.map((name) => name.trim()).filter((name) => name.length >= 2)),
  ];
  const chosen = productsNamedByUser(userText, names);
  if (chosen.length === 0 || chosen.length === names.length) return "";
  const others = names.filter(
    (name) => !chosen.some((picked) => picked.toLowerCase() === name.toLowerCase()),
  );
  if (others.length === 0) return "";
  return `The user asked only for ${chosen.join(", ")}. This generation must contain only ${chosen.join(", ")}. Do not show, mention, composite, compare, or write ${others.join(", ")}. No other pack, bottle, box, or tube.`;
}

/** Remove products the user did not name from a finished reply. */
export function limitAnswerToRequestedProducts(
  answer: string,
  userText: string,
  productNames: string[],
) {
  const names = [
    ...new Set(productNames.map((name) => name.trim()).filter((name) => name.length >= 2)),
  ];
  const chosen = productsNamedByUser(userText, names);
  if (!answer.trim() || chosen.length === 0 || chosen.length === names.length) return answer;
  const others = names.filter(
    (name) => !chosen.some((picked) => picked.toLowerCase() === name.toLowerCase()),
  );
  if (others.length === 0) return answer;
  const mentions = (text: string, list: string[]) =>
    list.some((name) => userNamedProduct(text, name));
  const lines = answer.split("\n").flatMap((line) => {
    if (!line.trim() || !mentions(line, others)) return [line];
    if (mentions(line, chosen)) {
      return [alignPromptToChosenProducts(line, userText, names)];
    }
    return [];
  });
  const next = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return next || answer;
}

export function chosenGenerationLock(
  userSelection: string,
  stills: Array<{ id?: string; role?: string; sample?: string }>,
  requestText = "",
) {
  const lines: string[] = [];
  const namingText = `${userSelection}\n${requestText}`;
  const chosen = (role: string) =>
    [
      ...new Set(
        stills.flatMap((still) => {
          if (still.role !== role || !still.id) return [];
          const named =
            role === "character"
              ? textMentionsName(userSelection, still.id)
              : nameIsInText(namingText, still.id);
          return named ? [still.id] : [];
        }),
      ),
    ];
  const characters = chosen("character");
  const products = chosen("product");
  if (characters.length > 0) {
    lines.push(
      `Include only these characters: ${characters.map((name) => `@${name}`).join(", ")}. Do not include any other registered character.`,
    );
    const photos = characters.map((name) =>
      name.toLowerCase() === "dr" ? "@dr from assets/characters/dr.png" : `@${name}`,
    );
    lines.push(
      `Keep ${photos.join(", ")} identical to the supplied character reference photo. Apply requested appearance changes on that photo. Do not replace the person. Every other person is a different individual; do not repeat a face.`,
    );
    const changes = appearanceChangeSentences(requestText || userSelection);
    if (changes.length > 0) {
      lines.push(
        `Appearance changes to apply on the character photo: ${changes.join("; ")}.`,
      );
    }
  } else {
    lines.push(
      "The user did not name or choose a character. Do not include any registered character and do not mix in different characters from the roster.",
    );
    if (PEOPLE_IN_SCENE.test(namingText)) {
      lines.push(
        "Every person is a different individual. Do not repeat a face or reuse the same casting description.",
      );
    }
  }
  const icons = [
    ...new Set(
      stills.flatMap((still) =>
        still.id && /icon/i.test(still.id) ? [still.id] : [],
      ),
    ),
  ];
  const brandMarks = [
    ...new Set(
      stills.flatMap((still) =>
        still.role === "logo" && still.id && !/icon/i.test(still.id)
          ? [still.id]
          : [],
      ),
    ),
  ];
  if (products.length > 0) {
    lines.push(
      products.length === 1
        ? `Include only these products: @${products[0]}. Show exactly one product. Do not include any other product, pack, bottle, box, or tube.`
        : `Include only these products: ${products.map((name) => `@${name}`).join(", ")}. Show every one of these products in the image, not only one of them. Do not include any other product, pack, bottle, box, or tube.`,
    );
    lines.push(productFidelityLock);
    if (products.length > 1) {
      lines.push(
        `These products must share one matched scale in the frame: ${products.map((name) => `@${name}`).join(", ")}. Keep every product the exact same visual size.`,
      );
    }
  }
  const sizeSamples = productSizeSampleNames(stills);
  if (sizeSamples.length > 0) {
    lines.push(productSizeSampleLine(sizeSamples));
  }
  const panelCurves = [
    ...new Set(
      stills.flatMap((still) =>
        still.id && /panel-shape/i.test(still.id) ? [still.id] : [],
      ),
    ),
  ];
  if (panelCurves.length > 0) lines.push(panelShapeLine(panelCurves));
  const textPanelRefs = [
    ...new Set(
      stills.flatMap((still) => {
        if (!still.id) return [];
        const id = still.id.toLowerCase();
        if (
          id.includes("canonical-panel") ||
          id.includes("type-and-logo-scale")
        ) {
          return [still.id];
        }
        return [];
      }),
    ),
  ];
  if (
    textPanelRefs.length > 0 ||
    asksForTextPanelHalo(namingText) ||
    products.length > 0
  ) {
    lines.push(textPanelFidelityLock);
  }
  const requestIcons = asksForIcons(namingText);
  const requestMarks = asksForBrandMarks(namingText);
  const requestPatterns = asksForPatterns(namingText);
  if (requestIcons && icons.length > 0) {
    lines.push(
      `Use these exact product icons with the matching products: ${icons.map((name) => `@${name}`).join(", ")}.`,
    );
  }
  if (requestMarks && brandMarks.length > 0) {
    lines.push(
      `Use these exact brand marks: ${brandMarks.map((name) => `@${name}`).join(", ")}.`,
    );
  }
  if ((requestIcons && icons.length > 0) || (requestMarks && brandMarks.length > 0)) {
    lines.push(markFidelityLock);
  }
  if (products.length > 0 || icons.length > 0 || brandMarks.length > 0) {
    lines.push(logoOnceLock);
  }
  if (!requestIcons || !requestMarks || !requestPatterns) {
    const withheld: string[] = [];
    if (!requestIcons) withheld.push("icons");
    if (!requestMarks) withheld.push("logos");
    if (!requestPatterns) withheld.push("patterns");
    lines.push(
      `Do not add ${withheld.join(", ")} into the artwork unless the user asked for them. Keep those files available as references, and only render the ones the user requested for the chosen products.`,
    );
  }
  const times: string[] = [];
  for (const time of TIME_OF_DAY) {
    if (!time.pattern.test(userSelection) || times.includes(time.label)) continue;
    times.push(time.label);
  }
  if (times.length > 0) {
    lines.push(
      `Time of day: ${times.join(", ")}. Do not depict a different time of day.`,
    );
  }
  return lines.join("\n");
}

/** Leave headroom for `[ImageN]` tags added just before the Higgsfield call. */
export const GENERATION_PROMPT_SOFT_BUDGET = 4600;

function generationLockLinePriority(line: string) {
  if (line === productFidelityLock || line.startsWith("PRODUCT PHOTO LOCK:")) return 0;
  if (/^Include only these (?:characters|products):/i.test(line)) return 0;
  if (/^The user asked only for /i.test(line)) return 0;
  if (/^Appearance changes/i.test(line) || /^Time of day:/i.test(line)) return 1;
  if (/^Product size samples:/i.test(line)) return 1;
  if (/^Keep .+ identical to the supplied character/i.test(line)) return 2;
  if (/^These products must share one matched scale/i.test(line)) return 2;
  if (/^Panel curve:/i.test(line)) return 2;
  if (/^Use these exact (?:product icons|brand marks)/i.test(line)) return 2;
  if (line === logoOnceLock || /^Do not add /i.test(line)) return 3;
  if (line === textPanelFidelityLock) return 4;
  if (line === markFidelityLock) return 5;
  return 4;
}

function fitTextToBudget(text: string, budget: number) {
  const value = text.trim();
  if (value.length <= budget) return value;
  if (budget <= 0) return "";
  let cut = value.slice(0, budget);
  const minKeep = Math.floor(budget * 0.6);
  const newline = cut.lastIndexOf("\n");
  if (newline >= minKeep) return cut.slice(0, newline).trim();
  const sentence = Math.max(
    cut.lastIndexOf(". "),
    cut.lastIndexOf("! "),
    cut.lastIndexOf("? "),
  );
  if (sentence >= minKeep) return cut.slice(0, sentence + 1).trim();
  return cut.trim();
}

function fitGenerationLock(lock: string, budget: number) {
  const lines = lock
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0 || budget <= 0) return "";
  let current = lines.join("\n");
  if (current.length <= budget) return current;

  const dropOrder = lines
    .map((line, index) => ({
      index,
      priority: generationLockLinePriority(line),
      length: line.length,
    }))
    .sort((a, b) => b.priority - a.priority || b.length - a.length);

  const omitted = new Set<number>();
  for (const item of dropOrder) {
    if (current.length <= budget) break;
    if (item.priority <= 1) continue;
    omitted.add(item.index);
    current = lines.filter((_, index) => !omitted.has(index)).join("\n");
  }
  if (current.length <= budget) return current;

  const essential = lines.filter(
    (line) => generationLockLinePriority(line) <= 2,
  );
  return fitTextToBudget(essential.join("\n"), budget);
}

/** Join the scene brief + lock + font line without exceeding the soft prompt budget. */
export function assembleGenerationPrompt({
  presented,
  lock,
  fontLine = "",
  budget = GENERATION_PROMPT_SOFT_BUDGET,
}: {
  presented: string;
  lock: string;
  fontLine?: string;
  budget?: number;
}) {
  const rule = productPhotoLock;
  const brief = presented.trim();
  const font = fontLine.trim();
  const lockLines = lock
    .split("\n")
    .map((line) => line.replace(productPhotoLock, "").trim())
    .filter(Boolean);
  const essential = fitGenerationLock(
    lockLines
      .filter((line) => generationLockLinePriority(line) <= 1)
      .join("\n"),
    budget,
  );
  const reserved =
    rule.length +
    (font ? font.length + 1 : 0) +
    (essential ? essential.length + 1 : 0) +
    1;
  const fittedBrief = fitTextToBudget(brief, Math.max(0, budget - reserved));
  const used =
    rule.length +
    fittedBrief.length +
    essential.length +
    font.length +
    3;
  const extras = fitGenerationLock(
    lockLines
      .filter((line) => generationLockLinePriority(line) > 1)
      .join("\n"),
    Math.max(0, budget - used),
  );
  return [rule, fittedBrief, essential, extras, font].filter(Boolean).join("\n");
}

function imageAssetsFromRoot(agentKey: string, root: string): SkillProjectAsset[] {
  const files: string[] = [];
  walkDirectory(root, "", files);
  return files.flatMap((relative) => {
    const extension = path.extname(relative).toLowerCase();
    const shapeTemplate =
      extension === ".svg" &&
      /\/shape-templates?\//i.test(relative.replaceAll("\\", "/"));
    const mimeType = shapeTemplate
      ? "image/png"
      : IMAGE_EXTENSIONS.get(extension);
    if (!mimeType) return [];
    const name = path.basename(relative, extension);
    const described = vipAssetDescriptor(relative);
    return [
      {
        projectKey: agentKey,
        kind: described.kind,
        name,
        fileName: path.basename(relative),
        filePath: path.join(root, relative),
        mimeType,
      },
    ];
  });
}

function pluginAssetRoots(agentKey: string) {
  try {
    return pluginSkillDirs(agentKey).flatMap((dir) => {
      const assets = path.join(dir, "assets");
      return fs.existsSync(assets) ? [assets] : [];
    });
  } catch {
    return [];
  }
}

export function isKnowledgeProductAsset(asset: SkillProjectAsset) {
  if (asset.kind !== "product") return false;
  const filePath = assetPath(asset).toLowerCase();
  if (filePath.includes("/packaging/")) return false;
  return /(?:^|\/)[^/]*knowledge[^/]*\/assets\/products?(?:\/|$)/i.test(filePath);
}

function isFallbackProductAsset(asset: SkillProjectAsset) {
  if (asset.kind !== "product") return false;
  const filePath = assetPath(asset).toLowerCase();
  if (filePath.includes("/packaging/")) return false;
  if (filePath.includes("/references/external-skills/")) return false;
  return /(?:^|\/)assets\/products?(?:\/|$)/i.test(filePath);
}

export function productAssetsForGeneration(assets: SkillProjectAsset[]) {
  const knowledge = assets.filter(isKnowledgeProductAsset);
  if (knowledge.length > 0) return knowledge;
  return assets.filter(isFallbackProductAsset);
}

function keepGenerationAsset(
  asset: SkillProjectAsset,
  allowedProducts: Set<string>,
) {
  if (asset.kind !== "product") return true;
  if (/\/packaging\//i.test(assetPath(asset))) return true;
  return allowedProducts.has(asset.filePath);
}

export function listVipSkillImageAssets(agentKey: string): SkillProjectAsset[] {
  const ownRoot = skillDir(agentKey);
  const own = fs.existsSync(ownRoot) ? imageAssetsFromRoot(agentKey, ownRoot) : [];
  const plugin = pluginAssetRoots(agentKey).flatMap((root) =>
    imageAssetsFromRoot(agentKey, root),
  );
  const all = dedupeSkillAssets([...plugin, ...own]);
  const allowedProducts = new Set(
    productAssetsForGeneration(all).map((asset) => asset.filePath),
  );
  return all.filter((asset) => keepGenerationAsset(asset, allowedProducts));
}

const STYLE_FOLDER =
  /(^|\/)(patterns?|panels?|panel-references?|product-sizes?|moodboards?|visual-references?|object-references?|references?)(\/|$)/i;

function dedupeSkillAssets(assets: SkillProjectAsset[]) {
  const seen = new Set<string>();
  const chosen: SkillProjectAsset[] = [];
  for (const asset of assets) {
    const name = asset.name.trim().toLowerCase();
    const kind = isProductSizeAsset(asset)
      ? "size:"
      : isPanelShapeTemplate(asset)
        ? "shape:"
        : isAssetsReferenceAsset(asset)
          ? "reference:"
          : "";
    const key = `${kind}${name}`;
    if (!name || seen.has(key)) continue;
    seen.add(key);
    chosen.push(asset);
  }
  return chosen;
}

export function ensureStyleReferences(
  chosen: SkillProjectAsset[],
  assets: SkillProjectAsset[],
  userSelection: string,
  editing = false,
) {
  const next = [...chosen];
  const seen = new Set(chosen.map((asset) => asset.filePath));
  const add = (asset: SkillProjectAsset, force = false) => {
    if (seen.has(asset.filePath)) return;
    if (!force && next.length >= 12) return;
    seen.add(asset.filePath);
    next.push(asset);
  };
  const chosenProducts = chosen.filter(
    (asset) => asset.kind === "product" && !/\/packaging\//i.test(assetPath(asset)),
  );
  const namedProducts = assets.filter(
    (asset) =>
      asset.kind === "product" &&
      !/\/packaging\//i.test(assetPath(asset)) &&
      productIsNamed(userSelection, asset),
  );
  const products = chosenProducts.length > 0 ? chosenProducts : namedProducts;
  const prefix = sharedNamePrefix(assets.map((asset) => asset.name));
  const matchesProduct = (asset: SkillProjectAsset) =>
    products.some((product) => sharesProduct(product.name, asset.name, prefix));
  const wantIcons = asksForIcons(userSelection);
  const wantMarks = asksForBrandMarks(userSelection);
  const wantPanels =
    asksForPanelsOrElements(userSelection) || asksForTextPanelHalo(userSelection);
  const wantBackgrounds = asksForBackgrounds(userSelection);
  const wantProductSize =
    (!editing && products.length > 0) || asksForProductSizeRefs(userSelection);
  const addProductSizes = () => {
    for (const asset of assets) {
      if (!isProductSizeAsset(asset)) continue;
      const sharesChosen = products.some((product) =>
        sharesProduct(product.name, asset.name, prefix),
      );
      const sharesAnother = assets.some(
        (product) =>
          product.kind === "product" &&
          !products.some((chosenProduct) => chosenProduct.filePath === product.filePath) &&
          sharesProduct(product.name, asset.name, prefix),
      );
      if (sharesChosen || products.length === 0 || !sharesAnother) add(asset, editing);
    }
  };
  if (editing) addProductSizes();
  const wantTextPanel = editing
    ? wantPanels || asksForTextPanelHalo(userSelection)
    : products.length > 0 || wantPanels || asksForTextPanelHalo(userSelection);
  if (products.length > 0 && !editing) {
    for (const asset of assets) {
      if (!isPanelShapeTemplate(asset)) continue;
      const sharesChosen = products.some((product) => {
        const productTokens = new Set(nameTokens(product.name));
        return nameTokens(asset.name).some((token) => productTokens.has(token));
      });
      if (sharesChosen) add(asset);
    }
  }
  if (wantProductSize) {
    for (const asset of assets) {
      if (!isProductSizeAsset(asset)) continue;
      const sharesChosen = products.some((product) =>
        sharesProduct(product.name, asset.name, prefix),
      );
      const sharesAnother = assets.some(
        (product) =>
          product.kind === "product" &&
          !products.some((chosenProduct) => chosenProduct.filePath === product.filePath) &&
          sharesProduct(product.name, asset.name, prefix),
      );
      if (sharesChosen || !sharesAnother) add(asset);
    }
  }
  if (products.length > 0) {
    if (wantIcons) {
      for (const asset of assets) {
        if (isIconAsset(asset) && matchesProduct(asset)) add(asset);
      }
    }
    if (wantMarks) {
      for (const asset of assets) {
        if (isBrandAsset(asset) && matchesProduct(asset)) add(asset);
      }
      for (const asset of assets) {
        if (
          isBrandAsset(asset) &&
          !isIconAsset(asset) &&
          assetIsNamed(userSelection, asset)
        ) {
          add(asset);
        }
      }
      if (
        !editing &&
        !next.some((asset) => isBrandAsset(asset) && !isIconAsset(asset))
      ) {
        const parentLogo = houseLogoAssets(
          assets,
          assets.filter((asset) => asset.kind === "product"),
        )[0];
        if (parentLogo) add(parentLogo);
      }
    }
    if (wantPanels) {
      for (const asset of assets) {
        if (
          isProductShapePanelAsset(asset) &&
          matchesProduct(asset)
        ) {
          add(asset);
        }
      }
    }
    if (wantBackgrounds) {
      for (const asset of assets) {
        if (isBackgroundAsset(asset) && matchesProduct(asset)) add(asset);
      }
    }
    if (mentionsMood(userSelection)) {
      const moods = assets.filter((asset) => isMoodAsset(asset));
      const named = moods.filter((asset) => assetIsNamed(userSelection, asset));
      for (const asset of (named.length > 0 ? named : moods).slice(0, 2)) {
        add(asset);
      }
    }
  }
  if (wantTextPanel) {
    // Default VIP translucent text-panel halo + type/logo scale board.
    for (const asset of assets) {
      if (isAssetsReferenceAsset(asset)) add(asset);
    }
    const canonical = assets
      .filter((asset) => isCanonicalTextPanelAsset(asset))
      .slice(0, 2);
    for (const asset of canonical) add(asset);
  }
  if (wantPanels) {
    const hasProductShape = next.some((asset) => isProductShapePanelAsset(asset));
    const style = assets.filter((asset) => isProductShapePanelAsset(asset));
    if (!hasProductShape) {
      const named = userSelection.trim()
        ? style.filter((asset) => assetIsNamed(userSelection, asset))
        : [];
      const panelPool = (
        named.length > 0
          ? named
          : products.length > 0
            ? style.filter((asset) => matchesProduct(asset))
            : style.filter(
                (asset) => !/\/panels?\/product\//i.test(assetPath(asset)),
              )
      ).slice(0, 3);
      for (const asset of panelPool) add(asset);
    }
  }
  if (asksForPatterns(userSelection)) {
    const patterns = assets.filter(
      (asset) =>
        !isProductSizeAsset(asset) &&
        (asset.kind === "pattern" ||
          /(^|\/)patterns?(\/|$)/i.test(assetPath(asset))),
    );
    const named = patterns.filter((asset) => assetIsNamed(userSelection, asset));
    const matched = patterns.filter((asset) => matchesProduct(asset));
    const pool =
      named.length > 0 ? named : matched.length > 0 ? matched : patterns;
    for (const asset of pool.slice(0, 3)) add(asset);
  }
  return editing ? next : pinBrandIdentity(next, assets);
}

/** Brand marks that are not icons and are not named after a product. */
function houseLogoAssets(assets: SkillProjectAsset[], products: SkillProjectAsset[]) {
  const marks = assets.filter((asset) => {
    const namedLogo = asset.kind === "logo" || /logo/i.test(asset.name);
    if (!isBrandAsset(asset) || isIconAsset(asset) || !namedLogo) return false;
    const tokens = nameTokens(asset.name);
    return !products.some((product) =>
      nameTokens(product.name).some((token) => tokens.includes(token)),
    );
  });
  if (marks.length <= 1) return marks;
  const counts = new Map<string, number>();
  for (const mark of marks) {
    for (const token of nameTokens(mark.name)) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }
  const parent = [...counts.entries()].sort(
    (left, right) => right[1] - left[1] || left[0].length - right[0].length,
  )[0];
  if (!parent || parent[1] < 2) return [];
  return marks
    .filter((mark) => nameTokens(mark.name).includes(parent[0]))
    .sort((left, right) => left.name.length - right.name.length);
}

/** Keep the house logo and the soft canonical panel for whichever brand this skill is. */
function pinBrandIdentity(
  chosen: SkillProjectAsset[],
  assets: SkillProjectAsset[],
) {
  const products = chosen.filter(
    (asset) => asset.kind === "product" && !/\/packaging\//i.test(assetPath(asset)),
  );
  if (products.length === 0) return chosen;
  const catalogProducts = assets.filter((asset) => asset.kind === "product");
  const logos = houseLogoAssets(assets, catalogProducts);
  const canonical =
    assets.find((asset) => {
      const number = asset.name.match(/canonical-panel-reference-(\d+)$/i)?.[1];
      return number != null && Number(number) === 1;
    }) ??
    assets.find(
      (asset) =>
        isCanonicalTextPanelAsset(asset) &&
        /\/panels?\/canonical\//i.test(assetPath(asset)),
    );
  const required = [...logos, canonical].filter(
    (asset): asset is SkillProjectAsset => Boolean(asset),
  );
  if (required.length === 0) return chosen;
  const list = [...chosen];
  const seen = new Set(list.map((asset) => asset.filePath));
  let insertAt = 0;
  for (let index = 0; index < list.length; index += 1) {
    const asset = list[index];
    if (asset.kind === "product" && !/\/packaging\//i.test(assetPath(asset))) {
      insertAt = index + 1;
    }
  }
  for (const asset of required) {
    if (seen.has(asset.filePath)) continue;
    list.splice(insertAt, 0, asset);
    seen.add(asset.filePath);
    insertAt += 1;
  }
  const pinned = new Set(required.map((asset) => asset.filePath));
  while (list.length > 12) {
    const sizeIndexes = list.flatMap((asset, index) =>
      !pinned.has(asset.filePath) && isProductSizeAsset(asset) ? [index] : [],
    );
    if (sizeIndexes.length > 2) {
      list.splice(sizeIndexes[sizeIndexes.length - 1], 1);
      continue;
    }
    let shapeIndex = -1;
    for (let cursor = list.length - 1; cursor >= 0; cursor -= 1) {
      if (!pinned.has(list[cursor].filePath) && isPanelShapeTemplate(list[cursor])) {
        shapeIndex = cursor;
        break;
      }
    }
    if (shapeIndex >= 0) {
      list.splice(shapeIndex, 1);
      continue;
    }
    if (sizeIndexes.length > 0) {
      list.splice(sizeIndexes[sizeIndexes.length - 1], 1);
      continue;
    }
    break;
  }
  return list;
}

function referenceTokens(id: string) {
  return id
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && token !== "logo" && token !== "logos");
}

function isHouseLogoReference<T extends { id: string; role?: string }>(
  item: T,
  products: T[],
) {
  const id = item.id.toLowerCase();
  if (item.role !== "logo" && !id.includes("logo")) return false;
  if (id.includes("icon") || /type-and-logo|logo-scale/i.test(id)) return false;
  const tokens = referenceTokens(item.id);
  return !products.some((product) =>
    referenceTokens(product.id).some((token) => tokens.includes(token)),
  );
}

/** One house logo and one canonical panel, for any brand. */
function brandIdentityReferences<T extends { id: string; role?: string }>(
  others: T[],
  products: T[],
) {
  const logo = others
    .filter((item) => isHouseLogoReference(item, products))
    .sort((left, right) => left.id.length - right.id.length)[0];
  const canonical = others
    .filter((item) => /canonical[-_]?panel/i.test(item.id))
    .sort((left, right) => {
      const leftNumber = Number(left.id.match(/(\d+)\s*$/)?.[1] ?? 99);
      const rightNumber = Number(right.id.match(/(\d+)\s*$/)?.[1] ?? 99);
      return leftNumber - rightNumber;
    })[0];
  return [logo, canonical].filter((item): item is T => Boolean(item));
}

export function orderGenerationReferences<T extends { id: string; role?: string; sample?: string }>({
  brand,
  edit = null,
  history = [],
  limit,
}: {
  brand: T[];
  edit?: T | null;
  history?: T[];
  limit: number;
}) {
  const ordered: T[] = [];
  const seen = new Set<string>();
  const push = (item?: T | null) => {
    if (!item || ordered.length >= limit) return;
    const key = item.id.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    ordered.push(item);
  };
  const rank = (item: T) => {
    const id = item.id.toLowerCase();
    const back = /(?:^|[^a-z0-9])back(?:[^a-z0-9]|$)/.test(id);
    const icon = id.includes("icon");
    const productSize =
      item.sample === "product-size" || id.includes("product-size");
    if (item.role === "product" && !back) return 0;
    if (id.includes("panel-shape")) return 1;
    if (productSize) return 1;
    if (icon) return 2;
    if (item.role === "logo") return 3;
    if (item.role === "pattern") return 4;
    if (id.includes("background")) return 5;
    if (item.role === "product") return 6;
    if (item.role === "reference") return 7;
    if (item.role === "character") return 8;
    return 8;
  };
  push(edit);
  const ranked = [...brand].sort((left, right) => rank(left) - rank(right));
  const sizes = ranked.filter(
    (item) =>
      item.sample === "product-size" || item.id.toLowerCase().includes("product-size"),
  );
  const products = ranked.filter(
    (item) =>
      item.role === "product" &&
      !/(?:^|[^a-z0-9])back(?:[^a-z0-9]|$)/.test(item.id.toLowerCase()) &&
      !sizes.includes(item),
  );
  const others = ranked.filter(
    (item) => !sizes.includes(item) && !products.includes(item),
  );
  const room = Math.max(0, limit - ordered.length);
  const identity = brandIdentityReferences(others, products);
  const sizeFloor = sizes.length > 0 ? 1 : 0;
  const identityFits = room >= products.length + sizeFloor + identity.length;
  let productKeep: T[];
  let scaleKeep: T[];
  let otherKeep: T[];
  if (!identityFits) {
    scaleKeep = sizes.slice(0, room);
    productKeep = products.slice(0, Math.max(0, room - scaleKeep.length));
    otherKeep = others.slice(0, Math.max(0, room - scaleKeep.length - productKeep.length));
  } else {
    const chosen = new Set<T>([...products, ...identity]);
    let space = room - chosen.size;
    scaleKeep = [];
    for (const size of sizes) {
      if (space <= 0) break;
      scaleKeep.push(size);
      chosen.add(size);
      space -= 1;
    }
    const canonicalKept = identity.some((item) => /canonical[-_]?panel/i.test(item.id));
    for (const item of others) {
      if (space <= 0) break;
      if (chosen.has(item)) continue;
      if (canonicalKept && /panel-shape/i.test(item.id)) continue;
      chosen.add(item);
      space -= 1;
    }
    productKeep = products.filter((item) => chosen.has(item));
    otherKeep = others.filter((item) => chosen.has(item));
  }
  [...productKeep, ...scaleKeep, ...otherKeep].forEach(push);
  history.forEach(push);
  return ordered;
}

function generationStillId(asset: SkillProjectAsset) {
  if (isProductSizeAsset(asset)) return productSizeSampleId(asset.name);
  if (isPanelShapeTemplate(asset) && !/panel-shape/i.test(asset.name)) {
    return `${asset.name}-panel-shape`;
  }
  return asset.name;
}

export async function collectGenerationStills(
  agentKeys: string[],
  prompt: string,
  productPrompt = prompt,
  userSelection = "",
  editing = false,
): Promise<Array<{ id: string; source: string; role: SkillProjectAssetKind }>> {
  const keys = agentKeys.map((key) => key.trim()).filter(Boolean);
  const primary = keys[0] ?? "";
  const assets = dedupeSkillAssets([
    ...(primary ? listVipSkillImageAssets(primary) : []),
    ...keys.slice(1).flatMap((key) => listVipSkillImageAssets(key)),
  ]);
  const chosen = chooseVipSkillStills(assets, prompt, 8, productPrompt, userSelection);
  // Prefer the user's wording for optional extras. Production briefs often say
  // "no icons / no logos", which must not attach those references.
  const styleRequest = editing
    ? `${userSelection}\n${productPrompt}`
    : userSelection.trim() || productPrompt;
  const styled = keepRequestedProductAssets(
    ensureStyleReferences(chosen, assets, styleRequest, editing),
    userSelection,
  );
  const sizedFirst = editing
    ? [
        ...styled.filter((asset) => isProductSizeAsset(asset)),
        ...styled.filter((asset) => !isProductSizeAsset(asset)),
      ]
    : styled;
  return Promise.all(
    sizedFirst.slice(0, 12).map(async (asset) => ({
      id: generationStillId(asset),
      source: await assetReferenceDataUrl(asset),
      role: generationAssetRole(asset),
      ...(isProductSizeAsset(asset) ? { sample: "product-size" as const } : {}),
    })),
  );
}

async function assetReferenceDataUrl(asset: SkillProjectAsset) {
  if (path.extname(asset.filePath).toLowerCase() !== ".svg") {
    return readSkillProjectAssetAsDataUrl(asset);
  }
  const png = await sharp(fs.readFileSync(asset.filePath), { density: 288 })
    .flatten({ background: "#101820" })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

function generationAssetRole(asset: SkillProjectAsset): SkillProjectAssetKind {
  if (isPanelShapeTemplate(asset) || isProductSizeAsset(asset)) return "reference";
  const path = assetPath(asset);
  if (
    asset.kind === "pattern" ||
    /(^|\/)patterns?(\/|$)/i.test(path)
  ) {
    return "pattern";
  }
  if (
    isCanonicalTextPanelAsset(asset) ||
    isAssetsReferenceAsset(asset) ||
    isProductShapePanelAsset(asset) ||
    STYLE_FOLDER.test(path)
  ) {
    return "reference";
  }
  return asset.kind;
}

export async function collectVipSkillStills(
  agentKey: string,
  prompt: string,
  productPrompt = prompt,
  userSelection = "",
) {
  const assets = listVipSkillImageAssets(agentKey);
  return Promise.all(
    chooseVipSkillStills(assets, prompt, 8, productPrompt, userSelection).map(
      async (asset) => ({
        id: asset.name,
        source: await assetReferenceDataUrl(asset),
        role: asset.kind,
      }),
    ),
  );
}

/** Characters come from the user's own words, not from a scenario the model wrote. */
export function generationCharacterText(userSelection: string, _scene: string) {
  return userSelection;
}

export function chooseVipSkillStills(
  assets: SkillProjectAsset[],
  prompt: string,
  limit = 8,
  productPrompt = prompt,
  userSelection = "",
) {
  const allowedProducts = new Set(
    productAssetsForGeneration(assets).map((asset) => asset.filePath),
  );
  const scoped = assets.filter((asset) => keepGenerationAsset(asset, allowedProducts));
  const selection = userSelection.trim();
  const scene = prompt
    .split("\n")
    .filter((line) => !/^\s*OPTIONS\s*:/i.test(line))
    .join("\n");
  const mentioned = selectSkillProjectAssetsForMentions(scoped, scene, limit);
  const productsNamedByUser = selection
    ? scoped.filter((asset) => productIsNamed(selection, asset))
    : [];
  const productsNamedInScenario = productPrompt.trim()
    ? scoped.filter((asset) => productIsNamed(productPrompt, asset))
    : [];
  // Every product the scenario names is shown. The user's earlier single
  // choice does not drop the rest. With no scenario products, use the user's.
  const namedProducts =
    productsNamedInScenario.length > 0 ? productsNamedInScenario : productsNamedByUser;
  // A character file is attached only when the user named that character.
  // Approving a scenario does not select someone the model wrote in.
  // An empty selection means the prompt itself is the user's text.
  const characterSource = selection || scene;
  const characters = scoped.filter(
    (asset) => asset.kind === "character" && assetIsNamed(characterSource, asset),
  );
  const others = mentioned.filter((asset) => {
    if (asset.kind === "character") return false;
    if (asset.kind !== "product" || namedProducts.length === 0) return true;
    return namedProducts.some((named) => named.filePath === asset.filePath);
  });
  const byFolder = scoped.filter(
    (asset) =>
      asset.kind !== "character" &&
      !others.some((named) => named.filePath === asset.filePath) &&
      !(asset.kind === "product" && namedProducts.length > 0) &&
      folderKindRequested(scene, asset),
  );
  const genericProducts = byFolder.filter((asset) => asset.kind === "product");
  const genericFamilies = new Set(
    genericProducts.flatMap((asset) => {
      const token = nameTokens(asset.name)[0];
      return token ? [token] : [];
    }),
  );
  const showEveryProduct =
    /all products|every product|همه(?:ی)? محصولات|تمام محصولات/iu.test(scene);
  const folderAssets =
    genericFamilies.size > 1 && !showEveryProduct
      ? byFolder.filter((asset) => asset.kind !== "product")
      : byFolder;
  const allowRear = asksForRearView(`${selection}\n${productPrompt}\n${scene}`);
  const seen = new Set<string>();
  const chosen: SkillProjectAsset[] = [];
  for (const asset of preferProductViews([
    ...characters,
    ...others,
    ...namedProducts,
    ...folderAssets,
  ])) {
    if (!allowRear && isRearProductView(asset)) continue;
    if (seen.has(asset.filePath) || chosen.length >= limit) continue;
    seen.add(asset.filePath);
    chosen.push(asset);
  }
  return chosen;
}

function folderKindRequested(prompt: string, asset: SkillProjectAsset) {
  const filePath = asset.filePath.replaceAll("\\", "/").toLowerCase();
  if (isProductSizeAsset(asset)) return false;
  if (asset.kind === "logo" && /\blogos?\b/i.test(prompt)) return true;
  if (
    (asset.kind === "pattern" || isAssetsReferenceAsset(asset)) &&
    /\bpatterns?\b|\bpanels?\b|\breferences?\b|پترن|پنل|رفرنس/i.test(prompt)
  ) {
    return true;
  }
  if (
    asset.kind === "product" &&
    /\bproducts?\b/i.test(prompt) &&
    !filePath.includes("/packaging/")
  ) {
    return true;
  }
  return filePath.includes("/packaging/") && /\bpackaging\b/i.test(prompt);
}

function manifestNameForKey(agentKey: string) {
  const match = readManifestAgents().find((agent) => {
    if (!agent || typeof agent !== "object") return false;
    return (agent as { key?: unknown }).key === agentKey;
  }) as { name?: unknown; service?: unknown } | undefined;
  return {
    name: typeof match?.name === "string" ? match.name : agentKey,
    service:
      typeof match?.service === "string" && SERVICE_SLUG.test(match.service)
        ? match.service
        : agentKey.toLowerCase().replaceAll("_", "-"),
  };
}

/** Short skill lines the chat can show while it is reading, one at a time. */
export function skillReadingPreview(agentKey: string): string[] {
  const file = readVipSkillFile(agentKey);
  if (!file?.body) return [];
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const raw of file.body.replace(/^---[\s\S]*?---/, "").split("\n")) {
    const line = raw
      .replace(/^#{1,6}\s*/, "")
      .replace(/^[-*]\s+/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (line.length < 18 || line.length > 120) continue;
    if (/SKILL_READ|PROMPT:|VIDEO:|do not write/i.test(line)) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(line);
    if (lines.length >= 6) break;
  }
  return lines;
}

export function readVipSkillFile(agentKey: string) {
  const key = assertVipSkillKey(agentKey);
  const filePath = path.join(skillDir(key), "skill.md");
  if (!fs.existsSync(filePath)) return null;
  const body = fs.readFileSync(filePath, "utf8").trim();
  if (!body) return null;
  const definition = isCatalogAgentKey(key)
    ? catalogAgentDefinitionForKey(key)
    : null;
  const manifest = manifestNameForKey(key);
  return {
    key,
    name: definition?.name ?? manifest.name,
    service: definition?.slug ?? manifest.service,
    body,
  };
}

export const kondorCharacterPrompt = [
  "Character rule for every Kondor image and video.",
  "People who are not a registered character must be different from each other.",
  "Do not repeat a face or reuse a casting description.",
  "The registered character @dr, خانم دکتر, and assets/characters/dr.png are not a default person.",
  "Do not include her, do not tag @dr, and do not use her photo unless the user asked for her or selected her in this chat.",
  "Approving a scenario is not a request for her.",
  "A doctor, therapist, caregiver, or patient in the scene is a different person when the user did not ask for @dr.",
  "Do not give that person her face or her photo.",
  "Ignore any skill line that says the doctor is always @dr or that @dr is a default asset.",
  "When the user does name her, including خانم دکتر, دکتر, the doctor, or @dr, use the photo assets/characters/dr.png and keep that person.",
  "When the user asks for a change on that photo, such as hair, wardrobe, or accessories, apply only that change on the photo and write the change in concrete words inside the product prompt.",
].join(" ");

function kondorCharacterRule(service: string, agentKey: string) {
  return `${service} ${agentKey}`.toLowerCase().includes("kondor")
    ? kondorCharacterPrompt
    : "";
}

function runtimeSkillRules(body: string) {
  return clarifySkipIntakeWording(skillRules(body));
}

function followsSheetLanguage(service: string, agentKey: string) {
  return /social|publication/i.test(`${service} ${agentKey}`);
}

/** The skill's English project default does not reset a social or publication sheet. */
function sheetFirstLanguageText(text: string) {
  return text.replace(
    /Output language: Kondor work is in English by default[\s\S]{0,240}?Persian text uses Dubai\./g,
    "Output language: use the language of the first message in this chat. Persian when that message is Persian, English when that message is English. Do not start a new project. Keep the earlier messages of this conversation.",
  );
}

const sheetConversationLanguageRule = [
  "This social or publication sheet uses one language for the conversation and the finished result.",
  "Use the language of the first message in this chat. Persian when that message is Persian. English when that message is English.",
  "Questions, later replies, the calendar, captions, the publication, and the download file stay in that language.",
  "A skill line that says Kondor work is in English by default does not change this sheet. Do not start a new English project.",
  "Keep this chat's earlier questions and answers, the same way the rest of the conversation is kept. Do not restart intake and do not replace the conversation with only the new result.",
].join(" ");

function isCampaignSkill(service: string, agentKey: string) {
  return /campaign/i.test(`${service} ${agentKey}`);
}

const vipLanguageRule = [
  "Two languages stay separate for every VIP skill.",
  "Write questions, explanations, and the conversation in the language the user is using.",
  "Write the finished result in the language this skill's own rules name.",
  "If this skill names no result language, write the result in the user's language too.",
  "Do not answer the whole conversation in the result language when the user wrote in another language.",
].join(" ");

const vipTaskRule = [
  "Answer the user's latest request. Do the work this skill owns.",
  "Read every line of this skill before producing. If a line needs information, ask the user and wait. Do not skip that line and do not fill the answer yourself.",
  "A copywriter writes the copy only when this skill's rules name the copywriter or the user asked for the copywriter. Otherwise do not mention the copywriter. A campaign skill asks its required questions before it writes the campaign. A graphic designer or image skill writes the visual. Do not answer with another skill's document.",
  "Read this skill's file, open the files it links, and use another skill only when this skill names that skill for the next step.",
  "Keep the product, audience, message, and decisions already in this chat. Do not switch to a different product, illness, or campaign from the reference files.",
  "Reference files belong to this request. When a loaded file defines an unanswered intake question, including audience, ask that question before producing.",
].join(" ");

function stripImageIntake(text: string) {
  return text
    .split(/\n(?=#{1,3} )/)
    .filter(
      (part) =>
        !/مخاطب اصلی این تصویر|این تصویر برای کدام محصول/.test(
          part.replace(/\u200c/g, ""),
        ),
    )
    .join("\n")
    .trim();
}

export function composeVipSkillPrompt({
  service,
  body,
  agentKey,
  studio = false,
}: {
  service: string;
  body: string;
  agentKey: string;
  studio?: boolean;
}) {
  const campaign = isCampaignSkill(service, agentKey);
  const sheetLanguage = followsSheetLanguage(service, agentKey);
  const knowledge = readPackagedKnowledge(agentKey);
  const knowledgeText = sheetLanguage
    ? sheetFirstLanguageText(knowledge.block)
    : knowledge.block;
  const knowledgeBlock = campaign
    ? stripImageIntake(knowledgeText)
    : clarifySkipIntakeWording(knowledgeText.trim());
  const skillText = sheetLanguage ? sheetFirstLanguageText(body) : body;
  const roster = campaign ? "" : vipSkillPackageFeed(agentKey);
  let skillDirs: string[] = [];
  let ownDir = "";
  try {
    ownDir = skillDir(assertVipSkillKey(agentKey));
    skillDirs = studio ? [ownDir] : pluginSkillDirs(agentKey);
  } catch {
    skillDirs = [];
  }
  const readsOutlinedIntake = /image-generator|video-generator|brand-creative/i.test(
    `${service} ${agentKey}`,
  );
  const intakeDirs = readsOutlinedIntake
    ? skillDirs.filter((dir) => {
        const name = path.basename(dir);
        return (
          (ownDir && path.resolve(dir) === path.resolve(ownDir)) ||
          /knowledge|brand-creative|image-generator|video-generator/i.test(name)
        );
      })
    : [];
  const packagedIntake = studio
    ? ""
    : pluginRequiredIntakeBlock({ agentKey, skillDirs: intakeDirs });
  // Also recover intake embedded in already-loaded knowledge (nested SOURCE-SKILL).
  const knowledgeIntake =
    studio || campaign || !readsOutlinedIntake
      ? ""
      : extractIntakeSections(knowledge.block);
  const intake =
    packagedIntake ||
    (knowledgeIntake
      ? [
          `Required intake for skill package ${agentKey}. Read carefully before production.`,
          "Ask every unanswered required input from these intake rules, one question per reply, in the listed order.",
          "Skip only inputs the user or an explicit handoff already supplied in this chat.",
          knowledgeIntake,
        ].join("\n\n")
      : "");
  const fitted = fitSkillPackage(intake, knowledgeBlock);
  return wrapVipSkillPrompt(
    service,
    [
      sheetLanguage ? sheetConversationLanguageRule : vipLanguageRule,
      vipTaskRule,
      campaign
        ? [
            "This is the campaign skill. Read the loaded skill completely, including the campaign orchestrator and the files it links.",
            "Ask each unanswered required question in that skill's order, one question per reply, and stop. Do not write the finished campaign until those answers are in this chat.",
            "Explain questions in the user's language, and write the finished campaign in the language this skill's rules name.",
            "Do not run image-generator intake and do not ask which audience or product an image is for.",
          ].join(" ")
        : studio
          ? "This skill is the active brand-chat skill. Do its own work. Do not ask another skill's poster questions, including the audience list or the product list, when a poster, product, or audience is already in the chat."
          : "",
      fitted.intake,
      roster,
      runtimeSkillRules(skillText),
      fitted.knowledge,
      kondorCharacterRule(service, agentKey),
    ]
      .filter(Boolean)
      .join("\n\n"),
  );
}

function readManifestAgents() {
  const manifestPath = path.join(vipRoot(), "manifest.json");
  if (!fs.existsSync(manifestPath)) return [];
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      agents?: unknown;
    };
    return Array.isArray(manifest.agents) ? manifest.agents : [];
  } catch {
    return [];
  }
}

function rememberVipSkill({
  agentKey,
  name,
  service,
  dir,
}: {
  agentKey: string;
  name: string;
  service: string;
  dir?: string;
}) {
  const agents = readManifestAgents().filter((agent) => {
    if (!agent || typeof agent !== "object") return false;
    return (agent as { key?: unknown }).key !== agentKey;
  });
  agents.push({ key: agentKey, name, dir: dir?.trim() || `skills/${agentKey}`, service });
  const manifestPath = path.join(vipRoot(), "manifest.json");
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(
    manifestPath,
    `${JSON.stringify({ version: 1, agents }, null, 2)}\n`,
    "utf8",
  );
}

function safePackagePath(relativePath: string, root: string) {
  const parts = relativePath.replaceAll("\\", "/").split("/").filter(Boolean);
  if (
    parts.length === 0 ||
    parts.some((part) => part === "." || part === ".." || part.startsWith("."))
  ) {
    return null;
  }
  const target = path.resolve(root, ...parts);
  const boundary = `${path.resolve(root)}${path.sep}`;
  if (target !== path.resolve(root) && !target.startsWith(boundary)) return null;
  return target;
}

export function writeVipSkillFile({
  agentKey,
  name,
  service,
  body,
}: {
  agentKey: string;
  name: string;
  service: string;
  body: string;
}) {
  const key = assertVipSkillKey(agentKey);
  const dir = skillDir(key);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "skill.md"), `${body.trim()}\n`, "utf8");
  rememberVipSkill({ agentKey: key, name, service, dir: recordedSkillDir(dir) });
}

export function writeVipSkillPackage({
  agentKey,
  name,
  service,
  body,
  files,
}: {
  agentKey: string;
  name: string;
  service: string;
  body: string;
  files: Array<{ path: string; bytes: Uint8Array }>;
}) {
  const key = assertVipSkillKey(agentKey);
  const dir = skillDir(key);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "skill.md"), `${body.trim()}\n`, "utf8");
  for (const file of files) {
    if (file.path.toLowerCase() === "skill.md") continue;
    const target = safePackagePath(file.path, dir);
    if (!target) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.bytes);
  }
  rememberVipSkill({ agentKey: key, name, service, dir: recordedSkillDir(dir) });
}

export function writeVipPluginPackage({
  pluginKey,
  sharedFiles,
  skills,
}: {
  pluginKey: string;
  sharedFiles: Array<{ path: string; bytes: Uint8Array }>;
  skills: Array<{
    agentKey: string;
    name: string;
    service: string;
    folder: string;
    body: string;
    files: Array<{ path: string; bytes: Uint8Array }>;
  }>;
}) {
  const key = assertVipSkillKey(pluginKey);
  const storageName = pluginStorageName(key);
  const root = path.join(vipRoot(), "skills", storageName);
  fs.rmSync(root, { recursive: true, force: true });
  fs.mkdirSync(root, { recursive: true });
  for (const file of sharedFiles) {
    const target = safePackagePath(file.path, root);
    if (!target) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.bytes);
  }
  const used = new Set<string>();
  for (const skill of skills) {
    const agentKey = assertVipSkillKey(skill.agentKey);
    let folder = skill.folder.trim().replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
    if (!folder || used.has(folder) || folder.includes("..")) folder = agentKey;
    used.add(folder);
    fs.rmSync(path.join(vipRoot(), "skills", agentKey), { recursive: true, force: true });
    const dir = path.join(root, folder);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "skill.md"), `${skill.body.trim()}\n`, "utf8");
    for (const file of skill.files) {
      if (file.path.toLowerCase() === "skill.md") continue;
      const target = safePackagePath(file.path, dir);
      if (!target) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, file.bytes);
    }
    rememberVipSkill({
      agentKey,
      name: skill.name,
      service: skill.service,
      dir: `skills/${storageName}/${folder}`,
    });
  }
}

export function removeVipSkillPackage(agentKey: string) {
  const key = assertVipSkillKey(agentKey);
  fs.rmSync(skillDir(key), { recursive: true, force: true });
  const agents = readManifestAgents().filter((agent) => {
    if (!agent || typeof agent !== "object") return false;
    return (agent as { key?: unknown }).key !== key;
  });
  const manifestPath = path.join(vipRoot(), "manifest.json");
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(
    manifestPath,
    `${JSON.stringify({ version: 1, agents }, null, 2)}\n`,
    "utf8",
  );
}

export function listVipSkillFiles(): VipSkillPackage[] {
  const skillsDir = path.join(vipRoot(), "skills");
  if (!fs.existsSync(skillsDir)) return [];
  return fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      if (!AGENT_KEY.test(entry.name)) return [];
      const file = readVipSkillFile(entry.name);
      if (!file) return [];
      const references = readPackagedKnowledge(entry.name);
      const assetCount = walkSkillFiles(entry.name).filter(
        (relative) => relative.toLowerCase() !== "skill.md",
      ).length;
      return [{ ...file, referenceCount: references.count, assetCount }];
    });
}
