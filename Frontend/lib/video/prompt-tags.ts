const RESERVED_AT_TAGS = new Set([
  "character",
  "style",
  "motion",
  "audio",
]);

const MENTION_PATTERN =
  /(^|[\s,.;:!?()[\]{}"'`])@([A-Za-z][A-Za-z0-9_-]{0,63})(?=$|[\s,.;:!?()[\]{}"'`])/g;

const ELEMENT_UUID_TOKEN = /<<<[0-9a-f-]{36}>>>/gi;

export type HiggsfieldElementRef = {
  id: string;
  name: string;
  status?: string;
  category?: string;
};

export type HiggsfieldPromptMentions = {
  tags: string[];
  elements: string[];
};

export type HiggsfieldPromptBinding = "api" | "mcp";

export type HiggsfieldPromptMedia = {
  imageUrls: string[];
  videoUrls: string[];
  audioUrls: string[];
};

const DATA_URL_PATTERN =
  /data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+/gi;

export type HiggsfieldCollectedStill = {
  id: string;
  source: string;
};

export type HiggsfieldCollectedReferences = {
  stills: HiggsfieldCollectedStill[];
  names: string[];
};

export type HiggsfieldStillRef = {
  token: string;
  id: string;
  url: string;
};

const MEDIA_URL_PATTERN = /https?:\/\/[^\s"'<>]+/gi;
const MAX_IMAGE_URLS = 15;

export function extractHiggsfieldMentions(
  prompt: string,
): HiggsfieldPromptMentions {
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const match of prompt.matchAll(MENTION_PATTERN)) {
    const name = match[2];
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(name);
  }

  return {
    tags,
    elements: tags.filter((tag) => !isReservedHiggsfieldTag(tag)),
  };
}

export function hasHiggsfieldElementTags(prompt: string) {
  return extractHiggsfieldMentions(prompt).elements.length > 0;
}

export function isReservedHiggsfieldTag(tag: string) {
  const normalized = tag.trim().toLowerCase();
  if (RESERVED_AT_TAGS.has(normalized)) return true;
  return /^(image|video|audio)\d+$/.test(normalized);
}

export function isBuiltinHiggsfieldTag(tag: string) {
  return isReservedHiggsfieldTag(tag);
}

export function normalizeHiggsfieldElementName(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function stillIdFromUrl(url: string) {
  try {
    const path = decodeURIComponent(new URL(url).pathname);
    const base = path.split("/").filter(Boolean).pop() ?? "";
    return base.replace(/\.[a-z0-9]+$/i, "") || base;
  } catch {
    return "";
  }
}

export function higgsfieldStillsFromUrls(imageUrls: string[]): HiggsfieldStillRef[] {
  return imageUrls.slice(0, MAX_IMAGE_URLS).map((url, index) => ({
    token: `[Image${index + 1}]`,
    id: stillIdFromUrl(url) || `image${index + 1}`,
    url,
  }));
}

export function hasHiggsfieldReferenceMedia(media: HiggsfieldPromptMedia) {
  return (
    media.imageUrls.length > 0 ||
    media.videoUrls.length > 0 ||
    media.audioUrls.length > 0
  );
}

export function extractHiggsfieldMediaUrls(prompt: string): HiggsfieldPromptMedia {
  const imageUrls: string[] = [];
  const videoUrls: string[] = [];
  const audioUrls: string[] = [];
  const seen = new Set<string>();

  for (const raw of prompt.match(MEDIA_URL_PATTERN) ?? []) {
    const url = raw.replace(/[),.;]+$/g, "");
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const lower = url.toLowerCase();
    if (/\.(mp3|wav|m4a|aac|ogg)(\?|$)/.test(lower)) {
      audioUrls.push(url);
    } else if (/\.(mp4|mov|webm|m4v)(\?|$)/.test(lower)) {
      videoUrls.push(url);
    } else {
      imageUrls.push(url);
    }
  }

  return {
    imageUrls: imageUrls.slice(0, MAX_IMAGE_URLS),
    videoUrls,
    audioUrls,
  };
}

export function preserveHiggsfieldMediaUrls(prompt: string, sourcePrompt: string) {
  const have = extractHiggsfieldMediaUrls(prompt);
  const source = extractHiggsfieldMediaUrls(sourcePrompt);
  const missing = [
    ...source.imageUrls.filter((url) => !have.imageUrls.includes(url)),
    ...source.videoUrls.filter((url) => !have.videoUrls.includes(url)),
    ...source.audioUrls.filter((url) => !have.audioUrls.includes(url)),
  ];
  if (missing.length === 0) return prompt;
  return `${prompt.trim()}\n${missing.join(" ")}`.trim();
}

export function parseHiggsfieldDataUrl(value: string) {
  const trimmed = value.trim();
  const marker = ";base64,";
  const headerEnd = trimmed.toLowerCase().indexOf(marker);
  const header = headerEnd >= 0 ? trimmed.slice(0, headerEnd).toLowerCase() : "";
  if (!header.startsWith("data:image/") || headerEnd < 0) return null;
  const contentTypeRaw = header.slice("data:".length);
  const contentType =
    contentTypeRaw === "image/jpg" ? "image/jpeg" : contentTypeRaw;
  if (
    contentType !== "image/png" &&
    contentType !== "image/jpeg" &&
    contentType !== "image/webp"
  ) {
    return null;
  }
  const payload = trimmed.slice(headerEnd + marker.length).replace(/\s+/g, "");
  if (!payload) return null;
  const bytes = Buffer.from(payload, "base64");
  if (bytes.length === 0) return null;
  return { contentType, bytes };
}

export function collectHiggsfieldVideoReferences(
  prompt: string,
  extras?: { images?: string[]; names?: string[] },
): HiggsfieldCollectedReferences {
  const stills: HiggsfieldCollectedStill[] = [];
  const seen = new Set<string>();

  const extraImages = extras?.images ?? [];
  const extraNames = extras?.names ?? [];
  extraImages.forEach((source, index) => {
    const trimmed = source?.trim() ?? "";
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    stills.push({
      id: extraNames[index]?.trim() || `still${stills.length + 1}`,
      source: trimmed,
    });
  });

  for (const raw of prompt.match(DATA_URL_PATTERN) ?? []) {
    const source = raw.replace(/\s+/g, "");
    if (!source || seen.has(source)) continue;
    seen.add(source);
    stills.push({
      id: `still${stills.length + 1}`,
      source,
    });
  }

  const media = extractHiggsfieldMediaUrls(prompt);
  for (const url of media.imageUrls) {
    if (seen.has(url)) continue;
    seen.add(url);
    stills.push({
      id: stillIdFromUrl(url) || `still${stills.length + 1}`,
      source: url,
    });
  }

  const limited = stills.slice(0, MAX_IMAGE_URLS);
  return {
    stills: limited,
    names: limited.map((still) => still.id),
  };
}

const SHEET_LABELS = [
  ["character", "Character sheets"],
  ["logo", "Logo"],
  ["pattern", "Patterns"],
  ["product", "Products"],
] as const;

export function characterSheetPrompt(
  prompt: string,
  stills: Array<{ id?: string; role?: string; sample?: string }>,
) {
  const lines = SHEET_LABELS.flatMap(([role, label]) => {
    const names = [
      ...new Set(
        stills.flatMap((still) =>
          still.role === role && still.id?.trim() ? [still.id.trim()] : [],
        ),
      ),
    ];
    return names.length > 0
      ? [`${label}: ${names.map((name) => `@${name}`).join(", ")}.`]
      : [];
  });
  const sizeSamples = [
    ...new Set(
      stills.flatMap((still) =>
        still.id?.trim() &&
        (still.sample === "product-size" || /product-size/i.test(still.id))
          ? [still.id.trim()]
          : [],
      ),
    ),
  ];
  if (sizeSamples.length > 0) {
    lines.push(
      `Product size samples: ${sizeSamples.map((name) => `@${name}`).join(", ")}. These samples are the scale side. Before generating, editing, or making any new image, use only the size of the product in these samples. The hand is a size guide only.`,
    );
  }
  const missing = lines.filter((line) => !prompt.includes(line));
  if (missing.length === 0) return prompt;
  return `${prompt.trim()}\n${missing.join("\n")}`;
}

export function ensurePromptMentions(prompt: string, tags: string[]) {
  if (tags.length === 0) return prompt;
  let rewritten = prompt;
  const missing: string[] = [];
  for (const tag of tags) {
    if (isReservedHiggsfieldTag(tag)) continue;
    const key = normalizeHiggsfieldElementName(tag);
    if (!key) continue;
    const alreadyTagged = extractHiggsfieldMentions(rewritten).tags.some(
      (name) => normalizeHiggsfieldElementName(name) === key,
    );
    if (alreadyTagged) continue;
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const next = rewritten.replace(
      new RegExp(`(^|[^A-Za-z0-9_@])(${escaped})(?=$|[^A-Za-z0-9_])`, "gi"),
      (_full, prefix: string) => `${prefix}@${tag}`,
    );
    if (next !== rewritten) {
      rewritten = next;
      continue;
    }
    missing.push(tag);
  }
  if (missing.length === 0) return rewritten.trim();
  return `${rewritten.trim()} ${missing.map((tag) => `@${tag}`).join(" ")}`.trim();
}

export function bindSeedanceReferencePrompt(
  prompt: string,
  stillNames: string[],
  stillCount = stillNames.length,
  options?: {
    keepUnknownTags?: boolean;
    keepElementUuids?: boolean;
    keepNameTags?: boolean;
  },
): string {
  const names = stillNames.slice(0, Math.max(0, stillCount));
  const byName = new Map(
    names.map((name, index) => [
      normalizeHiggsfieldElementName(name),
      `[Image${index + 1}]`,
    ]),
  );

  let rewritten = prompt.replace(DATA_URL_PATTERN, " ");
  if (!options?.keepElementUuids) {
    rewritten = rewritten.replace(ELEMENT_UUID_TOKEN, "");
  }
  rewritten = rewritten.replace(
    MENTION_PATTERN,
    (full, prefix: string, name: string) => {
      if (isReservedHiggsfieldTag(name)) return full;
      const token = byName.get(normalizeHiggsfieldElementName(name));
      if (token) {
        return options?.keepNameTags ? `${prefix}@${name} ${token}` : `${prefix}${token}`;
      }
      return options?.keepUnknownTags ? full : prefix;
    },
  );
  return rewritten.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

export function rewriteCloudHiggsfieldPrompt(
  prompt: string,
  imageUrls: string[] = extractHiggsfieldMediaUrls(prompt).imageUrls,
): string {
  const names = higgsfieldStillsFromUrls(imageUrls).map((still) => still.id);
  return bindSeedanceReferencePrompt(prompt, names, imageUrls.length);
}

export function rewriteMcpHiggsfieldPrompt(
  prompt: string,
  elements: HiggsfieldElementRef[],
): string {
  const byName = new Map(
    elements
      .filter((element) => !element.status || element.status === "completed")
      .map((element) => [normalizeHiggsfieldElementName(element.name), element]),
  );

  return prompt.replace(MENTION_PATTERN, (full, prefix: string, name: string) => {
    if (isReservedHiggsfieldTag(name)) return full;
    const element = byName.get(normalizeHiggsfieldElementName(name));
    if (element?.id) return `${prefix}<<<${element.id}>>>`;
    return full;
  }).replace(/[ \t]{2,}/g, " ").trim();
}

export function bindHiggsfieldVideoPrompt({
  prompt,
  stillNames,
  stillCount = stillNames.length,
  binding = "api",
  elements = [],
}: {
  prompt: string;
  stillNames: string[];
  stillCount?: number;
  binding?: HiggsfieldPromptBinding;
  elements?: HiggsfieldElementRef[];
}) {
  if (binding === "mcp") {
    return bindSeedanceReferencePrompt(
      rewriteMcpHiggsfieldPrompt(prompt, elements),
      stillNames,
      stillCount,
      { keepUnknownTags: true, keepElementUuids: true },
    );
  }
  return bindSeedanceReferencePrompt(prompt, stillNames, stillCount);
}
