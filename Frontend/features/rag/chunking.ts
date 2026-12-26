export const KNOWLEDGE_CHUNK_CHARS = 1600;
export const KNOWLEDGE_CHUNK_OVERLAP = 200;

export function estimateTokenCount(text: string): number {
  return Math.max(1, Math.ceil(text.trim().length / 4));
}

export function chunkKnowledgeText(text: string): string[] {
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!normalized) return [];
  if (normalized.length <= KNOWLEDGE_CHUNK_CHARS) return [normalized];

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + KNOWLEDGE_CHUNK_CHARS, normalized.length);
    if (end < normalized.length) {
      const paragraphBreak = normalized.lastIndexOf("\n\n", end);
      const lineBreak = normalized.lastIndexOf("\n", end);
      const breakAt =
        paragraphBreak > start + KNOWLEDGE_CHUNK_CHARS / 3
          ? paragraphBreak
          : lineBreak > start + KNOWLEDGE_CHUNK_CHARS / 3
            ? lineBreak
            : end;
      end = breakAt;
    }

    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    start = Math.max(end - KNOWLEDGE_CHUNK_OVERLAP, start + 1);
  }

  return chunks;
}
