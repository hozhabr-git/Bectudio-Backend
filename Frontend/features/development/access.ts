import { catalogAgentSlugForKey } from "@/features/agents/catalog/schema";
import type { CatalogAgentKey } from "@/features/agents/catalog/types";

export const DEVELOPMENT_USER_BRAND_NAME = "development-user";

export function isDevelopmentUserBrand(name: string | null | undefined) {
  return name?.trim().toLowerCase() === DEVELOPMENT_USER_BRAND_NAME;
}

const STUDIO_KINDS: Array<{
  label: string;
  runtime: CatalogAgentKey | null;
  pattern: RegExp;
}> = [
  { label: "Video", runtime: "VIDEO_GENERATOR", pattern: /video|director|film/ },
  { label: "Campaign", runtime: "CAMPAIGN_MAKER", pattern: /campaign/ },
  { label: "Social", runtime: null, pattern: /social/ },
  { label: "Story", runtime: "STORY_TELLER", pattern: /story/ },
  { label: "Image", runtime: "IMAGE_GENERATOR", pattern: /image|visual|graphic|poster|photo/ },
];

export function studioKindForSkill(path: string, title = "") {
  const hay = `${path} ${title}`.toLowerCase();
  const match = STUDIO_KINDS.find((kind) => kind.pattern.test(hay));
  if (!match) {
    return { label: "Skill", runtime: null as CatalogAgentKey | null, studioSlug: null as string | null };
  }
  return {
    label: match.label,
    runtime: match.runtime,
    studioSlug: match.runtime ? catalogAgentSlugForKey(match.runtime) : null,
  };
}

export function chosenSkillFile(
  files: ReadonlyArray<{ path: string; content: string }>,
  preferred = "",
) {
  const skills = files.filter(
    (file) => file.path === "SKILL.md" || file.path.endsWith("/SKILL.md"),
  );
  const wanted = preferred.trim().toLowerCase();
  if (wanted) {
    const match = skills.find(
      (file) => skillDisplayName(file.path, file.content).trim().toLowerCase() === wanted,
    );
    if (match) return match;
  }
  return skills[0] ?? null;
}

export function chosenSkillName(
  files: ReadonlyArray<{ path: string; content: string }>,
  preferred = "",
) {
  const file = chosenSkillFile(files, preferred);
  return file ? skillDisplayName(file.path, file.content) : "";
}

export function skillPathForName(
  skills: ReadonlyArray<{ path: string; name: string }>,
  name: string,
) {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return "";
  return (
    skills.find((skill) => skill.name.trim().toLowerCase() === wanted)?.path ?? ""
  );
}

export function skillDisplayName(path: string, content = "") {
  const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  const named = frontmatter
    .match(/^name:\s*(.+)$/m)?.[1]
    ?.trim()
    .replace(/^["']|["']$/g, "")
    .trim();
  if (named) return named;
  const parts = path.split("/").filter(Boolean);
  const fileName = parts.at(-1) ?? path;
  const parent = parts.at(-2);
  if (fileName.toLowerCase() === "skill.md" && parent && parent !== "skills") return parent;
  return fileName;
}
