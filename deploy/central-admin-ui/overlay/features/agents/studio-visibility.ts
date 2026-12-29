export type StudioVisibility = Record<string, boolean>;
export const serviceStudios = [
  { key: "SERVICE_SOCIAL_NETWORKS", slug: "social-networks", name: "Social networks", fa: "سوشال و شبکه‌های اجتماعی" },
  { key: "SERVICE_ARCHITECTURE", slug: "architecture", name: "Architecture", fa: "معماری" },
  { key: "SERVICE_METAVERSE", slug: "metaverse", name: "Metaverse", fa: "متاورس" },
] as const;
export function studioVisible(visibility: StudioVisibility, key: string) {
  // Service pages have no agent entitlement or skill assignment. Require the
  // admin to enable them explicitly; assigned skills and core agents retain
  // their existing access rules and can still be hidden per brand.
  if (serviceStudios.some(studio => studio.key === key)) {
    return visibility[key] === true;
  }
  return visibility[key] !== false;
}
export const userAgentEnabled = (override: boolean | null | undefined) => override !== false;
