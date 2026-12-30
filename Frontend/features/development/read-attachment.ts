import "server-only";

import { extractTextFromFile } from "@/features/review-content/text-extractor";
import { getOpenRouterClient } from "@/lib/openrouter/client";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function readAttachmentText(input: {
  name: string;
  mediaType: string;
  base64: string;
  model: string;
}) {
  if (IMAGE_TYPES.has(input.mediaType)) {
    return readImageText(input);
  }
  try {
    const bytes = Buffer.from(input.base64, "base64");
    return (await extractTextFromFile(bytes, input.mediaType)).slice(0, 8_000);
  } catch {
    return "";
  }
}

async function readImageText(input: {
  mediaType: string;
  base64: string;
  model: string;
}) {
  try {
    const client = await getOpenRouterClient();
    const completion = await client.chat.completions.create({
      model: input.model,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Transcribe every readable word in this image, in its original language. If there is no text, reply: No readable text.",
            },
            {
              type: "image_url",
              image_url: { url: `data:${input.mediaType};base64,${input.base64}` },
            },
          ],
        },
      ],
      max_tokens: 2_000,
    });
    return completion.choices[0]?.message?.content?.trim().slice(0, 8_000) ?? "";
  } catch {
    return "";
  }
}
