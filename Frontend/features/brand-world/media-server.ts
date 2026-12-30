import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BrandMediaAsset } from "./media-context";

export const BRAND_MEDIA_BUCKET = "brand-world";
export async function loadBrandMedia(brandId: string): Promise<BrandMediaAsset[]> {
  const { data, error } = await createAdminClient().from("brand_media_assets")
    .select('id,title,kind,description,width,height,duration,categories,mimeType:mime_type,posterId:poster_id')
    .eq("brand_id", brandId).order("sort_order").order("id");
  if (error) throw new Error("Could not load this brand's media library.");
  return (data ?? []) as BrandMediaAsset[];
}
export async function loadBrandWorldContent(brandId: string) {
  const { data, error } = await createAdminClient().from("brand_world_content").select("destinations,calendar").eq("brand_id",brandId).maybeSingle();
  if (error) throw new Error("Could not load this brand's world content.");
  return data ?? { destinations: [], calendar: [] };
}
