import "server-only";

import sharp from "sharp";

import type { ImageEditRegion } from "@/features/agents/runs/region-edit";

export async function annotateImageRegions(
  imageBytes: Buffer,
  regions: ImageEditRegion[],
) {
  if (regions.length === 0) return imageBytes;
  const source = sharp(imageBytes);
  const metadata = await source.metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (width < 2 || height < 2) return imageBytes;

  const radius = Math.max(16, Math.round(Math.min(width, height) * 0.035));
  const marks = regions
    .map((region, index) => {
      const label = String(index + 1);
      const boxW = region.width ?? 0;
      const boxH = region.height ?? 0;
      if (boxW > 0 && boxH > 0) {
        const left = Math.round(Math.min(1, Math.max(0, region.x)) * width);
        const top = Math.round(Math.min(1, Math.max(0, region.y)) * height);
        const rw = Math.max(4, Math.round(Math.min(boxW, 1) * width));
        const rh = Math.max(4, Math.round(Math.min(boxH, 1) * height));
        const badgeX = Math.min(width - radius, left + radius);
        const badgeY = Math.min(height - radius, top + radius);
        return `
          <rect x="${left}" y="${top}" width="${Math.min(rw, width - left)}" height="${Math.min(rh, height - top)}" rx="14" fill="rgba(255,59,48,0.18)" stroke="#ff3b30" stroke-width="4" />
          <circle cx="${badgeX}" cy="${badgeY}" r="${radius}" fill="#ff3b30" />
          <text x="${badgeX}" y="${badgeY + Math.round(radius * 0.35)}" text-anchor="middle" font-size="${Math.round(radius * 0.95)}" font-family="sans-serif" font-weight="700" fill="#ffffff">${label}</text>
        `;
      }
      const cx = Math.round(Math.min(1, Math.max(0, region.x)) * width);
      const cy = Math.round(Math.min(1, Math.max(0, region.y)) * height);
      return `
        <circle cx="${cx}" cy="${cy}" r="${radius + 6}" fill="rgba(255,255,255,0.92)" />
        <circle cx="${cx}" cy="${cy}" r="${radius}" fill="#ff3b30" />
        <text x="${cx}" y="${cy + Math.round(radius * 0.35)}" text-anchor="middle" font-size="${Math.round(radius * 0.95)}" font-family="sans-serif" font-weight="700" fill="#ffffff">${label}</text>
      `;
    })
    .join("");
  const svg = Buffer.from(
    `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${marks}</svg>`,
  );

  return sharp(imageBytes)
    .composite([{ input: svg, top: 0, left: 0 }])
    .png()
    .toBuffer();
}
