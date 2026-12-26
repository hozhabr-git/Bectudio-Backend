import { describe, expect, it } from "vitest";

import { usesPublicDns } from "@/lib/net/public-dns";

describe("public DNS hosts", () => {
  it("resolves OpenAI, Higgsfield, and OpenRouter outside the machine DNS", () => {
    expect(usesPublicDns("api.openai.com")).toBe(true);
    expect(usesPublicDns("api.higgsfield.ai")).toBe(true);
    expect(usesPublicDns("mcp.higgsfield.ai.")).toBe(true);
    expect(usesPublicDns("openrouter.ai")).toBe(true);
    expect(usesPublicDns("api.anthropic.com")).toBe(true);
    expect(usesPublicDns("localhost")).toBe(false);
    expect(usesPublicDns("supabase.co")).toBe(false);
  });
});
