import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authorize: vi.fn(), brands: vi.fn(), api: vi.fn(), legacy: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/features/auth/queries", () => ({ requirePlatformOwner: mocks.authorize }));
vi.mock("@/features/admin/agent-access/central-backend", () => ({ liveStudioBrands: mocks.brands, centralStudioFetch: mocks.api }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.legacy }));
vi.mock("@/lib/audit/logAudit", () => ({ logAudit: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
import { setBrandStudioVisibility, setUserAgentAccessAction } from "@/features/admin/agent-access/actions";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue({ profile: { id: "admin", global_role: "PLATFORM_OWNER" } });
  mocks.brands.mockResolvedValue([{ id: "live-brand", name: "Nazari" }]);
  mocks.api.mockResolvedValue({});
});

describe("central studio controls", () => {
  it("saves visibility to the live brand backend", async () => {
    expect(await setBrandStudioVisibility({ brandId: "live-brand", key: "SERVICE_ARCHITECTURE", visible: true })).toEqual({ error: null });
    expect(mocks.api).toHaveBeenCalledWith("brands/live-brand/studios", { key: "SERVICE_ARCHITECTURE", visible: true });
    expect(mocks.revalidate).toHaveBeenCalledWith("/admin/agent-access");
    expect(mocks.legacy).not.toHaveBeenCalled();
  });
  it("does not report success when the backend cannot save", async () => {
    mocks.api.mockRejectedValue(new Error("Backend unavailable"));
    expect(await setBrandStudioVisibility({ brandId: "live-brand", key: "SERVICE_ARCHITECTURE", visible: false })).toEqual({ error: "Backend unavailable" });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
  it("denies unknown brands and invalid boolean values", async () => {
    expect((await setBrandStudioVisibility({ brandId: "unknown", key: "SERVICE_ARCHITECTURE", visible: true })).error).toBeTruthy();
    expect((await setBrandStudioVisibility({ brandId: "live-brand", key: "SERVICE_ARCHITECTURE", visible: "false" as unknown as boolean })).error).toBeTruthy();
    expect(mocks.api).not.toHaveBeenCalled();
  });
  it("requires platform-owner authorization before changing access", async () => {
    mocks.authorize.mockRejectedValue(new Error("Forbidden"));
    await expect(setBrandStudioVisibility({ brandId: "live-brand", key: "IMAGE_GENERATOR", visible: false })).rejects.toThrow("Forbidden");
    expect(mocks.api).not.toHaveBeenCalled();
  });
  it("writes live member overrides to the same backend as brand visibility", async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ brand_id: "live-brand", user_id: "owner", agent_id: "agent", agent_key: "IMAGE_GENERATOR", is_enabled: "false" })) form.set(key, value);
    await setUserAgentAccessAction(form);
    expect(mocks.api).toHaveBeenCalledWith("brands/live-brand/members", { userId: "owner", agentId: "agent", agentKey: "IMAGE_GENERATOR", isEnabled: false });
    expect(mocks.legacy).not.toHaveBeenCalled();
  });
  it("does not fall back to stale legacy settings when the live backend fails", async () => {
    mocks.brands.mockRejectedValue(new Error("Backend unavailable"));
    const form = new FormData();
    for (const [key, value] of Object.entries({ brand_id: "live-brand", user_id: "owner", agent_id: "agent", agent_key: "IMAGE_GENERATOR", is_enabled: "false" })) form.set(key, value);
    await expect(setUserAgentAccessAction(form)).rejects.toThrow("Backend unavailable");
    expect(mocks.legacy).not.toHaveBeenCalled();
  });
});
