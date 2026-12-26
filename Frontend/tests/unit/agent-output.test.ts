import { describe, expect, it } from "vitest";

import {
  createAgentOutputStreamSanitizer,
  sanitizeAgentOutputText,
  sanitizeAgentOutputValue,
} from "@/lib/ai/agent-output";

const citation = "\uE200filecite\uE202turn0file3\uE202turn0file8\uE201";

describe("agent output sanitization", () => {
  it("removes internal file citation markers", () => {
    expect(sanitizeAgentOutputText(`متن نهایی ${citation}`)).toBe("متن نهایی ");
  });

  it("preserves ordinary text while recursively cleaning structured output", () => {
    expect(
      sanitizeAgentOutputValue({
        section: `Before ${citation} after`,
        bullets: [`One${citation}`, "Two"],
        count: 2,
      }),
    ).toEqual({
      section: "Before  after",
      bullets: ["One", "Two"],
      count: 2,
    });
  });

  it("never emits a citation marker split across stream deltas", () => {
    const sanitizer = createAgentOutputStreamSanitizer();

    expect(sanitizer.push("Answer \uE200file")).toBe("Answer ");
    expect(sanitizer.push("cite\uE202turn0file3")).toBe("");
    expect(sanitizer.push("\uE201 done")).toBe(" done");
    expect(sanitizer.flush()).toBe("");
  });

  it("drops an incomplete citation marker when a stream ends", () => {
    const sanitizer = createAgentOutputStreamSanitizer();

    expect(sanitizer.push("Answer \uE200filecite\uE202turn0file3")).toBe("Answer ");
    expect(sanitizer.flush()).toBe("");
  });
});
