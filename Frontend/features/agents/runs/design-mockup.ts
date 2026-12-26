export const designMockupRule =
  "When the user says ماک‌آپ or ماک آپ, that means a physical mockup. The finished design is shown applied on a billboard or a similar real display. Write that placement into the production prompt in every language path. This is not facial makeup. Keep the product's shape, texture, label, and colors identical to the reference. Copy every icon and brand mark exactly.";

export const designMockupLine =
  "Show the finished artwork as a physical mockup: it is applied on a billboard or a similar large real-world display and photographed in that place. The product's shape, texture, label, and colors stay identical to the reference. Copy every icon and brand mark exactly.";

export const presentationChangeRule =
  "When the user asks for a presentation change such as blur, a mockup, crop, grain, vignette, black and white, or a lighting change, write that change into the production prompt in every language path. Apply it to the scene around the product. Keep the product's shape, texture, label, colors, and packaging identical to the reference image. Copy every icon and brand mark exactly.";

export const blurPresentationLine =
  "Blur the background and surroundings. Keep the product itself sharp, with its shape, texture, label, and colors unchanged. Keep every icon and brand mark identical to the reference.";

const DESIGN_MOCKUP = /ماک[\s\u200c-]*آپ|mock-?up/iu;

const BLUR =
  /\b(?:blur(?:red|ring)?|bokeh|depth[\s-]*of[\s-]*field|soft[\s-]*focus|motion[\s-]*blur)\b|بلور|محو|بوکه|(?:^|[^\u0600-\u06FF])تار(?:$|[^\u0600-\u06FF])/iu;

const PRESENTATION_CHANGE =
  /\b(?:blur(?:red|ring)?|bokeh|depth[\s-]*of[\s-]*field|soft[\s-]*focus|motion[\s-]*blur|crops?|cropped|cropping|grain|vignette|glow|spotlight|darken|lighten|brighten|fade|sepia|grayscale|black[\s-]*and[\s-]*white)\b|ماک[\s\u200c-]*آپ|mock-?up|بلور|محو|بوکه|کراپ|گرین|سیاه[\s\u200c-]*و[\s\u200c-]*سفید|(?:^|[^\u0600-\u06FF])تار(?:$|[^\u0600-\u06FF])/iu;

export function applyDesignMockup(prompt: string, requestText: string) {
  if (!DESIGN_MOCKUP.test(`${requestText}\n${prompt}`)) return prompt;
  if (prompt.includes(designMockupLine)) return prompt;
  return `${prompt.trim()}\n${designMockupLine}`;
}

export function presentationChangeSentences(text: string) {
  const parts = text
    .split(/\n+|(?<=[.!?؟])\s+/u)
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.length > 0 &&
        part.length <= 400 &&
        PRESENTATION_CHANGE.test(part) &&
        !/^\s*(?:QUESTION|OPTIONS)\s*:/i.test(part),
    );
  return [...new Set(parts)];
}

export function applyPresentationChanges(prompt: string, requestText: string) {
  const lines = presentationChangeSentences(requestText).map(
    (change) =>
      `Requested presentation change, applied around the product: ${change}`,
  );
  if (BLUR.test(requestText) && !prompt.includes(blurPresentationLine)) {
    lines.push(blurPresentationLine);
  }
  const missing = lines.filter((line) => line && !prompt.includes(line));
  if (missing.length === 0) return prompt;
  return `${prompt.trim()}\n${missing.join("\n")}`;
}
