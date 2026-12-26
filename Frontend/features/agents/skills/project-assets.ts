import fs from "node:fs";
import path from "node:path";

import {
  extractHiggsfieldMentions,
  isReservedHiggsfieldTag,
  normalizeHiggsfieldElementName,
} from "@/lib/video/prompt-tags";

export const SKILL_PROJECT_ASSET_KINDS = [
  "character",
  "pattern",
  "product",
  "logo",
  "reference",
] as const;

export type SkillProjectAssetKind = (typeof SKILL_PROJECT_ASSET_KINDS)[number];

export type SkillProjectAssetMimeType =
  | "image/png"
  | "image/jpeg"
  | "image/webp";

export type SkillProjectAsset = {
  projectKey: string;
  kind: SkillProjectAssetKind;
  name: string;
  fileName: string;
  filePath: string;
  mimeType: SkillProjectAssetMimeType;
};

export type SkillProjectMeta = {
  key: string;
  name: string;
  brandNames: string[];
  aliases: string[];
};

const KIND_FOLDER_NAMES = new Set([
  "character",
  "characters",
  "pattern",
  "patterns",
  "panel",
  "panels",
  "panel-reference",
  "panel-references",
  "product",
  "products",
  "product-size",
  "product-sizes",
  "logo",
  "logos",
  "brand",
  "icon",
  "icons",
  "font",
  "fonts",
  "background",
  "backgrounds",
  "mood",
  "moods",
  "packaging",
  "object-reference",
  "object-references",
  "visual-reference",
  "visual-references",
  "reference",
  "references",
]);

const PROJECT_FOLDER_ALIASES: Record<string, string> = {
  character: "characters",
  characters: "characters",
  pattern: "patterns",
  patterns: "patterns",
  panel: "panels",
  panels: "panels",
  "panel-reference": "panels",
  "panel-references": "panels",
  "object-reference": "patterns",
  "object-references": "patterns",
  "visual-reference": "patterns",
  "visual-references": "patterns",
  product: "products",
  products: "products",
  "product-size": "product-size",
  "product-sizes": "product-size",
  logo: "logo",
  logos: "logo",
  brand: "brand",
  icon: "icons",
  icons: "icons",
  font: "fonts",
  fonts: "fonts",
  background: "backgrounds",
  backgrounds: "backgrounds",
  mood: "moods",
  moods: "moods",
  reference: "references",
  references: "references",
  asset: "references",
  assets: "references",
  image: "references",
  images: "references",
};

export function describeSkillAssetPath(relativePath: string): {
  kind: SkillProjectAssetKind;
  label: string;
} {
  const parts = relativePath.replaceAll("\\", "/").split("/").filter(Boolean);
  const folders = parts.slice(0, -1).map((part) => part.toLowerCase());
  const base = path
    .basename(parts.at(-1) ?? "", path.extname(parts.at(-1) ?? ""))
    .toLowerCase();

  const fromFolder = (folder: string) => {
    if (folder === "characters" || folder === "character") {
      return { kind: "character" as const, label: "Characters" };
    }
    if (folder === "icons" || folder === "icon") {
      return { kind: "logo" as const, label: "Icons" };
    }
    if (folder === "product-size" || folder === "product-sizes") {
      return { kind: "reference" as const, label: "Product sizes" };
    }
    if (folder === "shape-templates" || folder === "shape-template") {
      return { kind: "reference" as const, label: "Panel curves" };
    }
    if (
      folder === "patterns" ||
      folder === "pattern" ||
      folder === "panels" ||
      folder === "panel" ||
      folder === "panel-references" ||
      folder === "panel-reference"
    ) {
      return { kind: "pattern" as const, label: "Patterns" };
    }
    if (folder === "backgrounds" || folder === "background") {
      return { kind: "reference" as const, label: "Backgrounds" };
    }
    if (folder === "moods" || folder === "mood") {
      return { kind: "reference" as const, label: "Moods" };
    }
    if (folder === "brand") {
      return { kind: "logo" as const, label: "Brand" };
    }
    if (folder === "fonts" || folder === "font") {
      return { kind: "reference" as const, label: "Fonts" };
    }
    if (folder === "products" || folder === "product") {
      return { kind: "product" as const, label: "Products" };
    }
    if (folder === "logo" || folder === "logos") {
      return { kind: "logo" as const, label: "Logo" };
    }
    if (folder === "packaging") {
      return { kind: "product" as const, label: "Packaging" };
    }
    if (folder === "object-references" || folder === "object-reference") {
      return { kind: "pattern" as const, label: "Patterns" };
    }
    if (folder === "visual-references" || folder === "visual-reference") {
      return { kind: "pattern" as const, label: "Patterns" };
    }
    if (folder === "references" || folder === "reference") {
      // VIP knowledge assets/references boards guide pattern and layout generation.
      return { kind: "reference" as const, label: "References" };
    }
    return null;
  };

  const folderPriority = [
    "icons",
    "icon",
    "characters",
    "character",
    "backgrounds",
    "background",
    "moods",
    "mood",
    "product-size",
    "product-sizes",
    "shape-templates",
    "shape-template",
    "patterns",
    "pattern",
    "panels",
    "panel",
    "panel-references",
    "panel-reference",
    "object-references",
    "object-reference",
    "visual-references",
    "visual-reference",
    "brand",
    "fonts",
    "font",
    "products",
    "product",
    "packaging",
    "logo",
    "logos",
    "references",
    "reference",
  ];
  let best: { kind: SkillProjectAssetKind; label: string; rank: number } | null =
    null;
  for (const folder of folders) {
    const match = fromFolder(folder);
    if (!match) continue;
    const rank = folderPriority.indexOf(folder);
    if (!best || rank < best.rank) best = { ...match, rank };
  }
  if (best) return { kind: best.kind, label: best.label };
  if (base === "icon" || base.includes("logo")) {
    return { kind: "logo", label: "Logo" };
  }
  return { kind: "reference", label: "Images" };
}

