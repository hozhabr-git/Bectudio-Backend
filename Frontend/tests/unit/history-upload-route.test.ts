// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), save: vi.fn(), limit: vi.fn(), log: vi.fn() }));
vi.mock("@/features/auth/queries", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/features/agents/runs/save-history-upload", () => ({ saveUploadedHistoryImage: mocks.save }));
vi.mock("@/lib/rate-limit", () => ({ checkRequestRateLimit: mocks.limit, RATE_LIMITED_MESSAGE: "Slow down" }));
vi.mock("@/lib/logging/server", () => ({ logServerError: mocks.log }));

import { POST } from "@/app/api/agent-history-upload/route";
import { HISTORY_UPLOAD_MAX_BYTES } from "@/features/agents/runs/history-upload";

const url = "https://brand.example/api/agent-history-upload";
const saved = { ok: true, path: "brand/run/0.jpg", runId: "run", createdAt: "2026-12-29" };
function request(options?: { origin?: string; omitFile?: boolean }) {
  const body = new FormData();
  body.set("agentId", "11111111-1111-4111-8111-111111111111");
  if (!options?.omitFile) body.set("file", new File(["image-bytes"], "history.jpg", { type: "image/jpeg" }));
  return new Request(url, { method: "POST", body, headers: { Origin: options?.origin ?? "https://brand.example" } });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ id: "owner" });
  mocks.limit.mockResolvedValue({ allowed: true });
  mocks.save.mockResolvedValue(saved);
});

describe("studio history upload endpoint", () => {
  it("passes a multipart upload to the authorized server storage service and returns the saved history record", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(saved);
    expect(mocks.save).toHaveBeenCalledWith({
      agentId: "11111111-1111-4111-8111-111111111111",
      mediaType: "image/jpeg",
      bytes: Buffer.from("image-bytes"),
    });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it("returns JSON 401 without reading or saving an unauthenticated upload", async () => {
    mocks.user.mockResolvedValue(null);
    const input = request();
    const response = await POST(input);
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ ok: false });
    expect(input.bodyUsed).toBe(false);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it.each(["https://other.example", "null", "not-a-url"])("rejects cross-origin uploads (%s)", async origin => {
    expect((await POST(request({ origin }))).status).toBe(403);
    expect(mocks.user).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("honors the per-user upload limit", async () => {
    mocks.limit.mockResolvedValue({ allowed: false });
    expect((await POST(request())).status).toBe(429);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("rejects missing and malformed multipart files", async () => {
    expect((await POST(request({ omitFile: true }))).status).toBe(400);
    expect((await POST(new Request(url, {
      method: "POST", body: "not multipart", headers: { "Content-Type": "multipart/form-data; boundary=broken" },
    }))).status).toBe(400);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("bounds chunked uploads even without Content-Length and cancels the stream", async () => {
    const cancel = vi.fn();
    const input = new Request(url, {
      method: "POST", headers: { "Content-Type": "multipart/form-data; boundary=test" },
      body: new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(HISTORY_UPLOAD_MAX_BYTES + 65537)); }, cancel }),
      duplex: "half",
    } as RequestInit);
    expect((await POST(input)).status).toBe(413);
    expect(cancel).toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("propagates a rejected studio or brand access result without inventing a saved record", async () => {
    mocks.save.mockResolvedValue({ ok: false, message: "Active brand access is required." });
    const response = await POST(request());
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, message: "Active brand access is required." });
  });
  it("does not leak internal errors", async () => {
    mocks.save.mockRejectedValue(new Error("private storage details"));
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("private storage");
  });
});
