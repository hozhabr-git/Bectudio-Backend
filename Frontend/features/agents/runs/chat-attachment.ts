export type ChatAttachmentRole =
  | "reference"
  | "panel"
  | "type"
  | "logo"
  | "product"
  | "character";

export type ChatImageAttachment = {
  id: string;
  name: string;
  mediaType: "image/png" | "image/jpeg" | "image/webp";
  base64: string;
  role: ChatAttachmentRole;
};

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/** How the chat message asks to use an attached image. */
export function chatAttachmentRole(text: string): ChatAttachmentRole {
  const value = text.replace(/\s+/g, " ");
  if (/\bpanels?\b|شکل\s*پنل|پنل/iu.test(value)) return "panel";
  if (/font|typeface|typography|فونت|حروف|تایپ/iu.test(value)) return "type";
  if (/\blogos?\b|لوگو/iu.test(value)) return "logo";
  if (/product|pack|محصول|بسته/iu.test(value)) return "product";
  if (/character|کاراکتر|شخصیت/iu.test(value)) return "character";
  return "reference";
}

function attachmentId(role: ChatAttachmentRole, index: number) {
  const suffix = index === 0 ? "" : `-${index + 1}`;
  if (role === "panel") return `chat-panel-shape${suffix}`;
  if (role === "type") return `chat-type-and-logo-scale-reference${suffix}`;
  if (role === "logo") return `chat-logo${suffix}`;
  if (role === "product") return `chat-product${suffix}`;
  if (role === "character") return `chat-character${suffix}`;
  return `chat-reference${suffix}`;
}

/** The user's words, without the model note that follows an attachment. */
export function visibleChatPrompt(text: string) {
  return text.replace(/\n+\s*Attached image @[\s\S]*$/i, "").trim();
}

/** What one attached file is for, matched to the order sent on the generation request. */
export function attachedImageUse(reference: { id?: string; role?: string }) {
  const id = reference.id?.trim() ?? "";
  if (/^seedream-scene$/i.test(id)) {
    return "This is the picture from the first pass. Keep its composition, people, and framing, and paint the color, letters, and panel onto it.";
  }
  if (/^(?:current-image|previous-\d+)$/i.test(id)) {
    return "This is the picture to edit. Keep its exact title, description, letter size, letter weight, letter style, letter color, and panel. Change the painted text only when the user asked for new text, a new description, or another wording change. Do not write a new scenario. Do not add a Kondor logo or a product logo unless the user asked for that logo.";
  }
  if (/size/i.test(id) && !/logo-scale/i.test(id)) {
    return "Use it only to judge the product size in the frame. Do not copy its scene, type, or layout.";
  }
  if (reference.role === "product") {
    return "Use it as the product photograph. Copy the product exactly. Do not take the poster type, letter size, or panel shape from this image.";
  }
  if (/canonical[-_]?panel/i.test(id)) {
    return "Use it as the panel. Copy its silhouette, frosted material, and transparency in extreme detail.";
  }
  return chatStillInstruction(id);
}

/** Number the files in the same order as the generation API attaches them. */
export function referenceImageLegend(
  references: Array<{ id?: string; role?: string }>,
) {
  const lines = references.flatMap((reference, index) => {
    const id = reference.id?.trim();
    if (!id) return [];
    return [`Image ${index + 1} is @${id}. ${attachedImageUse(reference)}`];
  });
  if (lines.length === 0) return "";
  return [
    "These reference images are attached on this request in this order. Match each image to its number and copy that image for the role named here.",
    ...lines,
  ].join("\n");
}

/** How a supplied image should be copied into the generation. */
export function chatStillInstruction(id: string) {
  if (/panel-shape/i.test(id)) {
    return "Use it as the panel reference. Copy its silhouette, orientation, proportions, frosted material, and transparency in extreme detail. Do not take the panel from a product label.";
  }
  if (/type-and-logo|logo-scale/i.test(id)) {
    return "Use it as the type reference. Copy its letter color, font, letter weight, letter style, and letter size in extreme detail. Do not force bold when it is light.";
  }
  if (/character/i.test(id)) return "Use it as the character.";
  if (/logo/i.test(id)) return "Use it as the logo. Copy its colors, shapes, and design.";
  if (/product/i.test(id)) return "Use it as the product photograph. Copy its colors, packaging, and design.";
  return "Use it as a reference. Copy its photographic style, design, light, palette, letter color, font, letter weight, letter size, and panel shape in extreme detail. Do not take the panel from a product label.";
}

