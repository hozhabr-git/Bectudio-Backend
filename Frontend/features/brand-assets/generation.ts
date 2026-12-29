import "server-only";
import { getBrainImageReferences } from "@/features/brain-attachments/queries";

import {
  extractHiggsfieldMentions,
  normalizeHiggsfieldElementName,
  parseHiggsfieldDataUrl,
} from "@/lib/video/prompt-tags";
import {
  buildSkillProjectRosterBlock,
  listSkillProjectAssetsForBrand,
  readSkillProjectAssetAsDataUrl,
  selectSkillProjectAssetsForMentions,
} from "@/features/agents/skills/project-assets";
import {
  promptMentionsLogo,
  selectCharacterAssetsForMentions,
  selectPatternAssetsForMentions,
  selectProductAssetsForMentions,
  selectProductAssetsForPrompt,
} from "@/features/brand-assets/selection";
import {
  brandIconsBucket,
  brandImageAssetsBucket,
  downloadBrandAssetAsBase64,
} from "@/features/brand-assets/storage";
import type {
  BrandImageReference,
  BrandImageReferenceRole,
  BrandCharacterAsset,
  BrandPatternAsset,
  BrandProductAsset,
} from "@/features/brand-assets/types";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";

type BrandAssetPaths = {
  name: string;
  icon_path: string | null;
  logo_source_path: string | null;
  pattern_path: string | null;
};

function parseBrandStillDataUrl(source: string): {
  mimeType: BrandImageReference["mimeType"];
  base64: string;
} | null {
  const parsed = parseHiggsfieldDataUrl(source);
  if (!parsed) return null;
  const mimeType: BrandImageReference["mimeType"] =
    parsed.contentType === "image/jpeg"
      ? "image/jpeg"
      : parsed.contentType === "image/webp"
        ? "image/webp"
        : "image/png";
  return {
    mimeType,
    base64: parsed.bytes.toString("base64"),
  };
}

function collectSkillProjectStills({
  brandName,
  prompt,
  limit = 15,
}: {
  brandName: string;
  prompt: string;
  limit?: number;
}): Array<{
  id: string;
  source: string;
  role: BrandImageReferenceRole;
}> {
  const selected = selectSkillProjectAssetsForMentions(
    listSkillProjectAssetsForBrand(brandName),
    prompt,
    limit,
  );
  return selected.map((asset) => ({
    id: asset.name,
    source: readSkillProjectAssetAsDataUrl(asset),
    role: asset.kind,
  }));
}

async function listBrandPatternAssets(
  brandId: string,
  fallbackPath?: string | null,
): Promise<BrandPatternAsset[]> {
  const admin = createAdminClient();
  try {
    const { data, error } = await admin
      .from("brand_pattern_assets")
      .select(
        "id, brand_id, name, image_path, prompt_hint, trigger_terms, is_active",
      )
      .eq("brand_id", brandId)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .returns<BrandPatternAsset[]>();
    if (error) throw error;
    if ((data ?? []).length > 0) return data ?? [];
  } catch (error) {
    if (
      !isMissingTableError(error) &&
      !isMissingRelationInSchemaCacheError(error)
    ) {
      throw error;
    }
  }
  if (!fallbackPath) return [];
  return [
    {
      id: `${brandId}-legacy-pattern`,
      brand_id: brandId,
      name: "pattern",
      image_path: fallbackPath,
      prompt_hint: null,
      trigger_terms: [],
      is_active: true,
    },
  ];
}

