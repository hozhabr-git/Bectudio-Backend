export type StudioVisibility = Record<string, boolean>;
export const serviceStudios = [
  { key: "SERVICE_SOCIAL_NETWORKS", slug: "social-networks", name: "Social networks", fa: "سوشال و شبکه‌های اجتماعی" },
  { key: "SERVICE_ARCHITECTURE", slug: "architecture", name: "Architecture", fa: "معماری" },
  { key: "SERVICE_METAVERSE", slug: "metaverse", name: "Metaverse", fa: "متاورس" },
] as const;
export function studioVisible(visibility: StudioVisibility, key: string) {
  // Every studio requires an explicit selection for the current brand.
  return visibility[key] === true;
}
export const userAgentEnabled = (override: boolean | null | undefined) => override !== false;