/**
 * Accuracy lock for every brand. The supplied images set the result.
 * Brand rules stay in that brand's own prompt, not here.
 */
export const skillReferenceFidelity = [
  "Match the supplied reference images accurately.",
  "Read every supplied reference image in extreme detail.",
  "Chat attachments and skill-package references both count, even when the chat did not attach a separate file.",
  "Copy what those images actually show: design, layout, spacing, alignment, hierarchy, margins, and placement.",
  "Copy the photographic style, light, color grade, mood, palette, and letter color.",
  "Copy the font as shown: weight, style, and letter size, including tracking and line spacing when they are visible.",
  "The reference image sets the size and the weight. Do not enlarge, shrink, or restyle them away from that image.",
  "Do not invent details that the references and the request do not show.",
  "Do not restyle the result into a generic layout.",
].join(" ");

/** Name the images sent with the generation and tell the model to follow them. */
export function referenceGenerationNote(ids: string[]) {
  const names = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  const listed =
    names.length > 0
      ? `Send these images to the generator as references and consider every detail of their style, design, font, color, letter size, and panel: ${names.map((id) => `@${id}`).join(", ")}.`
      : "Send the supplied images to the generator as references and consider every detail of their style, design, font, color, letter size, and panel.";
  return `${listed} ${skillReferenceFidelity}`;
}

function roleUse(file: ChatImageAttachment) {
  return chatStillInstruction(file.id);
}

export function describeChatAttachments(
  prompt: string,
  files: Array<{ name?: string; mediaType?: string; base64?: string }>,
): ChatImageAttachment[] {
  const role = chatAttachmentRole(`${prompt} ${files.map((file) => file.name ?? "").join(" ")}`);
  const chosen: ChatImageAttachment[] = [];
  for (const file of files) {
    const mediaType = file.mediaType ?? "";
    const base64 = file.base64?.trim() ?? "";
    if (!IMAGE_TYPES.has(mediaType) || !base64 || base64.length > 12_000_000) continue;
    if (mediaType !== "image/png" && mediaType !== "image/jpeg" && mediaType !== "image/webp") {
      continue;
    }
    chosen.push({
      id: attachmentId(role, chosen.length),
      name: (file.name ?? "attachment").slice(0, 120),
      mediaType,
      base64,
      role,
    });
    if (chosen.length >= 2) break;
  }
  return chosen;
}

/** Tell the chat model that the attached image arrived, without changing the saved user text. */
export function skillChatAttachmentPrompt(prompt: string, files: ChatImageAttachment[]) {
  if (files.length === 0 || prompt.includes("Attached image @")) return prompt;
  const note = files
    .map(
      (file) =>
        `Attached image @${file.id} (${file.name}) was received with this message. ${chatStillInstruction(file.id)}`,
    )
    .join("\n");
  return `${prompt.trim()}\n\n${note}\nThe image is already attached. Do not say that no reference file arrived. Do not ask the user to attach it again.`;
}

/** Tell the model to follow the chat message for each attached image. */
export function chatAttachmentNote(prompt: string, files: ChatImageAttachment[]) {
  if (files.length === 0) return "";
  return files
    .map(
      (file) =>
        `Attached image @${file.id} (${file.name}). ${roleUse(file)} Apply this chat text to that image: ${prompt.trim() || "use the attachment as specified."}`,
    )
    .join("\n");
}

export function parseChatAttachments(formData: FormData, prompt: string) {
  const raw = formData.get("chat_attachments");
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return describeChatAttachments(
      prompt,
      parsed.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const file = item as { name?: unknown; mediaType?: unknown; base64?: unknown };
        return [
          {
            name: typeof file.name === "string" ? file.name : "",
            mediaType: typeof file.mediaType === "string" ? file.mediaType : "",
            base64: typeof file.base64 === "string" ? file.base64 : "",
          },
        ];
      }),
    );
  } catch {
    return [];
  }
}

export function chatAttachmentStills(files: ChatImageAttachment[]) {
  return files.map((file) => ({
    id: file.id,
    source: `data:${file.mediaType};base64,${file.base64}`,
    role: (file.role === "logo"
      ? "logo"
      : file.role === "product"
        ? "product"
        : file.role === "character"
          ? "character"
          : "reference") as "logo" | "product" | "character" | "reference",
  }));
}
