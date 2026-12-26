import JSZip from "jszip";

const MAX_ENTRIES = 8000;
const MAX_ZIP_DEPTH = 4;
const MAX_UNCOMPRESSED_BYTES = 256 * 1024 * 1024;
const ALLOWED_FILE = /\.(md|txt|json|png|jpe?g|webp|gif|svg)$/i;
const ASSET_DIRECTORIES = new Set([
  "characters",
  "character",
  "patterns",
  "pattern",
  "references",
  "reference",
  "products",
  "product",
  "logo",
  "logos",
  "assets",
  "images",
  "image",
]);

export type VipZipFile = {
  path: string;
  bytes: Uint8Array;
};

export type VipZipSkill = {
  name: string;
  folder: string;
  zipGroup: string;
  body: string;
  files: VipZipFile[];
};

function safePath(filePath: string) {
  const parts = filePath.replaceAll("\\", "/").split("/").filter(Boolean);
  if (
    parts.some(
      (part) =>
        part === "." ||
        part === ".." ||
        part.startsWith(".") ||
        part.toLowerCase() === "__macosx" ||
        part.toLowerCase() === "node_modules",
    )
  ) {
    return null;
  }
  return parts.join("/");
}

function decodeText(bytes: Uint8Array) {
  return new TextDecoder("utf-8", { fatal: false })
    .decode(bytes)
    .replace(/^\uFEFF/, "")
    .trim();
}

function packageBody(name: string, files: VipZipFile[]) {
  const skillFile = files.find((file) => file.path.toLowerCase() === "skill.md");
  if (skillFile) {
    const body = decodeText(skillFile.bytes);
    if (body) return body;
  }
  const label = name.trim() || "VIP skill";
  return `# ${label}\n\nStandalone skill package. Characters, patterns, logos, and references in this folder belong to this skill.`;
}

