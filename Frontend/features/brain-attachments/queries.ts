import "server-only";
import { cookies } from "next/headers";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import type { BrainAttachment } from "./types";
import { readAttachment } from "@/features/brand-owner-note/attachments";
import type { BrandImageReference } from "@/features/brand-assets/types";
export async function listBrainAttachments(brandId: string) {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) throw new Error("Sign in to load Brain attachments");
  const result = await backendFetch<BrainAttachment[]>(
    `brands/${brandId}/brain-attachments`,
    { token },
  );
  if (!result.ok || !Array.isArray(result.data))
    throw new Error("Brain attachments could not be loaded");
  if (result.data.some((item) => item.brandId !== brandId))
    throw new Error("Brain attachment brand mismatch");
  return result.data;
}
export async function getBrainImageReferences(
  brandId: string,
  prompt: string,
): Promise<BrandImageReference[]> {
  const items = (await listBrainAttachments(brandId)).filter((item) =>
    ["image/png", "image/jpeg", "image/webp"].includes(item.file.mimeType),
  );
  const query = prompt.toLowerCase().replace(/ي/g, "ی").replace(/ك/g, "ک");
  const matches = (item: BrainAttachment) =>
    query.includes(
      item.title.toLowerCase().replace(/ي/g, "ی").replace(/ك/g, "ک"),
    );
  const selected = [
    ...items.filter(matches),
    ...items.filter(
      (item) =>
        !matches(item) &&
        (item.kind === "logo" || item.kind === "pattern") &&
        items.find((other) => other.kind === item.kind)?.id === item.id,
    ),
  ];
  return Promise.all(
    selected
      .slice(0, 4)
      .map(async (item) => ({
        role: (["logo", "pattern", "character", "product"].includes(item.kind)
          ? item.kind
          : "reference") as BrandImageReference["role"],
        name: item.title,
        mimeType: item.file.mimeType as BrandImageReference["mimeType"],
        base64: (await readAttachment(brandId, item.file)).toString("base64"),
        promptHint: item.description || null,
      })),
  );
}
