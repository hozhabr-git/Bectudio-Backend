import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "test-token" }) }) }));
vi.mock("@/features/agents/brain/queries", () => ({ getBrandBrainWorkspace: async () => ({
  access: { brandId: "brand-a", brandName: "Brand A", membershipRole: "OWNER", planName: null },
  readiness: { isReady: true, message: "" },
}) }));
vi.mock("@/features/agents/studio-queries", () => ({ getStudioVisibility: vi.fn(async () => ({ SERVICE_ARCHITECTURE: true, IMAGE_GENERATOR: true, COPY: true, POSTER: true, HIDDEN: false })) }));
vi.mock("@/features/agents/skills/resolve", () => ({ listAssignedVipSkills: async () => [
  { key: "POSTER", name: "Poster studio", slug: "poster", service: "design", runtimeAgentKey: "PLUGIN", studio: true },
  { key: "HIDDEN", name: "Hidden studio", slug: "hidden", service: "design", runtimeAgentKey: "PLUGIN", studio: true },
  { key: "COPY", name: "Brand copy", slug: "copy", service: "copy", runtimeAgentKey: "COPY_WRITER", studio: false },
] }));
vi.mock("@/lib/backend/api", () => ({ backendFetch: async (path: string) => {
  if (path === "catalog/agents") return { ok: true, data: [{ id: "image-agent", key: "IMAGE_GENERATOR" }] };
  if (path.endsWith("/agent-entitlements") || path.endsWith("/my-agent-overrides")) return { ok: true, data: [] };
  if (path.endsWith("/my-agents")) return { ok: true, data: { unrestricted: false, agentKeys: ["IMAGE_GENERATOR"] } };
  throw new Error(`Unexpected backend request: ${path}`);
} }));

import { getAgentCatalogWorkspace } from "@/features/agents/catalog/queries";
import { getStudioVisibility } from "@/features/agents/studio-queries";

it("passes this brand's service settings and assigned studios to the home workspace", async () => {
  const workspace = await getAgentCatalogWorkspace("owner");
  expect(getStudioVisibility).toHaveBeenCalledWith("brand-a");
  expect(workspace?.studioVisibility).toEqual({ SERVICE_ARCHITECTURE: true, IMAGE_GENERATOR: true, COPY: true, POSTER: true, HIDDEN: false });
  expect(workspace?.agents.map(agent => agent.key)).toEqual(["IMAGE_GENERATOR"]);
  expect(workspace?.vipSkills).toEqual([
    expect.objectContaining({ key: "COPY", studio: false }),
    expect.objectContaining({ key: "POSTER", name: "Poster studio", studio: true }),
  ]);
});

it("returns no studios for an unconfigured brand", async () => {
  vi.mocked(getStudioVisibility).mockResolvedValueOnce({});
  const workspace = await getAgentCatalogWorkspace("owner");
  expect(workspace?.agents).toEqual([]);
  expect(workspace?.vipSkills).toEqual([]);
});