export async function getBrandImageReferences({
  brandId,
  prompt,
}: {
  brandId: string;
  prompt: string;
}): Promise<BrandImageReference[]> {
  const admin = createAdminClient();
  const brandResult = await admin
    .from("brands")
    .select("name, icon_path, logo_source_path, pattern_path")
    .eq("id", brandId)
    .single<BrandAssetPaths>();
  if (brandResult.error) throw brandResult.error;

  const [charactersResult, productsResult, patternAssets] = await Promise.all([
    admin
      .from("brand_character_assets")
      .select(
        "id, brand_id, name, image_path, prompt_hint, trigger_terms, is_active",
      )
      .eq("brand_id", brandId)
      .eq("is_active", true)
      .returns<BrandCharacterAsset[]>(),
    admin
      .from("brand_product_assets")
      .select(
        "id, brand_id, name, sku, image_path, prompt_hint, trigger_terms, is_active",
      )
      .eq("brand_id", brandId)
      .eq("is_active", true)
      .returns<BrandProductAsset[]>(),
    listBrandPatternAssets(brandId, brandResult.data.pattern_path),
  ]);

  if (charactersResult.error) throw charactersResult.error;
  if (productsResult.error) throw productsResult.error;

  const selectedCharacters = selectCharacterAssetsForMentions(
    charactersResult.data ?? [],
    prompt,
    4,
  );
  const selectedProducts = selectProductAssetsForPrompt(
    productsResult.data ?? [],
    prompt,
    2,
  );
  const mentionedPatterns = selectPatternAssetsForMentions(
    patternAssets,
    prompt,
    4,
  );
  const selectedPatterns =
    mentionedPatterns.length > 0
      ? mentionedPatterns
      : patternAssets.length === 1
        ? patternAssets
        : [];
  const projectStills = collectSkillProjectStills({
    brandName: brandResult.data.name,
    prompt,
    limit: 4,
  });
  const claimedNames = new Set(
    projectStills.map((still) => normalizeHiggsfieldElementName(still.id)),
  );
  const descriptors: Array<{
    role: BrandImageReference["role"];
    name: string;
    bucket: typeof brandIconsBucket | typeof brandImageAssetsBucket;
    storagePath: string;
    promptHint: string | null;
  }> = [];

  const logoSourcePath =
    brandResult.data.logo_source_path ?? brandResult.data.icon_path;
  if (logoSourcePath && !claimedNames.has("logo") && !claimedNames.has("brandlogo")) {
    descriptors.push({
      role: "logo",
      name: "Brand logo",
      bucket: brandResult.data.logo_source_path
        ? brandImageAssetsBucket
        : brandIconsBucket,
      storagePath: logoSourcePath,
      promptHint: null,
    });
  }
  for (const pattern of selectedPatterns) {
    if (claimedNames.has(normalizeHiggsfieldElementName(pattern.name))) continue;
    descriptors.push({
      role: "pattern",
      name: pattern.name,
      bucket: brandImageAssetsBucket,
      storagePath: pattern.image_path,
      promptHint: pattern.prompt_hint,
    });
  }
  for (const character of selectedCharacters) {
    if (claimedNames.has(normalizeHiggsfieldElementName(character.name))) continue;
    descriptors.push({
      role: "character",
      name: character.name,
      bucket: brandImageAssetsBucket,
      storagePath: character.image_path,
      promptHint: character.prompt_hint,
    });
  }
  for (const product of selectedProducts) {
    if (claimedNames.has(normalizeHiggsfieldElementName(product.name))) continue;
    descriptors.push({
      role: "product",
      name: product.name,
      bucket: brandImageAssetsBucket,
      storagePath: product.image_path,
      promptHint: product.prompt_hint,
    });
  }

  const storageReferences = await Promise.all(
    descriptors.slice(0, Math.max(0, 4 - projectStills.length)).map(
      async (descriptor) => ({
        role: descriptor.role,
        name: descriptor.name,
        mimeType: "image/png" as const,
        base64: await downloadBrandAssetAsBase64({
          bucket: descriptor.bucket,
          storagePath: descriptor.storagePath,
        }),
        promptHint: descriptor.promptHint,
      }),
    ),
  );
  const projectReferences = projectStills.flatMap((still) => {
    const parsed = parseBrandStillDataUrl(still.source);
    if (!parsed) return [];
    return [
      {
        role: still.role,
        name: still.id,
        mimeType: parsed.mimeType,
        base64: parsed.base64,
        promptHint: null,
      } satisfies BrandImageReference,
    ];
  });
  const brainReferences = await getBrainImageReferences(brandId,prompt);
  const names = new Set(brainReferences.map(reference=>reference.name.trim().toLowerCase()));
  return [...brainReferences,...projectReferences,...storageReferences].filter((reference,index)=>index<brainReferences.length||!names.has(reference.name.trim().toLowerCase())).slice(0,4);
}

export function buildBrandImageReferenceInstructions(
  references: BrandImageReference[],
): string {
  if (references.length === 0) return "";
  const lines = references.map((reference, index) => {
    const number = index + 1;
    if (reference.role === "logo") {
      return `Reference ${number} is the exact brand logo. Preserve its geometry, typography, colors, and proportions; never invent or misspell logo text.`;
    }
    if (reference.role === "pattern") {
      return `Reference ${number} is the official brand pattern. Preserve its motif and palette, and integrate it into one or more coherent, continuous surfaces in the depicted environment, such as a wall, floor, counter, fabric, architectural panel, or spatial backdrop. The pattern must obey the surface's perspective, scale, lighting, shadows, curvature, material texture, and occlusion. Never render it as an isolated blob, floating graphic, sticker, decal, corner flourish, border, or pasted overlay. If the scene has no literal physical environment, use it as a continuous backdrop with visible spatial depth, never as a detached ornament.`;
    }
    if (reference.role === "character") {
      const hint = reference.promptHint
        ? ` Art direction: ${reference.promptHint}`
        : "";
      return `Reference ${number} is the official brand character ${JSON.stringify(reference.name)}. Preserve its face, silhouette, costume, colors, proportions, and defining features.${hint}`;
    }
    if (
      reference.role === "reference" &&
      /product-size|(?:^|-)size$/i.test(reference.name)
    ) {
      return `Reference ${number} is a product size sample ${JSON.stringify(reference.name)}. These samples are the scale side. Observe only the size of the product in this sample and match that scale before generating, editing, or making any new image. The hand is a size guide only. Do not copy the hand, person, scene, background, or product appearance from this sample.`;
    }
    if (reference.role === "reference") {
      return `Reference ${number} is a brand visual reference ${JSON.stringify(reference.name)}. Use it for composition, lighting, environment, or mood. Do not treat it as a character or product identity unless the user named that subject.`;
    }
    const hint = reference.promptHint ? ` Art direction: ${reference.promptHint}` : "";
    return `Reference ${number} is the exact product ${JSON.stringify(reference.name)}. Preserve its packaging, silhouette, labels, colors, and proportions.${hint}`;
  });
  return [
    "Attached brand image reference contract:",
    ...lines,
    "Use references as identity constraints, not as a request to copy their original background or camera angle.",
  ].join("\n");
}

