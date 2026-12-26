import "server-only";

import { isCatalogAgentKey } from "@/features/agents/catalog/schema";
import { getAgentSkillPrompt } from "@/features/agents/skills";
import {
  listSkillProjectAssets,
  listSkillProjects,
  resolveSkillProjectForBrand,
} from "@/features/agents/skills/project-assets";
import { listVipSkillFiles, vipSkillPackageContext } from "@/features/agents/skills/vip-files";
import { inferZipGroup, zipPackageStem } from "@/features/admin/skill-lines/zip-skills";
import { brandHostSlug, tenantHostLabel } from "@/features/tenant/host";
import { cookies } from "next/headers";

import { ACCESS_COOKIE } from "@/lib/api";
import { backendFetch } from "@/lib/backend/api";

export type SkillLineBrand = {
  id: string;
  name: string;
  slug: string;
  host: string;
};

export type SkillLineAgent = {
  key: string;
  name: string;
  service: string;
  generalReady: boolean;
  vipBody: string | null;
  vipUpdatedAt: string | null;
  assigned: boolean;
  assetCount: number;
  runtimeAgentKey: string;
  pluginKey: string | null;
  pluginName: string | null;
  zipGroup: string | null;
  studio: boolean;
};

export type GeneralSkillProject = {
  key: string;
  name: string;
  brandNames: string[];
  assetCount: number;
  activeForBrand: boolean;
};

export type SkillLineWorkspace = {
  storageReady: boolean;
  brands: SkillLineBrand[];
  selectedBrand: SkillLineBrand | null;
  agents: SkillLineAgent[];
  generalProjects: GeneralSkillProject[];
};

type StoredVipSkill = {
  key: string;
  name: string;
  service: string;
  body: string;
  updatedAt: string | null;
  runtimeAgentKey: string;
  pluginKey: string | null;
  pluginName: string | null;
  studio: boolean;
  brandIds: string[];
};

function zipGroupForSkill(agentKey: string, stored: string | null | undefined) {
  const saved = stored?.trim() ?? "";
  const hint = vipSkillPackageContext(agentKey);
  if (!hint || hint.packages.length === 0) return saved || null;
  const known = hint.packages.find(
    (pkg) => zipPackageStem(pkg) === zipPackageStem(saved),
  );
  if (known) return known;
  return (
    inferZipGroup(hint.folder || saved, hint.packages, hint.owners) ||
    saved ||
    null
  );
}

export async function getSkillLineWorkspace(
  selectedBrandId?: string,
): Promise<SkillLineWorkspace> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const [brandResult, skillResult] = token
    ? await Promise.all([
        backendFetch<Array<{ id: string; name: string }>>(
          "admin/brands?sortBy=name&sortOrder=ASC&page=1&limit=100",
          { token },
        ),
        backendFetch<StoredVipSkill[]>("admin/vip-skills", { token }),
      ])
    : [null, null];
  const brands = (brandResult?.ok ? brandResult.data ?? [] : []).map((brand) => {
    const slug = brandHostSlug(brand.name);
    return {
      id: brand.id,
      name: brand.name,
      slug,
      host: slug ? tenantHostLabel(slug) : "",
    };
  });
  const selectedBrand = brands.find((brand) => brand.id === selectedBrandId) ?? null;
  const stored = skillResult?.ok ? skillResult.data ?? [] : [];
  const files = listVipSkillFiles();
  const fileByKey = new Map(files.map((file) => [file.key, file]));
  const vipByKey = new Map(stored.map((skill) => [skill.key, skill]));
  const assigned = new Set(
    selectedBrand
      ? stored.filter((skill) => skill.brandIds.includes(selectedBrand.id)).map((skill) => skill.key)
      : [],
  );
  const agents: SkillLineAgent[] = [...vipByKey.keys()].flatMap((key) => {
    const row = vipByKey.get(key);
    const file = fileByKey.get(key);
    const body = row?.body ?? file?.body ?? "";
    if (!body.trim()) return [];
    return [
      {
        key,
        name: row?.name || file?.name || key,
        service: row?.service || file?.service || key.toLowerCase(),
        generalReady: isCatalogAgentKey(key) && getAgentSkillPrompt(key).length > 0,
        vipBody: body,
        vipUpdatedAt: row?.updatedAt ?? null,
        assigned: assigned.has(key),
        assetCount: file?.assetCount ?? 0,
        runtimeAgentKey: row?.runtimeAgentKey?.trim() || "SECURE_CHAT",
        pluginKey: row?.pluginKey?.trim() || null,
        pluginName: row?.pluginName?.trim() || null,
        zipGroup: zipGroupForSkill(key, null),
        studio: row?.studio === true,
      },
    ];
  });
  agents.sort((left, right) => left.name.localeCompare(right.name));

  const matchedGeneralKey = selectedBrand
    ? resolveSkillProjectForBrand(selectedBrand.name)?.key ?? null
    : null;
  const generalProjects = listSkillProjects()
    .map((project) => ({
      key: project.key,
      name: project.name,
      brandNames: project.brandNames,
      assetCount: listSkillProjectAssets(project.key).length,
      activeForBrand: project.key === matchedGeneralKey,
    }))
    .sort((left, right) => {
      if (left.activeForBrand !== right.activeForBrand) {
        return left.activeForBrand ? -1 : 1;
      }
      return left.name.localeCompare(right.name);
    });

  return {
    storageReady: Boolean(brandResult?.ok && skillResult?.ok),
    brands,
    selectedBrand,
    agents,
    generalProjects,
  };
}