const IMAGE_EXTENSIONS = new Map<string, SkillProjectAssetMimeType>([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
]);

const ASSET_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

export function getSkillProjectsRoot() {
  const override = process.env.SKILL_PROJECTS_ROOT?.trim();
  if (override) return path.resolve(override);
  return path.join(process.cwd(), "agent-skills", "projects");
}

export function slugifySkillProjectKey(value: string) {
  return value
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\u200c\u200f\u202a-\u202e]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

function readProjectMeta(projectDir: string, key: string): SkillProjectMeta {
  const metaPath = path.join(projectDir, "project.json");
  if (!fs.existsSync(metaPath)) {
    return { key, name: key, brandNames: [key], aliases: [] };
  }

  try {
    const raw = JSON.parse(fs.readFileSync(metaPath, "utf8")) as {
      name?: unknown;
      brandNames?: unknown;
      aliases?: unknown;
    };
    const brandNames = Array.isArray(raw.brandNames)
      ? raw.brandNames.filter(
          (name): name is string =>
            typeof name === "string" && name.trim().length > 0,
        )
      : [];
    const aliases = Array.isArray(raw.aliases)
      ? raw.aliases.filter(
          (name): name is string =>
            typeof name === "string" && name.trim().length > 0,
        )
      : [];
    const name =
      typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : key;
    return {
      key,
      name,
      brandNames: brandNames.length > 0 ? brandNames : [name, key],
      aliases,
    };
  } catch {
    return { key, name: key, brandNames: [key], aliases: [] };
  }
}

export function listSkillProjects(
  root = getSkillProjectsRoot(),
): SkillProjectMeta[] {
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith(".") &&
        !entry.name.startsWith("_"),
    )
    .map((entry) => readProjectMeta(path.join(root, entry.name), entry.name))
    .sort((left, right) => left.key.localeCompare(right.key));
}

function projectIdentityKeys(project: SkillProjectMeta) {
  return [project.key, project.name, ...project.brandNames, ...project.aliases]
    .map(slugifySkillProjectKey)
    .filter(Boolean);
}

export function resolveSkillProjectForBrand(
  brandName: string,
  root = getSkillProjectsRoot(),
): SkillProjectMeta | null {
  const brandKey = slugifySkillProjectKey(brandName);
  if (!brandKey) return null;
  const projects = listSkillProjects(root);
  return (
    projects.find((project) => projectIdentityKeys(project).includes(brandKey)) ??
    null
  );
}

function walkProjectFiles(projectDir: string) {
  if (!fs.existsSync(projectDir)) return [];
  const files: string[] = [];
  const visit = (dir: string, prefix: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) visit(path.join(dir, entry.name), relative);
      else files.push(relative);
    }
  };
  visit(projectDir, "");
  return files.sort();
}

function skillAssetFromRelative(
  projectKey: string,
  projectDir: string,
  relative: string,
): SkillProjectAsset | null {
  const extension = path.extname(relative).toLowerCase();
  const mimeType = IMAGE_EXTENSIONS.get(extension);
  const name = path.basename(relative, extension);
  if (!mimeType || !ASSET_NAME_PATTERN.test(name)) return null;
  if (isReservedHiggsfieldTag(name)) return null;
  return {
    projectKey,
    kind: describeSkillAssetPath(relative).kind,
    name,
    fileName: path.basename(relative),
    filePath: path.join(projectDir, relative),
    mimeType,
  };
}