export async function collectBrandVideoReferences({
  brandId,
  prompt,
}: {
  brandId: string;
  prompt: string;
}): Promise<{
  stills: Array<{
    id: string;
    source: string;
    role?: BrandImageReferenceRole;
  }>;
}> {
  const admin = createAdminClient();
  const brandResult = await admin
    .from("brands")
    .select("name, icon_path, logo_source_path, pattern_path")
    .eq("id", brandId)
    .single<BrandAssetPaths>();
  if (brandResult.error) throw brandResult.error;

  const [charactersResult, productsResult, patternAssets] = await Promise.all([
    admin
      .from("brand_character_assets")
      .select(
        "id, brand_id, name, image_path, prompt_hint, trigger_terms, is_active",
      )
      .eq("brand_id", brandId)
      .eq("is_active", true)
      .returns<BrandCharacterAsset[]>(),
    admin
      .from("brand_product_assets")
      .select(
        "id, brand_id, name, sku, image_path, prompt_hint, trigger_terms, is_active",
      )
      .eq("brand_id", brandId)
      .eq("is_active", true)
      .returns<BrandProductAsset[]>(),
    listBrandPatternAssets(brandId, brandResult.data.pattern_path),
  ]);

  if (charactersResult.error) throw charactersResult.error;
  if (productsResult.error) throw productsResult.error;

  const hasElementTags =
    extractHiggsfieldMentions(prompt).elements.length > 0;
  const projectStills = collectSkillProjectStills({
    brandName: brandResult.data.name,
    prompt,
  });
  const claimedNames = new Set(
    projectStills.map((still) => normalizeHiggsfieldElementName(still.id)),
  );
  const descriptors: Array<{
    id: string;
    role: BrandImageReferenceRole;
    bucket: typeof brandIconsBucket | typeof brandImageAssetsBucket;
    storagePath: string;
  }> = [];
  const logoSourcePath =
    brandResult.data.logo_source_path ?? brandResult.data.icon_path;
  if (
    logoSourcePath &&
    !claimedNames.has("logo") &&
    !claimedNames.has("brandlogo") &&
    (hasElementTags || promptMentionsLogo(prompt))
  ) {
    descriptors.push({
      id: "logo",
      role: "logo",
      bucket: brandResult.data.logo_source_path
        ? brandImageAssetsBucket
        : brandIconsBucket,
      storagePath: logoSourcePath,
    });
  }
  for (const pattern of selectPatternAssetsForMentions(
    patternAssets,
    prompt,
    8,
  )) {
    if (claimedNames.has(normalizeHiggsfieldElementName(pattern.name))) continue;
    descriptors.push({
      id: pattern.name,
      role: "pattern",
      bucket: brandImageAssetsBucket,
      storagePath: pattern.image_path,
    });
  }
  for (const product of selectProductAssetsForMentions(
    productsResult.data ?? [],
    prompt,
    8,
  )) {
    if (claimedNames.has(normalizeHiggsfieldElementName(product.name))) continue;
    descriptors.push({
      id: product.name,
      role: "product",
      bucket: brandImageAssetsBucket,
      storagePath: product.image_path,
    });
  }
  for (const character of selectCharacterAssetsForMentions(
    charactersResult.data ?? [],
    prompt,
    8,
  )) {
    if (claimedNames.has(normalizeHiggsfieldElementName(character.name))) continue;
    descriptors.push({
      id: character.name,
      role: "character",
      bucket: brandImageAssetsBucket,
      storagePath: character.image_path,
    });
  }

  const storageStills = await Promise.all(
    descriptors
      .slice(0, Math.max(0, 15 - projectStills.length))
      .map(async (descriptor) => ({
        id: descriptor.id,
        role: descriptor.role,
        source: `data:image/png;base64,${await downloadBrandAssetAsBase64({
          bucket: descriptor.bucket,
          storagePath: descriptor.storagePath,
        })}`,
      })),
  );
  const brainReferences = await getBrainImageReferences(brandId, prompt);
  const brainStills = brainReferences.map(reference => ({ id: reference.name, source: `data:${reference.mimeType};base64,${reference.base64}`, role: reference.role }));
  const names = new Set(brainStills.map(still => still.id.trim().toLowerCase()));
  return {
    stills: [...brainStills, ...projectStills.filter(still => !names.has(still.id.trim().toLowerCase())), ...storageStills.filter(still => !names.has(still.id.trim().toLowerCase()))].slice(0, 15),
  };
}

