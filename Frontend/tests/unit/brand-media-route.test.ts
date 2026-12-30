import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), profile: vi.fn(), access: vi.fn(), eq: vi.fn(), single: vi.fn(), sign: vi.fn(), fetch: vi.fn() }));
vi.mock("@/features/auth/queries", () => ({ getCurrentUser: mocks.user, getUserProfileByAuthUserId: mocks.profile }));
vi.mock("@/features/access/queries", () => ({ getBrandAccessSummaryForProfile: mocks.access }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => ({ select: () => ({ eq: mocks.eq }) }), storage: { from: () => ({ createSignedUrl: mocks.sign }) } }) }));
import { GET } from "@/app/api/brand-media/nazari/[asset]/route";
import { serveBrandMedia } from "@/features/brand-world/media-route";
const get = (asset = "city") => GET(new Request("http://localhost/api/brand-media/nazari/city"), { params: Promise.resolve({ asset }) });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NAZARI_BRAND_ID", "nazari-id");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.user.mockResolvedValue({ id: "user" });
  mocks.profile.mockResolvedValue({ id: "profile" });
  mocks.access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandId: "nazari-id" });
  mocks.eq.mockReturnValue({ eq: mocks.eq, maybeSingle: mocks.single });
  mocks.single.mockResolvedValue({ data: { storage_path: "nazari-id/city.webp", mime_type: "image/webp" }, error: null });
  mocks.sign.mockResolvedValue({ data: { signedUrl: "https://storage.example/private" }, error: null });
  mocks.fetch.mockImplementation(async () => new Response("webp"));
});
describe("private tenant media in MinIO", () => {
  it("rejects anonymous access before accessing storage", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("keeps the Nazari compatibility endpoint private to Nazari", async () => {
    mocks.access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandId: "other" });
    expect((await get()).status).toBe(403);
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("rejects path traversal", async () => {
    expect((await get("../catalog.json")).status).toBe(404);
    expect(mocks.eq).not.toHaveBeenCalled();
  });
  it("scopes the metadata lookup and signed object to the current tenant", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(mocks.eq).toHaveBeenCalledWith("brand_id", "nazari-id");
    expect(mocks.sign).toHaveBeenCalledWith("nazari-id/city.webp", 60);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Type")).toBe("image/webp");
  });
  it("refuses metadata pointing outside the tenant prefix", async () => {
    mocks.single.mockResolvedValue({ data: { storage_path: "other/secret.mp4" } });
    expect((await get()).status).toBe(404);
    expect(mocks.sign).not.toHaveBeenCalled();
  });
  it("supports other tenants through the shared library endpoint", async () => {
    mocks.access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandId: "kondor-id" });
    mocks.single.mockResolvedValue({ data: { storage_path: "kondor-id/logo.webp", mime_type: "image/webp" } });
    expect((await serveBrandMedia(new Request("https://kondor.bextudio.com/api/brand-media/library/logo"), "logo")).status).toBe(200);
    expect(mocks.eq).toHaveBeenCalledWith("brand_id", "kondor-id");
  });
  it("streams video ranges without buffering the full video", async () => {
    mocks.fetch.mockResolvedValue(new Response("eb", { status: 206, headers: { "content-range": "bytes 1-2/4", "content-length": "2" } }));
    const response = await serveBrandMedia(new Request("http://localhost/media", { headers: { Range: "bytes=1-2" } }), "video");
    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 1-2/4");
    expect(mocks.fetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ headers: { Range: "bytes=1-2" } }));
    expect(await response.text()).toBe("eb");
  });
});
