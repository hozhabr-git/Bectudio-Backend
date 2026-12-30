import type { ReactNode } from "react";
import { BrandMediaProvider, type BrandMediaAsset } from "@/features/brand-world/media-context";
import catalog from "@/assets/nazari/catalog.json";
import videos from "@/assets/nazari/videos.json";
import world from "@/assets/nazari/world-media.json";
export function mediaFixture(children: ReactNode, metaverse = false) {
  const assets: BrandMediaAsset[] = [
    ...(metaverse ? world.images : catalog).map(item => ({ ...item, kind: 'kind' in item ? String(item.kind) : 'place', description: '', duration: 0, categories: [], mimeType: 'image/webp', posterId: null })),
    ...(metaverse ? world.videos : videos).map(item => ({ ...item, kind: 'video', description: '', mimeType: 'video/mp4', posterId: item.id+'-poster' })),
  ];
  return <BrandMediaProvider assets={assets}>{children}</BrandMediaProvider>;
}
