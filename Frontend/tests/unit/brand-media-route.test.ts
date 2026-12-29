import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), profile: vi.fn(), access: vi.fn(), read: vi.fn() }));
vi.mock("@/features/auth/queries", () => ({ getCurrentUser: mocks.user, getUserProfileByAuthUserId: mocks.profile }));
vi.mock("@/features/access/queries", () => ({ getBrandAccessSummaryForProfile: mocks.access }));
vi.mock("node:fs/promises", () => ({ readFile: mocks.read, default: { readFile: mocks.read } }));
import { GET } from "@/app/api/brand-media/nazari/[asset]/route";
const get = (asset = "city", range?: string) => GET(new Request("http://localhost/api/brand-media/nazari/city", { headers: range ? { Range: range } : {} }), { params: Promise.resolve({ asset }) });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NAZARI_BRAND_ID", "nazari-id");
  mocks.user.mockResolvedValue({ id: "user" });
  mocks.profile.mockResolvedValue({ id: "profile" });
  mocks.access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandName: "Nazari", brandId: "nazari-id" });
  mocks.read.mockResolvedValue(Buffer.from("webp"));
});
describe("private brand media", () => {
  it("rejects anonymous access", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("rejects a different tenant even if its display name is Nazari", async () => {
    mocks.access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandName: "Nazari", brandId: "other" });
    expect((await get()).status).toBe(403);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("rejects unknown asset ids without reading a file", async () => {
    expect((await get("../catalog.json")).status).toBe(404);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("serves allowlisted images privately for the correct brand", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it("supports MP4 byte ranges for mobile playback and seeking", async () => {
    const response = await get("cafe-story", "bytes=1-2");
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Type")).toBe("video/mp4");
    expect(response.headers.get("Content-Range")).toBe("bytes 1-2/4");
    expect(await response.text()).toBe("eb");
  });
  it("serves imported metaverse images and seekable videos through the private route", async () => {
    expect((await get("world-square")).headers.get("Content-Type")).toBe("image/webp");
    const video = await get("world-tour", "bytes=0-2");
    expect(video.status).toBe(206);
    expect(video.headers.get("Content-Type")).toBe("video/mp4");
    expect((await get("world-tour-poster")).headers.get("Content-Type")).toBe("image/webp");
  });
  it("supports suffix ranges", async () => {
    const response = await get("cafe-story", "bytes=-2");
    expect(response.status).toBe(206);
    expect(await response.text()).toBe("bp");
  });
  it.each(["bytes=9-20", "bytes=2-1", "bytes=-", "bytes=0-1,2-3", "bytes=-0"])("rejects invalid ranges: %s", async range => {
    expect((await get("cafe-story", range)).status).toBe(416);
  });
});
