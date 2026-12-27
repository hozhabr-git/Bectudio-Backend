"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENAI_EMBEDDING_MODEL = exports.LOCAL_EMBEDDING_MODEL = exports.EMBEDDING_DIMENSIONS = void 0;
exports.chunkText = chunkText;
exports.hashEmbedding = hashEmbedding;
exports.toVectorLiteral = toVectorLiteral;
exports.embedText = embedText;
exports.EMBEDDING_DIMENSIONS = 1536;
exports.LOCAL_EMBEDDING_MODEL = 'local-hash-v1';
exports.OPENAI_EMBEDDING_MODEL = 'text-embedding-3-small';
function chunkText(text, size = 700, overlap = 80) {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean)
        return [];
    const chunks = [];
    let start = 0;
    while (start < clean.length) {
        const end = Math.min(clean.length, start + size);
        chunks.push(clean.slice(start, end));
        if (end === clean.length)
            break;
        start = Math.max(end - overlap, start + 1);
    }
    return chunks;
}
function hashEmbedding(text) {
    const vector = new Array(exports.EMBEDDING_DIMENSIONS).fill(0);
    const tokens = text.toLowerCase().match(/[a-z0-9\u0600-\u06ff]+/g) ?? [];
    for (const token of tokens) {
        let hash = 2166136261;
        for (let index = 0; index < token.length; index += 1) {
            hash ^= token.charCodeAt(index);
            hash = Math.imul(hash, 16777619);
        }
        const bucket = Math.abs(hash) % exports.EMBEDDING_DIMENSIONS;
        vector[bucket] += hash & 1 ? 1 : -1;
    }
    const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
    return vector.map((value) => value / norm);
}
function toVectorLiteral(vector) {
    return `[${vector.join(',')}]`;
}
async function embedText(text, apiKey) {
    const key = apiKey?.trim();
    if (key) {
        const response = await fetch('https://api.openai.com/v1/embeddings', {
            method: 'POST',
            headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: exports.OPENAI_EMBEDDING_MODEL, input: text }),
        });
        if (response.ok) {
            const body = (await response.json());
            const vector = body.data?.[0]?.embedding;
            if (vector?.length === exports.EMBEDDING_DIMENSIONS)
                return { model: exports.OPENAI_EMBEDDING_MODEL, vector };
        }
    }
    return { model: exports.LOCAL_EMBEDDING_MODEL, vector: hashEmbedding(text) };
}
//# sourceMappingURL=embedding.js.map