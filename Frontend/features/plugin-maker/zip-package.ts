import JSZip from "jszip";

import {
  inferUploadedTarget,
  slugifyPackageName,
  stripZipWrapper,
  type PluginMakerFile,
  type PreparedPackage,
  type PluginMakerKind,
  type PluginMakerPlatform,
} from "@/features/plugin-maker/schema";
import { DomainError } from "@/lib/errors";

export const MAX_PLUGIN_UPLOAD_BYTES = 300 * 1024 * 1024;

const TEXT_EXTENSIONS = new Set([
  "md",
  "txt",
  "json",
  "yaml",
  "yml",
  "toml",
  "html",
  "css",
  "py",
  "sh",
  "js",
  "ts",
  "svg",
]);

const ASSET_MEDIA: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  ico: "image/x-icon",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  mp4: "video/mp4",
  webm: "video/webm",
};

export type PluginMakerAsset = {
  path: string;
  mediaType: string;
  size: number;
};

export type UploadedAsset = PluginMakerAsset & {
  bytes: Uint8Array;
};

export type UploadedPackage = PreparedPackage & {
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
  assets: UploadedAsset[];
  omitted: string[];
};

export function assertUploadSize(file: { size: number }) {
  if (file.size > MAX_PLUGIN_UPLOAD_BYTES) {
    throw new DomainError("plugin_maker_package", "Files can be up to 300 MB.");
  }
}

export function safeUploadName(name: string) {
  const base = name.split(/[/\\]/).at(-1) ?? "file";
  const cleaned = base.replace(/[^\w.\- ]+/g, "").trim();
  return (cleaned || "file").slice(0, 120);
}

export function attachmentKind(name: string, givenType = "") {
  if (name.toLowerCase().endsWith(".zip")) return "zip" as const;
  const extension = name.split(".").at(-1)?.toLowerCase() ?? "";
  if (TEXT_EXTENSIONS.has(extension)) return "text" as const;
  if (extension in ASSET_MEDIA || givenType.toLowerCase().startsWith("image/")) return "asset" as const;
  return "skip" as const;
}

export function listPackageFolder<T extends { path: string }>(entries: T[], folder: string) {
  const prefix = folder ? `${folder}/` : "";
  const folders = new Map<string, number>();
  const files: T[] = [];
  for (const entry of entries) {
    if (prefix && !entry.path.startsWith(prefix)) continue;
    const rest = entry.path.slice(prefix.length);
    if (!rest) continue;
    const slash = rest.indexOf("/");
    if (slash === -1) {
      files.push(entry);
      continue;
    }
    const name = rest.slice(0, slash);
    const path = `${prefix}${name}`;
    folders.set(path, (folders.get(path) ?? 0) + 1);
  }
  return {
    folders: [...folders.entries()]
      .sort((left, right) => left[0].localeCompare(right[0]))
      .map(([path, count]) => ({
        path,
        name: path.split("/").at(-1) ?? path,
        count,
      })),
    files: [...files].sort((left, right) => left.path.localeCompare(right.path)),
  };
}

export function isDataDocument(name: string) {
  const extension = name.split(".").at(-1)?.toLowerCase() ?? "";
  return extension === "pdf" || extension === "doc" || extension === "docx";
}

export function attachmentMediaType(name: string, given = "") {
  if (given && given !== "application/octet-stream") return given;
  const extension = name.split(".").at(-1)?.toLowerCase() ?? "";
  return ASSET_MEDIA[extension] ?? "application/octet-stream";
}

const TEXT_BUDGET = 800_000;
const MAX_EDITABLE_FILES = 180;

function isSkillPath(path: string) {
  return path === "SKILL.md" || path.endsWith("/SKILL.md");
}

function isManifestPath(path: string) {
  return (
    path === "plugin.json" ||
    path.endsWith("/plugin.json") ||
    path === "manifest.json" ||
    path.endsWith("/manifest.json")
  );
}

function isReferencePath(path: string) {
  return path.startsWith("references/") || path.includes("/references/");
}

function hasPackageText(files: PluginMakerFile[]) {
  return files.some((file) => isSkillPath(file.path) || isManifestPath(file.path));
}

type ArchiveContents = {
  text: PluginMakerFile[];
  assets: UploadedAsset[];
  nested: { folder: string; bytes: Uint8Array }[];
};

async function readArchive(zip: JSZip): Promise<ArchiveContents> {
  const text: PluginMakerFile[] = [];
  const assets: UploadedAsset[] = [];
  const nested: { folder: string; bytes: Uint8Array }[] = [];
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const path = entry.name.replaceAll("\\", "/");
    const parts = path.split("/").filter(Boolean);
    if (
      parts.some(
        (part) =>
          part === ".." ||
          part === "__MACOSX" ||
          part.toLowerCase() === "node_modules",
      )
    ) {
      continue;
    }
    const clean = parts.join("/");
    const fileName = parts.at(-1) ?? "";
    const extension = fileName.includes(".")
      ? (fileName.split(".").at(-1) ?? "").toLowerCase()
      : "";
    if (extension === "zip") {
      const folder = fileName.replace(/\.zip$/i, "").trim() || "plugin";
      nested.push({ folder, bytes: await entry.async("uint8array") });
      continue;
    }
    if (TEXT_EXTENSIONS.has(extension)) {
      const content = await entry.async("string");
      if (content.includes("\0")) continue;
      text.push({ path: clean, content });
      continue;
    }
    if (!(extension in ASSET_MEDIA)) continue;
    const bytes = await entry.async("uint8array");
    assets.push({
      path: clean,
      mediaType: ASSET_MEDIA[extension] ?? "application/octet-stream",
      size: bytes.byteLength,
      bytes,
    });
  }
  const unwrapped = stripZipWrapper([
    ...text,
    ...assets.map((asset) => ({ path: asset.path, content: "" })),
  ]);
  const unwrappedText = unwrapped.filter((item) => item.content.length > 0);
  const unwrappedAssets = unwrapped.flatMap((item) => {
    if (item.content.length > 0) return [];
    const asset = assets.find(
      (candidate) => candidate.path === item.path || candidate.path.endsWith(`/${item.path}`),
    );
    if (!asset) return [];
    return [{ ...asset, path: item.path }];
  });
  return { text: unwrappedText, assets: unwrappedAssets, nested };
}