export function stillsToImageInputReferences(
  stills: Array<{
    id?: string;
    source: string;
    role?: BrandImageReferenceRole;
  }>,
  limit = 4,
) {
  return stills.flatMap((still) => {
    const parsed = parseBrandStillDataUrl(still.source);
    if (!parsed) return [];
    return [{ ...parsed, id: still.id, role: still.role }];
  }).slice(0, Math.max(0, limit));
}

function rosterTag(name: string) {
  const tag = name.replace(/[^A-Za-z0-9_-]+/g, "");
  if (!tag || !/^[A-Za-z]/.test(tag)) return "";
  return tag.slice(0, 64);
}

export type BrandVisualRosterItem = {
  name: string;
  prompt_hint?: string | null;
  sku?: string | null;
  trigger_terms?: string[] | null;
};

function rosterItemLine(item: BrandVisualRosterItem) {
  const tag = rosterTag(item.name);
  if (!tag) return "";
  const details = [
    item.sku?.trim() ? `SKU ${item.sku.trim()}` : "",
    item.prompt_hint?.trim() ?? "",
    Array.isArray(item.trigger_terms) && item.trigger_terms.length > 0
      ? `also: ${item.trigger_terms.filter((term) => term.trim()).join(", ")}`
      : "",
  ].filter(Boolean);
  return details.length > 0 ? `- @${tag} (${details.join("; ")})` : `- @${tag}`;
}

function rosterSection(label: string, items: BrandVisualRosterItem[]) {
  const lines = items.map(rosterItemLine).filter(Boolean);
  return lines.length > 0 ? `${label}:\n${lines.join("\n")}` : "";
}

export function formatBrandVisualRoster({
  characters,
  patterns,
  products,
}: {
  characters: BrandVisualRosterItem[];
  patterns: BrandVisualRosterItem[];
  products: BrandVisualRosterItem[];
}): string {
  const sections = [
    rosterSection("Characters", characters),
    rosterSection("Patterns", patterns),
    rosterSection("Products", products),
  ].filter(Boolean);
  if (sections.length === 0) return "";
  return [
    "Brand visual files bound to this brand. Copy a tag into the generation prompt when that file is used; the runtime attaches the matching file as an API reference. Never invent tags. If the user named one of these files, that identity is already chosen — do not ask which character, product, or pattern to use.",
    ...sections,
  ].join("\n");
}

export async function resolveBrandVisualRoster({
  brandId,
  brandName,
}: {
  brandId: string;
  brandName?: string;
}): Promise<string> {
  const admin = createAdminClient();
  const brandResult = await admin
    .from("brands")
    .select("name, pattern_path")
    .eq("id", brandId)
    .maybeSingle<{ name: string; pattern_path: string | null }>();
  if (brandResult.error) throw brandResult.error;

  const [charactersResult, productsResult, patternAssets] = await Promise.all([
    admin
      .from("brand_character_assets")
      .select("name, prompt_hint, trigger_terms, is_active")
      .eq("brand_id", brandId)
      .eq("is_active", true)
      .returns<
        Array<{
          name: string;
          prompt_hint: string | null;
          trigger_terms: string[] | null;
          is_active: boolean;
        }>
      >(),
    admin
      .from("brand_product_assets")
      .select("name, sku, prompt_hint, trigger_terms, is_active")
      .eq("brand_id", brandId)
      .eq("is_active", true)
      .returns<
        Array<{
          name: string;
          sku: string | null;
          prompt_hint: string | null;
          trigger_terms: string[] | null;
          is_active: boolean;
        }>
      >(),
    listBrandPatternAssets(brandId, brandResult.data?.pattern_path),
  ]);

  if (charactersResult.error) throw charactersResult.error;
  if (productsResult.error) throw productsResult.error;

  const roster = formatBrandVisualRoster({
    characters: charactersResult.data ?? [],
    patterns: patternAssets,
    products: productsResult.data ?? [],
  });
  if (roster) return roster;

  return brandName ? buildSkillProjectRosterBlock(brandName) : "";
}
