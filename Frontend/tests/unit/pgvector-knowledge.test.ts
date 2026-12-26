import { describe, expect, it } from "vitest";

import {
  chunkKnowledgeText,
  estimateTokenCount,
  KNOWLEDGE_CHUNK_CHARS,
} from "@/features/rag/chunking";

describe("local Brand Brain chunking", () => {
  it("returns a single chunk for short text", () => {
    expect(chunkKnowledgeText("Brand voice is calm.")).toEqual([
      "Brand voice is calm.",
    ]);
  });

  it("splits long text on paragraph boundaries", () => {
    const paragraph = "Brand palette uses deep navy.\n\n";
    const text = paragraph.repeat(80);
    const chunks = chunkKnowledgeText(text);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= KNOWLEDGE_CHUNK_CHARS)).toBe(
      true,
    );
    expect(chunks.join(" ")).toContain("deep navy");
  });

  it("estimates a positive token count", () => {
    expect(estimateTokenCount("abc")).toBeGreaterThan(0);
  });
});