function withPrefix(path: string, prefix: string) {
  return prefix ? `${prefix}/${path}` : path;
}

function chooseEditableFiles(files: PluginMakerFile[]) {
  const skills = files.filter((file) => isSkillPath(file.path));
  const manifests = files.filter(
    (file) => isManifestPath(file.path) && !isReferencePath(file.path),
  );
  const references = files
    .filter((file) => isReferencePath(file.path) && !isSkillPath(file.path))
    .sort((left, right) => left.path.length - right.path.length || left.path.localeCompare(right.path));
  const rest = files.filter(
    (file) => !skills.includes(file) && !manifests.includes(file) && !references.includes(file),
  );
  const kept: PluginMakerFile[] = [];
  const omitted: string[] = [];
  const keptPaths = new Set<string>();
  let budget = TEXT_BUDGET;

  const take = (file: PluginMakerFile, force: boolean) => {
    if (keptPaths.has(file.path)) return;
    if (!force && (kept.length >= MAX_EDITABLE_FILES || file.content.length > budget)) {
      omitted.push(file.path);
      return;
    }
    let content = file.content;
    if (content.length > 60_000) {
      content = content.slice(0, 60_000);
      omitted.push(`${file.path} (shortened)`);
    }
    kept.push({ path: file.path, content });
    keptPaths.add(file.path);
    budget -= content.length;
  };

  for (const file of skills) take(file, true);
  for (const file of manifests) take(file, true);
  for (const file of references) take(file, false);
  for (const file of rest) take(file, false);
  return { kept, omitted, keptPaths };
}

function archiveAssets(files: PluginMakerFile[], keptPaths: Set<string>): UploadedAsset[] {
  const encoder = new TextEncoder();
  return files.flatMap((file) => {
    if (keptPaths.has(file.path)) return [];
    const bytes = encoder.encode(file.content);
    return [
      {
        path: file.path,
        mediaType: "text/plain",
        size: bytes.byteLength,
        bytes,
      },
    ];
  });
}

export async function readPluginZip(file: File): Promise<UploadedPackage> {
  if (!file.name.toLowerCase().endsWith(".zip")) {
    throw new DomainError("plugin_maker_package", "Upload a .zip skill or plugin.");
  }
  assertUploadSize(file);

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new DomainError("plugin_maker_package", "That zip could not be opened.");
  }

  const top = await readArchive(zip);
  let text = top.text;
  let assets = top.assets;
  if (!hasPackageText(text) && top.nested.length > 0) {
    text = [];
    assets = [];
    for (const nested of top.nested) {
      let inner: JSZip;
      try {
        inner = await JSZip.loadAsync(nested.bytes);
      } catch {
        continue;
      }
      const unpacked = await readArchive(inner);
      const folder = safeUploadName(nested.folder).replace(/ /g, "-");
      text.push(
        ...unpacked.text.map((item) => ({ ...item, path: withPrefix(item.path, folder) })),
      );
      assets.push(
        ...unpacked.assets.map((item) => ({ ...item, path: withPrefix(item.path, folder) })),
      );
    }
  }

  if (!hasPackageText(text)) {
    throw new DomainError(
      "plugin_maker_package",
      "The zip needs a skill or plugin text file, such as SKILL.md.",
    );
  }

  const editable = chooseEditableFiles(text);
  const storedText = archiveAssets(
    text.filter((item) => !editable.keptPaths.has(item.path)),
    editable.keptPaths,
  );
  const keptAssets = [...assets, ...storedText];
  const target = inferUploadedTarget([
    ...editable.kept.map((item) => item.path),
    ...keptAssets.map((item) => item.path),
  ]);
  const names = editable.kept.flatMap((item) => {
    if (!isManifestPath(item.path) || isReferencePath(item.path)) return [];
    try {
      const parsed = JSON.parse(item.content) as { name?: unknown };
      return typeof parsed.name === "string" && parsed.name.trim() ? [parsed.name.trim()] : [];
    } catch {
      return [];
    }
  });
  const uniqueNames = [...new Set(names)];
  const zipTitle = file.name.replace(/\.zip$/i, "").replace(/[-_]+/g, " ").trim();
  const title = (uniqueNames.length === 1 ? uniqueNames[0] : zipTitle || "Uploaded package").slice(0, 160);
  const skillCount = editable.kept.filter((item) => isSkillPath(item.path)).length;
  const referenceCount =
    text.filter((item) => isReferencePath(item.path)).length +
    assets.filter((item) => isReferencePath(item.path)).length;
  return {
    title,
    slug: slugifyPackageName(title),
    summary: `Uploaded from ${file.name}. ${skillCount} skills and ${referenceCount} reference files.`,
    files: editable.kept,
    kind: target.kind,
    platform: target.platform,
    assets: keptAssets,
    omitted: editable.omitted,
  };
}
