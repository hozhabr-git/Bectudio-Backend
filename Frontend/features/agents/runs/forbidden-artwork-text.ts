const FORBIDDEN_EXAMPLE =
  /(?:\bno\b|\bnot\b|\bnever\b|\bwithout\b|\bavoid\b|don't|do not|scarcity|بدون|نه)/i;

export const avoidedWordingRule =
  "Do not invent a sales command or a shop button. Wording a brief names only as something to avoid is not copy. Do not paint a review notice, a compliance stamp, or a bracketed label on the image.";

/** The skill's review flag is for the chat, not lettering on the picture. */
export function stripRegulatoryReviewMark(prompt: string) {
  return prompt
    .replace(
      /(?:^|[؛;\n])?\s*[^.!?\n؟؛;]*?(?:\[\s*LOCAL REGULATORY REVIEW REQUIRED\s*\]|LOCAL REGULATORY REVIEW REQUIRED|بازبینی مقررات)[^.!?\n؟؛;]*[.!?؟]?/gi,
      "",
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function quoteIsForbiddenExample(text: string, index: number) {
  const start = Math.max(
    0,
    text.lastIndexOf(".", index),
    text.lastIndexOf("\n", index),
    index - 140,
  );
  return FORBIDDEN_EXAMPLE.test(text.slice(start, index));
}

/** Drop example phrases the brief tells the model not to use, including a sales command. */
export function stripForbiddenArtworkExamples(prompt: string) {
  return prompt
    .replace(/[«"]([^»"\n]{2,70})[»"]/g, (match, _phrase, offset) =>
      quoteIsForbiddenExample(prompt, offset) ? "" : match,
    )
    .replace(/\bbuy now\b/gi, "");
}

export function promptWithoutForbiddenSalesText(prompt: string) {
  const stripped = stripRegulatoryReviewMark(stripForbiddenArtworkExamples(prompt));
  if (stripped === prompt || stripped.includes(avoidedWordingRule)) return stripped;
  return `${avoidedWordingRule}\n${stripped}`;
}
