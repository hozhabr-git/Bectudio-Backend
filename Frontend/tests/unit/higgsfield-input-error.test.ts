import { describe, expect, it } from "vitest";

import {
  HIGGSFIELD_INPUT_REJECTED_MESSAGE,
  HIGGSFIELD_PROMPT_TOO_LONG_MESSAGE,
  higgsfieldErrorMessage,
  semanticHiggsfieldInputError,
} from "@/lib/video/higgsfield";

describe("semanticHiggsfieldInputError", () => {
  it("maps prompt dumps to a short too-long message", () => {
    const dump = `prompt: 'Instagram Story poster, 9:16 vertical, for Doctors & Specialists, product: @strowell [Image1] only. ${"Keep the patient readability lock. ".repeat(40)}Include only these characters: @dr [Image12]. Every'`;

    expect(semanticHiggsfieldInputError(dump)).toBe(
      HIGGSFIELD_PROMPT_TOO_LONG_MESSAGE,
    );
  });

  it("maps explicit prompt length validation copy", () => {
    expect(
      semanticHiggsfieldInputError(
        "prompt: ensure this value has at most 5000 characters",
      ),
    ).toBe(HIGGSFIELD_PROMPT_TOO_LONG_MESSAGE);
  });

  it("keeps short actionable messages", () => {
    expect(
      semanticHiggsfieldInputError("Aspect ratio is not supported."),
    ).toBe("Aspect ratio is not supported.");
  });

  it("hides other oversized raw payloads", () => {
    expect(semanticHiggsfieldInputError("x".repeat(400))).toBe(
      HIGGSFIELD_INPUT_REJECTED_MESSAGE,
    );
  });
});

describe("higgsfieldErrorMessage", () => {
  it("does not return the raw prompt dump from BadInput payloads", () => {
    const dump = `prompt: 'Instagram Story poster with @strowell [Image1] ${"and more lock text ".repeat(50)}'`;

    expect(
      higgsfieldErrorMessage(
        {
          error: {
            message: dump,
          },
        },
        "",
        400,
      ),
    ).toBe(HIGGSFIELD_PROMPT_TOO_LONG_MESSAGE);
  });

  it("uses a media-neutral label for non-JSON upstream failures", () => {
    expect(higgsfieldErrorMessage({}, "<html>Cloudflare</html>", 403)).toBe(
      "Higgsfield request failed with status 403: <html>Cloudflare</html>",
    );
  });
});
