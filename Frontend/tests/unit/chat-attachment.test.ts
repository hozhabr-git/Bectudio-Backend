import { describe, expect, it } from "vitest";

import {
  chatAttachmentNote,
  chatAttachmentRole,
  describeChatAttachments,
  referenceGenerationNote,
  referenceImageLegend,
  skillChatAttachmentPrompt,
  visibleChatPrompt,
} from "@/features/agents/runs/chat-attachment";

describe("chat attachments", () => {
  it("reads the role from the chat text", () => {
    expect(chatAttachmentRole("send this as a reference")).toBe("reference");
    expect(chatAttachmentRole("این را به عنوان پنل بفرست")).toBe("panel");
    expect(chatAttachmentRole("use this font reference, it is light")).toBe("type");
    expect(chatAttachmentRole("this is the logo")).toBe("logo");
  });

  it("names the attachment for the role in the message", () => {
    const files = describeChatAttachments("use this as a reference for the panel", [
      { name: "panel.png", mediaType: "image/png", base64: "abc" },
    ]);
    expect(files.map((file) => file.id)).toEqual(["chat-panel-shape"]);
    expect(chatAttachmentNote("use this as a reference for the panel", files)).toContain(
      "Apply this chat text",
    );
    expect(chatAttachmentNote("use this as a reference for the panel", files)).toContain(
      "panel-shape",
    );
  });

  it("keeps a plain reference when the message does not name another role", () => {
    const files = describeChatAttachments("send this as a reference", [
      { name: "board.jpg", mediaType: "image/jpeg", base64: "abc" },
    ]);
    expect(files[0]?.role).toBe("reference");
    expect(files[0]?.id).toBe("chat-reference");
    expect(chatAttachmentNote("send this as a reference", files)).toContain(
      "letter weight",
    );
    expect(chatAttachmentNote("send this as a reference", files)).toContain(
      "photographic style",
    );
  });

  it("numbers the attached files in the order the generation API sends them", () => {
    const legend = referenceImageLegend([
      { id: "chat-reference", role: "reference" },
      { id: "memowell-front", role: "product" },
      { id: "kondor-3-panel-shape", role: "reference" },
    ]);
    expect(legend).toContain("Image 1 is @chat-reference");
    expect(legend).toContain("Image 2 is @memowell-front");
    expect(legend).toContain("Copy the product exactly");
    expect(legend).toContain("Image 3 is @kondor-3-panel-shape");
    expect(legend.indexOf("Image 1")).toBeLessThan(legend.indexOf("Image 2"));
  });

  it("tells the generator to follow style, type, and panel details from every reference", () => {
    const note = referenceGenerationNote([
      "chat-reference",
      "canonical-panel",
      "type-and-logo-scale",
    ]);
    expect(note).toContain("@chat-reference");
    expect(note).toContain("@canonical-panel");
    expect(note).toContain("@type-and-logo-scale");
    expect(note).toContain("skill-package references");
    expect(note).toContain("letter size");
    expect(note).toContain("panel");
    expect(note).toContain("font");
    expect(note).toContain("design");
  });

  it("tells the chat that an attached reference arrived", () => {
    const files = describeChatAttachments("این رو بعنوان ریفرنس در نظر بگیر", [
      { name: "kondor-2.jpeg", mediaType: "image/jpeg", base64: "abc" },
    ]);
    const seen = skillChatAttachmentPrompt("این رو بعنوان ریفرنس در نظر بگیر", files);
    expect(seen).toContain("was received");
    expect(seen).toContain("Do not say that no reference file arrived");
    expect(visibleChatPrompt(seen)).toBe("این رو بعنوان ریفرنس در نظر بگیر");
    expect(
      describeChatAttachments("reference", [
        { name: "board.jpg", mediaType: "image/jpeg", base64: "a".repeat(8_200_000) },
      ]),
    ).toHaveLength(1);
  });

  it("keeps a confirmation readable when an attachment note was saved with it", () => {
    const noted =
      "تایید\n\nAttached image @chat-reference (kondor-2.jpeg). Use it as a reference. Apply this chat text to that image: تایید";
    expect(visibleChatPrompt(noted)).toBe("تایید");
    expect(visibleChatPrompt("این رو بعنوان ریفرنس در نظر بگیر")).toBe(
      "این رو بعنوان ریفرنس در نظر بگیر",
    );
  });
});