export function skillDisplayName(source: string, body = "") {
  const heading =
    body.match(/^#\s+([^\n]+)/)?.[1]?.replace(/[`*#]/g, "").trim() ?? "";
  if (heading && !/[_-]/.test(heading)) return heading.slice(0, 80);
  const raw = (heading || source)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!raw) return "Skill";
  return raw
    .replace(/\p{L}[\p{L}\p{N}]*/gu, (word) => {
      if (word.length <= 4 && word === word.toUpperCase() && /[A-Z]/.test(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .slice(0, 80);
}

export function shownSkillName(name: string) {
  const trimmed = name.trim();
  if (!trimmed || !/[_-]/.test(trimmed)) return trimmed;
  return skillDisplayName(trimmed);
}

export function skillsPrefixedName(name: string) {
  const trimmed = name.replace(/\s+/g, " ").trim().replace(/^skills\b\s*/i, "");
  const display = skillDisplayName(trimmed || "Plugin").slice(0, 73);
  return `skills ${display}`;
}

function withoutSkillsPrefix(name: string) {
  return name.replace(/\s+/g, " ").trim().replace(/^skills\b\s*/i, "");
}

export function matchStoredPluginSkill<
  T extends { agent_key: string; name: string; service: string },
>(existing: T[], name: string, folder: string) {
  const wanted = name.trim().toLowerCase();
  const byName = existing.find((row) => row.name.trim().toLowerCase() === wanted);
  if (byName) return byName;
  const slug = folder
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length < 3) return undefined;
  const slugKey = slug.replaceAll("-", "_");
  return existing.find((row) => {
    const service = row.service.trim().toLowerCase();
    const key = row.agent_key.trim().toLowerCase();
    return (
      service === slug ||
      service.endsWith(`-${slug}`) ||
      key.endsWith(`_${slugKey}`)
    );
  });
}

export function pluginSkillName(pluginName: string, skillName: string, total: number) {
  const plugin = withoutSkillsPrefix(pluginName);
  const skill = withoutSkillsPrefix(skillName);
  if (total <= 1 || !skill) return skillsPrefixedName(plugin || skill);
  const pluginKey = plugin.toLowerCase();
  const skillKey = skill.toLowerCase();
  if (!plugin || skillKey === pluginKey || skillKey.startsWith(`${pluginKey} `)) {
    return skillsPrefixedName(skill);
  }
  return skillsPrefixedName(`${plugin} ${skill}`);
}

export type PluginListSkill = {
  key: string;
  name: string;
  pluginKey?: string | null;
  pluginName?: string | null;
  runtimeAgentKey: string;
};

export function zipPackageName(value: string) {
  return value
    .trim()
    .split("/")
    .pop()!
    .replace(/\.zip$/i, "")
    .trim();
}

export function zipPackageStem(value: string) {
  return zipPackageName(value).replace(/\(\d+\)$/g, "").trim().toLowerCase();
}

const ZIP_GENERIC_TOKEN = new Set(["studio", "core", "skills", "plugin", "skill"]);

export function inferZipGroup(
  skillFolder: string,
  packages: string[],
  owners: Record<string, string> = {},
) {
  const folder = zipPackageStem(skillFolder);
  if (!folder || packages.length === 0) return null;
  const exact = packages.find((pkg) => zipPackageStem(pkg) === folder);
  if (exact) return zipPackageName(exact);

  const owned = owners[folder];
  if (owned && packages.some((pkg) => zipPackageStem(pkg) === zipPackageStem(owned))) {
    return zipPackageName(owned);
  }

  const first = folder
    .split("-")
    .find((token) => token.length >= 4 && !ZIP_GENERIC_TOKEN.has(token));
  if (first) {
    const matches = packages.filter((pkg) => {
      const stem = zipPackageStem(pkg);
      return stem === first || stem.startsWith(`${first}-`);
    });
    if (matches.length === 1) return zipPackageName(matches[0] ?? "");
  }

  const core = packages.find((pkg) => zipPackageStem(pkg) === "core-studio");
  return core ? zipPackageName(core) : null;
}

export function isBrandStudioZip(zipName: string, brandName: string) {
  const brand = brandName
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  if (!brand) return false;
  return zipPackageStem(zipName) === `${brand}-studio`;
}

export function sortBrandStudioFirst<T extends { name: string; zipGroup?: string | null }>(
  skills: T[],
  brandName: string,
) {
  return [...skills].sort((left, right) => {
    const leftStudio = isBrandStudioZip(left.zipGroup || left.name, brandName);
    const rightStudio = isBrandStudioZip(right.zipGroup || right.name, brandName);
    if (leftStudio !== rightStudio) return leftStudio ? -1 : 1;
    return left.name.localeCompare(right.name);
  });
}

export function zipMarksStudio(folder: string, name: string) {
  const cleaned = zipPackageName(folder || name)
    .replace(/\(\d+\)$/g, "")
    .toLowerCase();
  return cleaned === "studio" || cleaned === "kondor-studio";
}

export type BrandAssignChoice = {
  key: string;
  name: string;
  assigned: boolean;
  skillKeys: string[];
  grouped: boolean;
  brandStudio: boolean;
};

export function brandAssignChoices<
  T extends {
    key: string;
    name: string;
    assigned: boolean;
    studio: boolean;
    pluginKey?: string | null;
    pluginName?: string | null;
    zipGroup?: string | null;
  },
>(skills: T[], brandName = "") {
  const choices: BrandAssignChoice[] = [];
  const groups = new Map<string, BrandAssignChoice>();
  for (const skill of skills) {
    const zipGroup = skill.zipGroup?.trim() ?? "";
    if (!zipGroup) {
      choices.push({
        key: skill.key,
        name: skill.name,
        assigned: skill.assigned,
        skillKeys: [skill.key],
        grouped: false,
        brandStudio: isBrandStudioZip(skill.zipGroup || skill.name, brandName),
      });
      continue;
    }
    const id = `${skill.pluginKey?.trim() || "zip"}:${zipGroup}`;
    const current = groups.get(id);
    if (!current) {
      const choice: BrandAssignChoice = {
        key: id,
        name: zipPackageName(zipGroup),
        assigned: skill.assigned,
        skillKeys: [skill.key],
        grouped: true,
        brandStudio: isBrandStudioZip(zipGroup, brandName),
      };
      groups.set(id, choice);
      choices.push(choice);
      continue;
    }
    current.skillKeys.push(skill.key);
    current.assigned = current.assigned && skill.assigned;
  }
  return choices.sort((left, right) => {
    if (left.brandStudio !== right.brandStudio) return left.brandStudio ? -1 : 1;
    return left.name.localeCompare(right.name);
  });
}

function choicePluginId(choice: BrandAssignChoice) {
  const split = choice.key.indexOf(":");
  return split === -1 ? "" : choice.key.slice(0, split);
}

/** Studio bundles shipped beside the brand skills, such as campaign-studio-0.16.8. */
function isSpecialistStudioPackage(name: string) {
  const raw = zipPackageName(name).toLowerCase();
  const stem = zipPackageStem(name);
  if (stem === "core-studio") return false;
  if (raw.startsWith("generative-media") || stem.startsWith("generative-media")) return true;
  if (raw.startsWith("studio-router") || stem.startsWith("studio-router")) return true;
  if (/-studio-\d/.test(raw) || /-studio-\d/.test(stem)) return true;
  return /\(\d+\)$/.test(raw) && (stem.endsWith("-studio") || stem.endsWith("-core"));
}

export function generalColumnSkills(choices: BrandAssignChoice[]) {
  const core = choices.filter((choice) => zipPackageStem(choice.name) === "core-studio");
  // A plugin with no core-studio zip still has brand skills to assign.
  // Those stay on the outer package name. Specialist studio bundles do not.
  const assignable =
    core.length > 0
      ? core
      : choices.filter((choice) => !isSpecialistStudioPackage(choice.name));
  if (assignable.length === 0) return null;
  const pluginIds = new Set(assignable.map(choicePluginId).filter(Boolean));
  return {
    skillKeys: [...new Set(assignable.flatMap((choice) => choice.skillKeys))],
    rest: choices.filter((choice) => !pluginIds.has(choicePluginId(choice))),
  };
}

export function groupPluginSkills<T extends PluginListSkill>(skills: T[]) {
  const groups = new Map<string, { key: string; name: string; skills: T[] }>();
  for (const skill of skills) {
    if (skill.runtimeAgentKey !== "PLUGIN" && !skill.pluginKey?.trim()) continue;
    const key = skill.pluginKey?.trim() || skill.key;
    const name = skill.pluginName?.trim()
      ? skillsPrefixedName(skill.pluginName)
      : skillsPrefixedName(skill.name);
    const current = groups.get(key);
    if (!current) {
      groups.set(key, { key, name, skills: [skill] });
      continue;
    }
    if (skill.pluginName?.trim()) current.name = name;
    current.skills.push(skill);
  }
  return [...groups.values()].sort((left, right) => left.name.localeCompare(right.name));
}

function isSkillMarkdown(filePath: string) {
  return /(?:^|\/)skill\.md$/i.test(filePath);
}

function skillFolders(files: VipZipFile[]) {
  return files
    .filter((file) => isSkillMarkdown(file.path))
    .map((file) => file.path.split("/").slice(0, -1).join("/"));
}

export function pluginSharedFiles(files: VipZipFile[]) {
  const folders = skillFolders(files).filter(Boolean);
  if (folders.length < 2) return [];
  return files.filter((file) => {
    if (isSkillMarkdown(file.path)) return false;
    return !folders.some((folder) => file.path.startsWith(`${folder}/`));
  });
}

export function namedPluginSkills(files: VipZipFile[]): VipZipSkill[] {
  const markers = files.filter((file) => isSkillMarkdown(file.path));
  if (markers.length === 0) {
    const skill = skillFromDirectory("", files);
    return [{ ...skill, folder: "", name: skillDisplayName("", skill.body) }];
  }

  const skillFromMarker = (marker: VipZipFile, extra: VipZipFile[]) => {
    const folder = marker.path.split("/").slice(0, -1).join("/");
    const folderName = folder.split("/").pop() ?? "";
    const body = decodeText(marker.bytes) || packageBody(folderName, [marker]);
    const owned = folder
      ? files.filter(
          (file) =>
            file.path.startsWith(`${folder}/`) && !isSkillMarkdown(file.path),
        )
      : files.filter((file) => !isSkillMarkdown(file.path));
    const relative = [
      ...owned.map((file) => ({
        path:
          folder && file.path.startsWith(`${folder}/`)
            ? file.path.slice(folder.length + 1)
            : file.path,
        bytes: file.bytes,
      })),
      ...extra,
    ];
    const zipGroup = folder.split("/")[0] || folderName;
    return {
      name: skillDisplayName(folderName, body),
      folder: folderName,
      zipGroup,
      body,
      files: relative,
    };
  };

  if (markers.length === 1) {
    const marker = markers[0]!;
    const folder = marker.path.split("/").slice(0, -1).join("/");
    const outside = folder
      ? files.filter(
          (file) =>
            !file.path.startsWith(`${folder}/`) && !isSkillMarkdown(file.path),
        )
      : [];
    return [skillFromMarker(marker, outside)];
  }

  return markers.map((marker) => skillFromMarker(marker, []));
}

function skillFromDirectory(name: string, files: VipZipFile[]): VipZipSkill {
  return {
    name,
    folder: "",
    zipGroup: "",
    body: packageBody(name, files),
    files: files.filter((file) => file.path.toLowerCase() !== "skill.md"),
  };
}

function isNestedZip(filePath: string) {
  return /\.zip$/i.test(filePath);
}

async function filesFromZip(data: ArrayBuffer | Uint8Array, depth = 0) {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch (error) {
    if (depth === 0) throw error;
    throw new Error("A zip inside this upload could not be read.");
  }
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  if (entries.length > MAX_ENTRIES) {
    throw new Error("That zip has too many files to import.");
  }

  let uncompressed = 0;
  const loaded: VipZipFile[] = [];
  const nested: VipZipFile[] = [];
  for (const entry of entries) {
    const filePath = safePath(entry.name);
    if (!filePath) continue;
    const nestedZip = isNestedZip(filePath);
    if (!nestedZip && !ALLOWED_FILE.test(filePath)) continue;
    const bytes = await entry.async("uint8array");
    uncompressed += bytes.byteLength;
    if (uncompressed > MAX_UNCOMPRESSED_BYTES) {
      throw new Error("That zip is too large to import.");
    }
    if (nestedZip) {
      if (depth >= MAX_ZIP_DEPTH) {
        throw new Error("That zip is nested too deeply to import.");
      }
      nested.push({ path: filePath, bytes });
      continue;
    }
    loaded.push({ path: filePath, bytes });
  }

  for (const child of nested) {
    const inner = await filesFromZip(child.bytes, depth + 1);
    uncompressed -= child.bytes.byteLength;
    const prefix = child.path.replace(/\.zip$/i, "");
    for (const file of inner) {
      uncompressed += file.bytes.byteLength;
      if (uncompressed > MAX_UNCOMPRESSED_BYTES) {
        throw new Error("That zip is too large to import.");
      }
      if (loaded.length >= MAX_ENTRIES) {
        throw new Error("That zip has too many files to import.");
      }
      loaded.push({ path: `${prefix}/${file.path}`, bytes: file.bytes });
    }
  }

  if (loaded.length === 0) {
    if (depth > 0) return [];
    throw new Error("The zip does not contain a skill file.");
  }

  return stripSingleRootDirectory(loaded);
}

function stripSingleRootDirectory(loaded: VipZipFile[]) {
  const directories = new Set<string>();
  for (const file of loaded) {
    const [top, ...rest] = file.path.split("/");
    if (!top || rest.length === 0 || ASSET_DIRECTORIES.has(top.toLowerCase())) continue;
    directories.add(top);
  }

  if (directories.size === 1) {
    const directory = [...directories][0] ?? "";
    return loaded.flatMap((file) => {
      if (!file.path.startsWith(`${directory}/`)) return [];
      return [{ path: file.path.slice(directory.length + 1), bytes: file.bytes }];
    });
  }

  return loaded;
}

export async function skillsFromZip(data: ArrayBuffer | Uint8Array) {
  return [skillFromDirectory("", await filesFromZip(data))];
}

type ZipPart =
  | ArrayBuffer
  | Uint8Array
  | { name?: string; data: ArrayBuffer | Uint8Array };

function zipPart(part: ZipPart) {
  if (part instanceof ArrayBuffer || ArrayBuffer.isView(part)) {
    return { name: "", data: part };
  }
  return { name: part.name?.trim() ?? "", data: part.data };
}

function rootedZipPath(zipName: string, filePath: string) {
  const root = zipPackageName(zipName);
  if (!root || root.includes("/") || root.includes("..")) return filePath;
  if (filePath === root || filePath.startsWith(`${root}/`)) return filePath;
  return `${root}/${filePath}`;
}

export async function pluginFromZips(parts: ZipPart[]) {
  if (parts.length === 0) {
    throw new Error("Choose at least one zip.");
  }

  const merged = new Map<string, Uint8Array>();
  let uncompressed = 0;
  for (const part of parts) {
    const source = zipPart(part);
    const files = await filesFromZip(source.data);
    for (const file of files) {
      file.path = rootedZipPath(source.name, file.path);
      const previous = merged.get(file.path);
      if (previous) uncompressed -= previous.byteLength;
      uncompressed += file.bytes.byteLength;
      if (merged.size - (previous ? 1 : 0) + 1 > MAX_ENTRIES) {
        throw new Error("That plugin has too many files to import.");
      }
      if (uncompressed > MAX_UNCOMPRESSED_BYTES) {
        throw new Error("That plugin is too large to import.");
      }
      merged.set(file.path, file.bytes);
    }
  }

  if (merged.size === 0) {
    throw new Error("The zip files do not contain a skill package.");
  }

  return skillFromDirectory(
    "",
    [...merged.entries()].map(([path, bytes]) => ({ path, bytes })),
  );
}

export function isZipFile(file: File) {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".zip") ||
    file.type === "application/zip" ||
    file.type === "application/x-zip-compressed"
  );
}
