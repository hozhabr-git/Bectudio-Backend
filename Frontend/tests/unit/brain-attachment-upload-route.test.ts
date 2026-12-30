// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  backend: vi.fn(), save: vi.fn(), extract: vi.fn(), remove: vi.fn(), release: vi.fn(), log: vi.fn(),
}));
vi.mock("@/lib/backend/api", () => ({ backendFetch: mocks.backend }));
vi.mock("@/lib/logging/server", () => ({ logServerError: mocks.log }));
vi.mock("@/features/brand-owner-note/route-auth", () => ({
  ownerNoteRouteAuth: async () => ({ token: "token" }),
  ownerNoteRateLimit: async () => null,
  beginOwnerNoteWork: () => mocks.release,
  readOwnerNoteForm: (request: Request) => request.formData(),
}));
vi.mock("@/features/brand-owner-note/attachments", () => ({
  attachmentMetadata: () => ({ id: "file-id", name: "reference.txt", mimeType: "text/plain", size: 5 }),
  saveAttachment: mocks.save, extractOwnerAttachment: mocks.extract, deleteAttachment: mocks.remove,
}));
import { POST } from "@/app/api/brain/attachments/[brandId]/route";
import { POST as importFile } from "@/app/api/brain/import/[brandId]/route";
const context = { params: Promise.resolve({ brandId: "brand" }) };
function request() {
  const form = new FormData();
  form.set("title", "Reference"); form.set("kind", "reference");
  form.set("file", new File(["hello"], "reference.txt", { type: "text/plain" }));
  return new Request("http://localhost/api/upload", { method: "POST", body: form });
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.backend.mockResolvedValue({ ok: true, data: { id: "file-id" } });
  mocks.extract.mockResolvedValue("hello");
});
it("keeps upload failures as JSON and does not delete a file that was never uploaded", async () => {
  mocks.save.mockRejectedValue(new Error("Storage unavailable"));
  mocks.remove.mockRejectedValue(new Error("Storage unavailable"));
  const response = await POST(request(), context);
  if (!response) throw new Error("Expected a JSON response");
  expect(response.status).toBe(400);
  expect(await response.json()).toHaveProperty("message");
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(mocks.release).toHaveBeenCalledOnce();
});
it("preserves the original error and releases the brand lock when cleanup fails", async () => {
  mocks.extract.mockRejectedValue(new Error("متن قابل خواندن پیدا نشد."));
  mocks.remove.mockRejectedValue(new Error("Storage unavailable"));
  const response = await POST(request(), context);
  if (!response) throw new Error("Expected a JSON response");
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ message: "متن قابل خواندن پیدا نشد." });
  expect(mocks.remove).toHaveBeenCalledOnce();
  expect(mocks.release).toHaveBeenCalledOnce();
  expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ label: "brain-attachments.cleanup" }));
});
it("returns a persisted upload without deleting its file", async () => {
  const response = await POST(request(), context);
  if (!response) throw new Error("Expected a JSON response");
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ id: "file-id" });
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(mocks.release).toHaveBeenCalledOnce();
});
it("preserves a backend validation error if rollback cleanup fails", async () => {
  mocks.backend.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, status: 409, message: "Conflict" });
  mocks.remove.mockRejectedValue(new Error("Storage unavailable"));
  const response = await POST(request(), context);
  if (!response) throw new Error("Expected a JSON response");
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ message: "Conflict" });
  expect(mocks.release).toHaveBeenCalledOnce();
});
it("returns extracted input text even when temporary-file cleanup fails", async () => {
  mocks.remove.mockRejectedValue(new Error("Storage unavailable"));
  const response = await importFile(request(), context);
  if (!response) throw new Error("Expected a JSON response");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ name: "reference.txt", text: "hello" });
});
