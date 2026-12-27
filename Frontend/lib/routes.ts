// Single source of truth for protected user-facing routes. Most pages live
// under the `(app)` route group; dedicated product surfaces such as Campaign
// Studio use their own route group while retaining a top-level URL.
export const ROUTES = {
  home: "/home",
  brain: "/integrated-brand-brain",
  brainBrand: "/integrated-brand-brain/brand-brain",
  brainInfo: "/integrated-brand-brain/brain-info",
  brainRoadmap: "/integrated-brand-brain/roadmap",
  brainRoadmapFuturesResearch:
    "/integrated-brand-brain/roadmap/futures-research",
  brainRoadmapStakeholderInterviews:
    "/integrated-brand-brain/roadmap/stakeholder-interviews",
  brainRoadmapCityModel: "/integrated-brand-brain/roadmap/city-model",
  brainRoadmapVisualDirection:
    "/integrated-brand-brain/roadmap/visual-direction",
  brainRoadmapColorTypeSystem:
    "/integrated-brand-brain/roadmap/color-type-system",
  brainRoadmapAssetLibrary: "/integrated-brand-brain/roadmap/asset-library",
  agents: "/agents",
  documents: "/documents",
  usage: "/usage",
  settings: "/settings",
  modules: "/modules",
  campaignStudio: "/campaign-studio",
  brandChat: "/brand",
  studio: "/studio",
  services: "/services",
  // Questionnaire is Phase 1 of the Build Roadmap, so it lives under the brain
  // roadmap rather than at the top level — its URL mirrors the breadcrumb trail.
  questionnaire: "/integrated-brand-brain/roadmap/questionnaire",
  changeRequests: "/change-requests",
  createBrand: "/create-brand",
  invitations: "/invitations",
  brandOwnerNote: "/brand-owner-note",
  pluginMaker: "/plugin-maker",
  presentationMaker: "/presentation-maker",
  developmentTry: "/development/try",
} as const;

export function developmentTryPath(projectId: string, skillName: string) {
  const params = new URLSearchParams();
  if (projectId) params.set("project", projectId);
  if (skillName) params.set("skill", skillName);
  const query = params.toString();
  return query ? `${ROUTES.developmentTry}?${query}` : ROUTES.developmentTry;
}

export const agentPath = (slug: string) => `${ROUTES.agents}/${slug}`;
export const studioPath = (slug: string) => `${ROUTES.studio}/${slug}`;
export const servicePath = (slug: string) => `${ROUTES.services}/${slug}`;
export const modulePath = (moduleId: string) => `${ROUTES.modules}/${moduleId}`;
export const questionnaireSectionPath = (sectionKey: string) =>
  `${ROUTES.questionnaire}/${sectionKey.toLowerCase()}`;

// Aesthetics (Phase 3) deliverables — one client review page per kind. The
// slug ↔ kind mapping lives here as the single source of truth shared by the
// feature module and the review-comments deep-link builder.
export const aestheticsKindSlugs = {
  VISUAL_DIRECTION: "visual-direction",
  COLOR_TYPE_SYSTEM: "color-type-system",
  ASSET_LIBRARY: "asset-library",
} as const;

export type AestheticsKind = keyof typeof aestheticsKindSlugs;

// Maps each AestheticsKind to its flat roadmap route (peer of stakeholder-interviews).
export const aestheticsKindRoutes: Record<
  keyof typeof aestheticsKindSlugs,
  string
> = {
  VISUAL_DIRECTION: ROUTES.brainRoadmapVisualDirection,
  COLOR_TYPE_SYSTEM: ROUTES.brainRoadmapColorTypeSystem,
  ASSET_LIBRARY: ROUTES.brainRoadmapAssetLibrary,
};

// Kept for review-comments deep-link builder — resolves slug → flat route.
export const aestheticsDeliverablePath = (slug: string): string => {
  const entry = Object.entries(aestheticsKindSlugs).find(
    ([, s]) => s === slug,
  );
  if (!entry) return ROUTES.brainRoadmap;
  return aestheticsKindRoutes[entry[0] as keyof typeof aestheticsKindSlugs];
};

// First URL segment of every protected user-facing page. Route groups don't
// appear in the pathname, so middleware uses this allowlist to recognize
// protected product pages without requiring a shared URL prefix.
export const APP_ROOT_SEGMENTS = new Set([
  "home",
  "integrated-brand-brain",
  "agents",
  "documents",
  "usage",
  "settings",
  "modules",
  "campaign-studio",
  "brand",
  "studio",
  "services",
  "change-requests",
  "create-brand",
  "invitations",
  "brand-owner-note",
  "plugin-maker",
  "presentation-maker",
  "development",
]);
