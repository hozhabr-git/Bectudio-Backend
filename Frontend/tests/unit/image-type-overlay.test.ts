import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  artworkCopyFromText,
  artworkLines,
  compositeArtworkText,
  imagePromptWithoutRenderedText,
  openCloudyRegion,
} from "@/features/agents/runs/image-type-overlay";

describe("image type overlay", () => {
  it("keeps the headline for code and tells the image model not to paint letters", () => {
    const copy = artworkCopyFromText([
      [
        "مفهوم خلاقانه: آسمان روشن",
        "تیتر انتخاب‌شده: انرژی هر روز",
        "متن پشتیبان: با کندور شروع کن",
      ].join("\n"),
    ]);

    expect(artworkLines(copy)).toEqual(["انرژی هر روز", "با کندور شروع کن"]);
    const prompt = imagePromptWithoutRenderedText(
      "A bottle under a cloudy sky. تیتر انتخاب‌شده: انرژی هر روز\nAll on-image and on-screen text must be Persian.",
      copy,
    );
    expect(prompt).toContain("Do not render any letters");
    expect(prompt).not.toContain("انرژی هر روز");
    expect(prompt).not.toContain("on-image and on-screen text must be Persian");
  });

  it("ignores a forbidden sales example and does not paint it", () => {
    const copy = artworkCopyFromText([
      'No fear, urgency, scarcity or "Buy Now" language. The call to action invites an informed next step.',
    ]);

    expect(copy.headline).toBe("");
    const prompt = imagePromptWithoutRenderedText(
      'A bottle on a table. No fear, urgency, scarcity or "Buy Now" language.',
      copy,
    );
    expect(prompt).not.toMatch(/buy now/i);
    expect(prompt).toContain("sales command");
  });

  it("writes the headline into the open cloudy area, not the dark product area", async () => {
    const width = 640;
    const height = 800;
    const source = await sharp({
      create: {
        width,
        height,
        channels: 3,
        background: { r: 18, g: 28, b: 48 },
      },
    })
      .composite([
        {
          input: await sharp({
            create: {
              width,
              height: 280,
              channels: 3,
              background: { r: 214, g: 228, b: 242 },
            },
          })
            .png()
            .toBuffer(),
          top: 0,
          left: 0,
        },
      ])
      .png()
      .toBuffer();

    const region = await openCloudyRegion(source);
    expect(region?.top ?? height).toBeLessThan(height / 2);
    expect(region?.light).toBe(true);

    const stamped = await compositeArtworkText(source, ["انرژی هر روز"]);
    expect(stamped.equals(source)).toBe(false);
    const before = await sharp(source).extract({ left: 80, top: 40, width: 200, height: 80 }).raw().toBuffer();
    const after = await sharp(stamped).extract({ left: 80, top: 40, width: 200, height: 80 }).raw().toBuffer();
    expect(Buffer.compare(before, after)).not.toBe(0);
  });
});
