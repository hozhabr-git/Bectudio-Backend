// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), access: vi.fn(), limit: vi.fn(), begin: vi.fn(), release: vi.fn(), extract: vi.fn(), metadata: vi.fn() }));
vi.mock("@/lib/backend/api", () => ({ backendFetch: mocks.access }));
vi.mock("@/features/brand-owner-note/route-auth", async importOriginal => ({ ...await importOriginal<object>(), ownerNoteRouteAuth: mocks.auth, ownerNoteRateLimit: mocks.limit, beginOwnerNoteWork: mocks.begin }));
vi.mock("@/features/brand-owner-note/attachments", () => ({ attachmentMetadata: mocks.metadata, extractOwnerAttachmentBytes: mocks.extract }));
import { POST } from "@/app/api/owner-notes/[brandId]/extract/route";
const context = { params: Promise.resolve({ brandId: "brand" }) };
function request(count = 1) {
  const form = new FormData();
  for (let i=0; i<count; i++) form.append("files", new File(["hello"], "answer.txt"));
  return new Request("https://example.com/api/extract", { method: "POST", body: form });
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ token: "token" });
  mocks.access.mockResolvedValue({ ok: true });
  mocks.begin.mockReturnValue(mocks.release);
  mocks.metadata.mockReturnValue({ name: "answer.txt" });
  mocks.extract.mockResolvedValue("متن فایل");
});
it("returns extracted draft text without writing notes or attachments", async () => {
  const response = await POST(request(), context);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ text: "متن فایل" });
  expect(mocks.access).toHaveBeenCalledExactlyOnceWith("brands/brand/owner-notes/edit-access", { token: "token" });
  expect(mocks.release).toHaveBeenCalledOnce();
});
it("requires authentication before access or parsing", async () => {
  mocks.auth.mockResolvedValue({ error: Response.json({}, { status: 401 }) });
  expect((await POST(request(), context)).status).toBe(401);
  expect(mocks.access).not.toHaveBeenCalled();
  expect(mocks.extract).not.toHaveBeenCalled();
});
it("checks brand edit access before processing", async () => {
  mocks.access.mockResolvedValue({ ok: false, status: 403, message: "Forbidden" });
  expect((await POST(request(), context)).status).toBe(403);
  expect(mocks.extract).not.toHaveBeenCalled();
});
it("rejects excess files before extraction", async () => {
  expect((await POST(request(4), context)).status).toBe(400);
  expect(mocks.extract).not.toHaveBeenCalled();
  expect(mocks.release).toHaveBeenCalledOnce();
});
it("rejects oversized text without truncating it", async () => {
  mocks.extract.mockResolvedValue("a".repeat(8001));
  expect((await POST(request(), context)).status).toBe(400);
  expect(mocks.release).toHaveBeenCalledOnce();
});
