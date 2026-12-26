import { readFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";

import {
  avoidedWordingRule,
  stripForbiddenArtworkExamples,
} from "@/features/agents/runs/forbidden-artwork-text";

const HEADLINE_LABEL =
  /^(?:#{1,6}\s*)?(?:\*{1,2}\s*)?(?:selected headline(?:\s*\([^)]*\))?|تیتر انتخاب‌شده|تیتر)\s*[:：]\s*(.+)$/i;
const COPY_LABEL =
  /^(?:#{1,6}\s*)?(?:\*{1,2}\s*)?(?:supporting copy|متن پشتیبان)\s*[:：]\s*(.+)$/i;
const ARTWORK_LANGUAGE_LINE =
  /^.*on-image and on-screen text must be.*$/gim;

const NO_RENDERED_TEXT = [
  "Do not render any letters, words, numbers, captions, slogans, or typography.",
  avoidedWordingRule,
  "Keep the product's own package printing exactly as it appears in the reference photo. Never change the product image.",
  "Leave one calm open cloudy or sky-like empty area, with no objects and no writing, where a headline can be placed later.",
].join(" ");

function quoteIsForbiddenExample(text: string, index: number) {
  const start = Math.max(
    0,
    text.lastIndexOf(".", index),
    text.lastIndexOf("\n", index),
    index - 140,
  );
  return /(?:\bno\b|\bnot\b|\bnever\b|\bwithout\b|\bavoid\b|don't|do not|scarcity|بدون|نه)/i.test(
    text.slice(start, index),
  );
}

export type ArtworkCopy = {
  headline: string;
  supporting: string;
};

function cleanCopy(value: string) {
  return value
    .replace(/\*\*/g, "")
    .replace(/^["«]|["»]$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function lastLabeled(text: string, label: string) {
  const pattern = new RegExp(
    `(?:^|[^A-Za-z\\u0600-\\u06FF])(?:${label})(?:\\s*\\([^)]{0,90}\\))?\\s*[:：]\\s*["«]([^"»\\n]+)["»]`,
    "giu",
  );
  return cleanCopy([...text.matchAll(pattern)].at(-1)?.[1] ?? "");
}

function labeledCopy(text: string): ArtworkCopy {
  let headline = "";
  let supporting = "";
  for (const raw of text.split("\n")) {
    const line = raw.trim().replace(/\*\*/g, "");
    const headlineMatch = line.match(HEADLINE_LABEL);
    if (headlineMatch?.[1]) headline = cleanCopy(headlineMatch[1]);
    const copyMatch = line.match(COPY_LABEL);
    if (copyMatch?.[1]) supporting = cleanCopy(copyMatch[1]);
  }
  const inlineHeadline = lastLabeled(
    text,
    "selected headline|headline|تیتر انتخاب‌شده|تیتر",
  );
  const inlineSupporting = lastLabeled(
    text,
    "supporting(?:\\s+(?:copy|line))?|متن پشتیبان",
  );
  if (inlineHeadline) headline = inlineHeadline;
  if (inlineSupporting) supporting = inlineSupporting;
  return { headline, supporting };
}

/** Latest headline and supporting line from the scene and earlier skill answers. */
export function artworkCopyFromText(parts: string[]): ArtworkCopy {
  let found: ArtworkCopy = { headline: "", supporting: "" };
  for (const part of parts) {
    const next = labeledCopy(part);
    if (next.headline) found = next;
    else if (next.supporting && !found.supporting) found.supporting = next.supporting;
  }
  if (!found.headline) {
    const source = parts.join("\n");
    const quoted = [...source.matchAll(/[«"]([^»"\n]{2,70})[»"]/g)].filter(
      (match) => !quoteIsForbiddenExample(source, match.index ?? 0),
    );
    const phrase = quoted.at(-1)?.[1]?.trim() ?? "";
    if (phrase) found.headline = cleanCopy(phrase);
  }
  return found;
}

export function artworkLines(copy: ArtworkCopy) {
  return [copy.headline, copy.supporting].filter((line) => line.length > 0);
}

/** Scene prompt for the image model, with the words reserved for the code overlay. */
export function imagePromptWithoutRenderedText(prompt: string, copy: ArtworkCopy) {
  let scene = stripForbiddenArtworkExamples(prompt).replace(ARTWORK_LANGUAGE_LINE, "");
  for (const line of artworkLines(copy)) {
    scene = scene.split(line).join("");
  }
  scene = scene.replace(/\n{3,}/g, "\n\n").trim();
  return `${NO_RENDERED_TEXT}\n${scene}`;
}

type Sample = {
  width: number;
  height: number;
  luminance: (x: number, y: number) => number;
};

async function luminanceSample(image: Buffer): Promise<Sample> {
  const width = 60;
  const height = 60;
  const { data, info } = await sharp(image)
    .resize(width, height, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const channels = info.channels;
  return {
    width,
    height,
    luminance(x, y) {
      const index = (y * width + x) * channels;
      return data[index] * 0.2126 + data[index + 1] * 0.7152 + data[index + 2] * 0.0722;
    },
  };
}

export type OpenRegion = {
  left: number;
  top: number;
  width: number;
  height: number;
  light: boolean;
};

function isFrostPixel(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722;
  return max - min <= 52 && luminance >= 128 && luminance <= 242;
}

/**
 * Interior of the colourless frosted panel curve.
 * The bright sky is a separate region and is not a place for the headline.
 */
export async function panelCurveRegion(image: Buffer): Promise<OpenRegion | null> {
  const metadata = await sharp(image).metadata();
  const imageWidth = metadata.width ?? 0;
  const imageHeight = metadata.height ?? 0;
  if (imageWidth < 32 || imageHeight < 32) return null;
  const grid = 96;
  const { data, info } = await sharp(image)
    .resize(grid, grid, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const channels = info.channels;
  const frost = new Uint8Array(grid * grid);
  for (let index = 0; index < grid * grid; index += 1) {
    const offset = index * channels;
    frost[index] = isFrostPixel(data[offset], data[offset + 1], data[offset + 2])
      ? 1
      : 0;
  }
  const seen = new Uint8Array(grid * grid);
  let best: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    score: number;
  } | null = null;
  for (let start = 0; start < frost.length; start += 1) {
    if (!frost[start] || seen[start]) continue;
    const stack = [start];
    seen[start] = 1;
    let area = 0;
    let topTouches = 0;
    let minX = grid;
    let minY = grid;
    let maxX = 0;
    let maxY = 0;
    while (stack.length > 0) {
      const index = stack.pop() ?? start;
      const x = index % grid;
      const y = Math.floor(index / grid);
      area += 1;
      if (y <= 2) topTouches += 1;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      const neighbors = [
        x > 0 ? index - 1 : -1,
        x < grid - 1 ? index + 1 : -1,
        y > 0 ? index - grid : -1,
        y < grid - 1 ? index + grid : -1,
      ];
      for (const next of neighbors) {
        if (next < 0 || frost[next] !== 1 || seen[next]) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    const boxWidth = maxX - minX + 1;
    const boxHeight = maxY - minY + 1;
    const wideSky = topTouches > grid * 0.45 && boxWidth > grid * 0.72 && minY <= 2;
    if (wideSky || area < grid * grid * 0.06 || area > grid * grid * 0.62) continue;
    const score = area * (area / (boxWidth * boxHeight));
    if (!best || score > best.score) best = { minX, minY, maxX, maxY, score };
  }
  if (!best) return null;
  const spanX = best.maxX - best.minX;
  const spanY = best.maxY - best.minY;
  const padX = Math.round(spanX * 0.2);
  const padY = Math.round(spanY * 0.22);
  const left = best.minX + padX;
  const top = best.minY + padY;
  const width = Math.max(4, spanX - padX * 2);
  const height = Math.max(4, spanY - padY * 2);
  return {
    left: Math.round((left / grid) * imageWidth),
    top: Math.round((top / grid) * imageHeight),
    width: Math.round((width / grid) * imageWidth),
    height: Math.round((height / grid) * imageHeight),
    light: true,
  };
}

/** Calm bright area, usually the open cloudy part of the picture. */
export async function openCloudyRegion(image: Buffer): Promise<OpenRegion | null> {
  const metadata = await sharp(image).metadata();
  const imageWidth = metadata.width ?? 0;
  const imageHeight = metadata.height ?? 0;
  if (imageWidth < 32 || imageHeight < 32) return null;
  const sample = await luminanceSample(image);
  const windowWidth = 26;
  const windowHeight = 14;
  let best: { x: number; y: number; score: number; mean: number } | null = null;
  for (let y = 1; y <= sample.height - windowHeight - 1; y += 2) {
    for (let x = 1; x <= sample.width - windowWidth - 1; x += 2) {
      let total = 0;
      let totalSq = 0;
      const count = windowWidth * windowHeight;
      for (let row = 0; row < windowHeight; row += 1) {
        for (let column = 0; column < windowWidth; column += 1) {
          const value = sample.luminance(x + column, y + row);
          total += value;
          totalSq += value * value;
        }
      }
      const mean = total / count;
      const variance = Math.max(0, totalSq / count - mean * mean);
      const spread = Math.sqrt(variance);
      const skyBias = y < sample.height * 0.62 ? 12 : 0;
      const score = mean * 1.15 - spread * 1.7 + skyBias;
      if (!best || score > best.score) best = { x, y, score, mean };
    }
  }
  if (!best || best.mean < 70) return null;
  return {
    left: Math.round((best.x / sample.width) * imageWidth),
    top: Math.round((best.y / sample.height) * imageHeight),
    width: Math.round((windowWidth / sample.width) * imageWidth),
    height: Math.round((windowHeight / sample.height) * imageHeight),
    light: best.mean >= 165,
  };
}

let fontBytes: Buffer | null | undefined;

function artworkFont() {
  if (fontBytes !== undefined) return fontBytes;
  const candidates = [
    path.join(process.cwd(), "features/agents/runs/fonts/Vazirmatn-Bold.ttf"),
    path.join(process.cwd(), "node_modules/vazirmatn/fonts/ttf/Vazirmatn-Bold.ttf"),
  ];
  for (const candidate of candidates) {
    try {
      fontBytes = readFileSync(candidate);
      return fontBytes;
    } catch {
      fontBytes = null;
    }
  }
  return fontBytes;
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isPersian(value: string) {
  return /[\u0600-\u06FF]/.test(value);
}

function wrapLine(line: string, max: number) {
  const words = line.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > max && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function layoutInsideCurve(lines: string[], region: OpenRegion) {
  const persian = lines.some(isPersian);
  const longestWord = Math.max(
    1,
    ...lines.flatMap((line) => line.split(/\s+/).map((word) => word.length)),
  );
  let fontSize = Math.min(72, Math.round(region.width / 12));
  let chosen = {
    fontSize: 14,
    wrapped: lines,
    lineHeight: 18,
    blockHeight: 18 * lines.length,
  };
  while (fontSize >= 14) {
    const charWidth = fontSize * (persian ? 0.62 : 0.56);
    const maxChars = Math.max(
      longestWord,
      Math.floor((region.width * 0.92) / charWidth),
    );
    const wrapped = lines.flatMap((line) => wrapLine(line, maxChars));
    const lineHeight = Math.round(fontSize * 1.3);
    const blockHeight = lineHeight * wrapped.length;
    const widest = Math.max(...wrapped.map((line) => line.length), 1) * charWidth;
    chosen = { fontSize, wrapped, lineHeight, blockHeight };
    if (blockHeight <= region.height * 0.9 && widest <= region.width * 0.92) break;
    fontSize -= 2;
  }
  return chosen;
}

function fontFaceFormat(font: Buffer) {
  return font.subarray(0, 4).toString("ascii") === "OTTO" ? "opentype" : "truetype";
}

function overlaySvg({
  width,
  height,
  region,
  lines,
  font,
}: {
  width: number;
  height: number;
  region: OpenRegion;
  lines: string[];
  font: Buffer;
}) {
  const persian = lines.some(isPersian);
  const fitted = layoutInsideCurve(lines, region);
  const { fontSize, wrapped, lineHeight, blockHeight } = fitted;
  const centerX = region.left + Math.round(region.width / 2);
  const firstBaseline =
    region.top + Math.round((region.height - blockHeight) / 2) + Math.round(fontSize * 0.82);
  const lastBaseline = firstBaseline + Math.max(0, wrapped.length - 1) * lineHeight;
  const limit = region.top + region.height - Math.round(fontSize * 0.22);
  const startY = lastBaseline > limit ? firstBaseline - (lastBaseline - limit) : firstBaseline;
  const fill = region.light ? "#102033" : "#ffffff";
  const shadow = region.light ? "rgba(255,255,255,0.72)" : "rgba(8,16,32,0.45)";
  const anchor = "middle";
  const direction = persian ? "rtl" : "ltr";
  const face = font.toString("base64");
  const text = wrapped
    .map((line, index) => {
      const y = startY + index * lineHeight;
      return `
        <text x="${centerX + 2}" y="${y + 2}" text-anchor="${anchor}" direction="${direction}" font-family="Artwork" font-size="${fontSize}" font-weight="700" fill="${shadow}">${escapeXml(line)}</text>
        <text x="${centerX}" y="${y}" text-anchor="${anchor}" direction="${direction}" font-family="Artwork" font-size="${fontSize}" font-weight="700" fill="${fill}">${escapeXml(line)}</text>
      `;
    })
    .join("");
  return Buffer.from(
    `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      <defs><style>@font-face{font-family:'Artwork';src:url(data:font/ttf;base64,${face}) format('${fontFaceFormat(font)}');}</style></defs>
      ${text}
    </svg>`,
  );
}

function reservedTypeRegion(width: number, height: number): OpenRegion {
  const boxWidth = Math.round(width * 0.58);
  const boxHeight = Math.round(height * 0.3);
  return {
    left: Math.round((width - boxWidth) / 2),
    top: Math.round(height * 0.1),
    width: boxWidth,
    height: boxHeight,
    light: true,
  };
}

/** Write the headline and supporting line inside the panel curve. */
export async function compositeArtworkText(
  image: Buffer,
  lines: string[],
  font?: Buffer | null,
) {
  const copy = lines.map(cleanCopy).filter((line) => line.length > 0).slice(0, 2);
  const face = font && font.length > 0 ? font : artworkFont();
  if (copy.length === 0 || !face) return image;
  const metadata = await sharp(image).metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (width < 32 || height < 32) return image;
  const region =
    (await panelCurveRegion(image)) ??
    (await openCloudyRegion(image)) ??
    reservedTypeRegion(width, height);
  const svg = overlaySvg({ width, height, region, lines: copy, font: face });
  return sharp(image).composite([{ input: svg, top: 0, left: 0 }]).png().toBuffer();
}
