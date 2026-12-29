import type { BrainAttachment } from "./types";
import type { BrandBrainRetrievedSource } from "@/features/agents/brain/types";
import { buildUntrustedKnowledgeContext } from "@/features/rag/prompt-context";
export function buildBrainAttachmentKnowledge(
  items: BrainAttachment[],
  brandId: string,
  query: string,
) {
  if (items.some((item) => item.brandId !== brandId))
    throw new Error("Brain attachment brand mismatch");
  const terms = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 2);
  const ranked = items
    .map((item) => ({
      item,
      score: terms.reduce(
        (score, term) =>
          score +
          (item.title.toLowerCase().includes(term) ? 5 : 0) +
          (item.description.toLowerCase().includes(term) ? 3 : 0) +
          (item.extractedText.toLowerCase().includes(term) ? 1 : 0),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  let remaining = 60000;
  const perFile = Math.floor(60000 / Math.min(12, Math.max(1, ranked.length)));
  const selected = ranked.slice(0, 12).flatMap(({ item }) => {
    if (remaining <= 0) return [];
    const text = `Title: ${item.title}\nKind: ${item.kind}\nLinked question: ${item.questionId ?? "Brand-wide"}\nOwner description: ${item.description}\nExtracted source / image observations:\n${item.extractedText}`;
    const available = Math.min(perFile, remaining);
    const chunkText =
      text.slice(0, available) +
      (text.length > available ? "\n[Excerpt; remaining source omitted]" : "");
    remaining -= chunkText.length;
    return [
      { item, chunkText, fileName: `پیوست مغز برند · ${item.title}`, score: 1 },
    ];
  });
  const retrievedSources: BrandBrainRetrievedSource[] = selected.map(
    ({ item, fileName }) => ({
      fileName,
      score: null,
      providerFileId: null,
      attributes: {
        sourceType: "brain_attachment",
        brandId,
        attachmentId: item.id,
        kind: item.kind,
        questionId: item.questionId ?? "",
      },
    }),
  );
  const index = items.map((item) => ({
    title: item.title,
    kind: item.kind,
    questionId: item.questionId,
  }));
  return {
    context: items.length
      ? `Brain attachment index (reference data): ${JSON.stringify(index)}\n\n${buildUntrustedKnowledgeContext(selected)}`
      : "",
    retrievedSources,
    displaySources: retrievedSources.map(({ fileName, score }) => ({
      fileName,
      score,
    })),
  };
}