export function listSkillProjectAssets(
  projectKey: string,
  root = getSkillProjectsRoot(),
): SkillProjectAsset[] {
  const projectDir = path.join(root, projectKey);
  return walkProjectFiles(projectDir)
    .flatMap((relative) => {
      const asset = skillAssetFromRelative(projectKey, projectDir, relative);
      return asset ? [asset] : [];
    })
    .sort((left, right) => left.name.localeCompare(right.name));
}

export function listSkillProjectAssetsForBrand(
  brandName: string,
  root = getSkillProjectsRoot(),
): SkillProjectAsset[] {
  const project = resolveSkillProjectForBrand(brandName, root);
  if (!project) return [];
  return listSkillProjectAssets(project.key, root);
}

function promptContainsAssetName(prompt: string, name: string) {
  const term = name.trim();
  if (term.length < 2 || isReservedHiggsfieldTag(term)) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(^|[^A-Za-z0-9_@])${escaped}(?=$|[^A-Za-z0-9_])`,
    "i",
  ).test(prompt);
}

export function selectSkillProjectAssetsForMentions(
  assets: SkillProjectAsset[],
  prompt: string,
  limit = 15,
): SkillProjectAsset[] {
  const mentions = extractHiggsfieldMentions(prompt).elements.map(
    normalizeHiggsfieldElementName,
  );
  const selected: SkillProjectAsset[] = [];
  const seen = new Set<string>();
  const push = (match: SkillProjectAsset | undefined) => {
    if (!match || seen.has(match.filePath) || selected.length >= limit) return;
    seen.add(match.filePath);
    selected.push(match);
  };

  for (const mention of mentions) {
    push(
      assets.find(
        (asset) => normalizeHiggsfieldElementName(asset.name) === mention,
      ),
    );
  }
  for (const asset of assets) {
    if (selected.length >= limit) break;
    if (promptContainsAssetName(prompt, asset.name)) push(asset);
  }
  return selected;
}

function placeProjectFile(relativePath: string) {
  const parts = relativePath.replaceAll("\\", "/").split("/").filter(Boolean);
  if (
    parts.length === 0 ||
    parts.some((part) => part === "." || part === ".." || part.startsWith("."))
  ) {
    return null;
  }
  const [top, ...rest] = parts;
  if (!top) return null;
  if (rest.length === 0) {
    const extension = path.extname(top).toLowerCase();
    if (IMAGE_EXTENSIONS.has(extension)) return `references/${top}`;
    return top;
  }
  if (parts.slice(0, -1).some((part) => KIND_FOLDER_NAMES.has(part.toLowerCase()))) {
    return parts.join("/");
  }
  const folder = PROJECT_FOLDER_ALIASES[top.toLowerCase()] ?? top;
  return [folder, ...rest].join("/");
}

export function writeSkillProjectPackage({
  name,
  files,
}: {
  name: string;
  files: Array<{ path: string; bytes: Uint8Array }>;
}) {
  const key = slugifySkillProjectKey(name);
  if (!key) throw new Error("Enter a skill name.");
  const dir = path.join(getSkillProjectsRoot(), key);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "project.json"),
    `${JSON.stringify({ name, brandNames: [name], aliases: [key] }, null, 2)}\n`,
    "utf8",
  );
  for (const file of files) {
    const relative = placeProjectFile(file.path);
    if (!relative || relative.toLowerCase() === "project.json") continue;
    const target = path.resolve(dir, ...relative.split("/"));
    const boundary = `${path.resolve(dir)}${path.sep}`;
    if (!target.startsWith(boundary)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.bytes);
  }
  return { key, name };
}

export function readSkillProjectAssetAsDataUrl(asset: SkillProjectAsset) {
  const bytes = fs.readFileSync(asset.filePath);
  return `data:${asset.mimeType};base64,${bytes.toString("base64")}`;
}

export function buildSkillProjectRosterBlock(
  brandName: string,
  root = getSkillProjectsRoot(),
): string {
  const project = resolveSkillProjectForBrand(brandName, root);
  if (!project) return "";
  const assets = listSkillProjectAssets(project.key, root);
  if (assets.length === 0) return "";

  const linesFor = (kind: SkillProjectAssetKind, label: string) => {
    const names = assets
      .filter((asset) => asset.kind === kind)
      .map((asset) => `@${asset.name}`);
    return names.length > 0 ? `${label}: ${names.join(", ")}` : "";
  };

  return [
    `This Brand Brain project's visual files (${project.key}). Copy a tag into the generation prompt when that file is used; the runtime attaches the matching file as an API reference. Never invent tags. If the user named one of these files, that identity is already chosen — do not ask which character, product, or pattern to use.`,
    linesFor("character", "Characters"),
    linesFor("pattern", "Patterns"),
    linesFor("product", "Products"),
    linesFor("logo", "Logo"),
    linesFor("reference", "References"),
  ]
    .filter(Boolean)
    .join("\n");
}
