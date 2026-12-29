import catalog from "@/assets/nazari/catalog.json";
import videos from "@/assets/nazari/videos.json";
import worldMedia from "@/assets/nazari/world-media.json";

export const nazariMedia = catalog;
export const nazariVideos = [...videos, ...worldMedia.videos];
export const nazariWorldImages = worldMedia.images;
export function isNazariBrand(name: string | null | undefined) {
  return ["nazari", "نظری"].includes((name ?? "").trim().toLowerCase());
}
export function brandMediaUrl(id: string) {
  return `/api/brand-media/nazari/${encodeURIComponent(id)}`;
}
