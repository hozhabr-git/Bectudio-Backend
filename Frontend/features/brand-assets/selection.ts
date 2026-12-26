import type {
  BrandCharacterAsset,
  BrandPatternAsset,
  BrandProductAsset,
} from "@/features/brand-assets/types";

const genericProductTerms = [
  "product",
  "packshot",
  "packaging",
  "محصول",
  "بسته بندی",
  "بسته‌بندی",
];

const genericCharacterTerms = [
  "character",
  "mascot",
  "brand character",
  "کاراکتر",
  "شخصیت",
  "مسکات",
];

const genericPatternTerms = [
  "pattern",
  "motif",
  "print",
  "الگو",
  "پترن",
];

function normalize(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("fa")
    .replace(/[\u200c\u200f\u202a-\u202e]/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function includesTerm(prompt: string, value: string | null): boolean {
  if (!value) return false;
  const term = normalize(value);
  return term.length >= 2 && ` ${prompt} `.includes(` ${term} `);
}

export function selectProductAssetsForPrompt(
  assets: BrandProductAsset[],
  rawPrompt: string,
  limit = 2,
): BrandProductAsset[] {
  const prompt = normalize(rawPrompt);
  const active = assets.filter((asset) => asset.is_active);

  const ranked = active
    .map((asset, index) => {
      let score = 0;
      if (includesTerm(prompt, asset.name)) score += 6;
      if (includesTerm(prompt, asset.sku)) score += 8;
      for (const trigger of asset.trigger_terms) {
        if (includesTerm(prompt, trigger)) score += 3;
      }
      return { asset, index, score };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index);

  if (ranked.length > 0) {
    return ranked.slice(0, Math.max(0, limit)).map(({ asset }) => asset);
  }

  const asksForGenericProduct = genericProductTerms.some((term) =>
    includesTerm(prompt, term),
  );
  return asksForGenericProduct && active.length === 1
    ? active.slice(0, Math.max(0, limit))
    : [];
}

export function selectCharacterAssetsForPrompt(
  assets: BrandCharacterAsset[],
  rawPrompt: string,
  limit = 1,
): BrandCharacterAsset[] {
  const prompt = normalize(rawPrompt);
  const active = assets.filter((asset) => asset.is_active);
  const ranked = active
    .map((asset, index) => {
      let score = includesTerm(prompt, asset.name) ? 6 : 0;
      for (const trigger of asset.trigger_terms) {
        if (includesTerm(prompt, trigger)) score += 3;
      }
      return { asset, index, score };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index);

  if (ranked.length > 0) {
    return ranked.slice(0, Math.max(0, limit)).map(({ asset }) => asset);
  }

  const asksForGenericCharacter = genericCharacterTerms.some((term) =>
    includesTerm(prompt, term),
  );
  return asksForGenericCharacter && active.length === 1
    ? active.slice(0, Math.max(0, limit))
    : [];
}

function normalizeAssetKey(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function assetMatchesAtMention(assetName: string, mention: string) {
  const assetKey = normalizeAssetKey(assetName);
  const mentionKey = normalizeAssetKey(mention);
  return Boolean(assetKey) && assetKey === mentionKey;
}

function mentionsFromPrompt(prompt: string) {
  const mentions: string[] = [];
  const seen = new Set<string>();
  for (const match of prompt.matchAll(
    /(^|[\s,.;:!?()[\]{}"'`])@([A-Za-z][A-Za-z0-9_-]{0,63})(?=$|[\s,.;:!?()[\]{}"'`])/g,
  )) {
    const name = match[2];
    const key = normalizeAssetKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    mentions.push(name);
  }
  return mentions;
}

function mergeUniqueAssets<T extends { id: string }>(assets: T[], limit: number) {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const asset of assets) {
    if (seen.has(asset.id)) continue;
    seen.add(asset.id);
    merged.push(asset);
    if (merged.length >= limit) break;
  }
  return merged;
}

export function selectCharacterAssetsForMentions(
  assets: BrandCharacterAsset[],
  prompt: string,
  limit = 15,
): BrandCharacterAsset[] {
  const mentions = mentionsFromPrompt(prompt);
  const mentioned = assets.filter(
    (asset) =>
      asset.is_active &&
      mentions.some(
        (mention) =>
          assetMatchesAtMention(asset.name, mention) ||
          asset.trigger_terms.some((term) => assetMatchesAtMention(term, mention)),
      ),
  );
  return mergeUniqueAssets(
    [...mentioned, ...selectCharacterAssetsForPrompt(assets, prompt, limit)],
    limit,
  );
}

export function selectPatternAssetsForPrompt(
  assets: BrandPatternAsset[],
  rawPrompt: string,
  limit = 8,
): BrandPatternAsset[] {
  const prompt = normalize(rawPrompt);
  const active = assets.filter((asset) => asset.is_active);
  const ranked = active
    .map((asset, index) => {
      let score = includesTerm(prompt, asset.name) ? 6 : 0;
      for (const trigger of asset.trigger_terms) {
        if (includesTerm(prompt, trigger)) score += 3;
      }
      return { asset, index, score };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index);

  if (ranked.length > 0) {
    return ranked.slice(0, Math.max(0, limit)).map(({ asset }) => asset);
  }

  const asksForGenericPattern = genericPatternTerms.some((term) =>
    includesTerm(prompt, term),
  );
  return asksForGenericPattern
    ? active.slice(0, Math.max(0, limit))
    : [];
}

export function selectPatternAssetsForMentions(
  assets: BrandPatternAsset[],
  prompt: string,
  limit = 15,
): BrandPatternAsset[] {
  const mentions = mentionsFromPrompt(prompt);
  const genericMention = mentions.some((mention) => {
    const key = normalizeAssetKey(mention);
    return key === "pattern" || key === "brandpattern";
  });
  const mentioned = assets.filter(
    (asset) =>
      asset.is_active &&
      (genericMention ||
        mentions.some(
          (mention) =>
            assetMatchesAtMention(asset.name, mention) ||
            asset.trigger_terms.some((term) =>
              assetMatchesAtMention(term, mention),
            ),
        )),
  );
  return mergeUniqueAssets(
    [...mentioned, ...selectPatternAssetsForPrompt(assets, prompt, limit)],
    limit,
  );
}

export function selectProductAssetsForMentions(
  assets: BrandProductAsset[],
  prompt: string,
  limit = 15,
): BrandProductAsset[] {
  const mentions = mentionsFromPrompt(prompt);
  const mentioned = assets.filter(
    (asset) =>
      asset.is_active &&
      mentions.some(
        (mention) =>
          assetMatchesAtMention(asset.name, mention) ||
          (asset.sku ? assetMatchesAtMention(asset.sku, mention) : false) ||
          asset.trigger_terms.some((term) => assetMatchesAtMention(term, mention)),
      ),
  );
  return mergeUniqueAssets(
    [...mentioned, ...selectProductAssetsForPrompt(assets, prompt, limit)],
    limit,
  );
}

export function promptMentionsLogo(prompt: string) {
  return mentionsFromPrompt(prompt).some((mention) => {
    const key = normalizeAssetKey(mention);
    return key === "logo" || key === "brandlogo";
  });
}

export function promptMentionsPattern(prompt: string) {
  return mentionsFromPrompt(prompt).some((mention) => {
    const key = normalizeAssetKey(mention);
    return key === "pattern" || key === "brandpattern";
  });
}

export function parseProductTriggerTerms(rawValue: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const rawTerm of rawValue.split(/[,\n]/)) {
    const term = rawTerm.trim().slice(0, 80);
    const key = normalize(term);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(term);
    if (result.length === 20) break;
  }
  return result;
}
