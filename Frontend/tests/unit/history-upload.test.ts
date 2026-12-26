import { describe, expect, it } from "vitest";

import { readHistoryUpload } from "@/features/agents/runs/history-upload";

describe("generated history upload", () => {
  it("accepts a small png and rejects other files", () => {
    const png = Buffer.from("png-bytes").toString("base64");
    const accepted = readHistoryUpload({ mediaType: "image/png", base64: png });
    expect(accepted.ok).toBe(true);
    if (accepted.ok) expect(accepted.bytes.toString()).toBe("png-bytes");

    expect(readHistoryUpload({ mediaType: "image/gif", base64: png }).ok).toBe(false);
    expect(readHistoryUpload({ mediaType: "image/jpeg", base64: "@@@" }).ok).toBe(false);
  });
});
