export const EMBEDDING_DIMENSIONS = 1536;
export const LOCAL_EMBEDDING_MODEL = 'local-hash-v1';
export const OPENAI_EMBEDDING_MODEL = 'text-embedding-3-small';

export function chunkText(text: string, size = 700, overlap = 80) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    const end = Math.min(clean.length, start + size);
    chunks.push(clean.slice(start, end));
    if (end === clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

export function hashEmbedding(text: string) {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  const tokens = text.toLowerCase().match(/[a-z0-9\u0600-\u06ff]+/g) ?? [];
  for (const token of tokens) {
    let hash = 2166136261;
    for (let index = 0; index < token.length; index += 1) {
      hash ^= token.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    const bucket = Math.abs(hash) % EMBEDDING_DIMENSIONS;
    vector[bucket] += hash & 1 ? 1 : -1;
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / norm);
}

export function toVectorLiteral(vector: number[]) {
  return `[${vector.join(',')}]`;
}

export async function embedText(text: string, apiKey?: string) {
  const key = apiKey?.trim();
  if (key) {
    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: OPENAI_EMBEDDING_MODEL, input: text }),
    });
    if (response.ok) {
      const body = (await response.json()) as { data?: { embedding?: number[] }[] };
      const vector = body.data?.[0]?.embedding;
      if (vector?.length === EMBEDDING_DIMENSIONS) return { model: OPENAI_EMBEDDING_MODEL, vector };
    }
  }
  return { model: LOCAL_EMBEDDING_MODEL, vector: hashEmbedding(text) };
}
