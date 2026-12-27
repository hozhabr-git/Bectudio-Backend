"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BRAIN_CANVAS_PARTS = void 0;
exports.normalizeCanvasLabel = normalizeCanvasLabel;
exports.matchCanvasPart = matchCanvasPart;
exports.BRAIN_CANVAS_PARTS = [
    'آیین های فردی',
    'پرسونای شهر',
    'تجربه مشترک',
    'تعامل',
    'جذبه به شهر',
    'جذب',
    'خروج از شهر',
    'داستان های شهر',
    'رضایت',
    'رنگ',
    'ریسرچ رقبای هم ارزش',
    'ریسرچ رقبای هم صنعت',
    'زبان برند',
    'ساختار',
    'شعار شهر',
    'فرم های کلاسیک و مدرن',
    'قابلیت',
    'قالب فرهنگ',
    'متریال',
    'مخاطب هدف',
    'مدل درآمدی',
    'معیار موفقیت',
    'منابع استراتژیک',
    'موانع و مشکلات',
    'نحوه ارتباط',
    'نقاط تماس پر مراجعه',
    'نقش های مکمل',
    'نور نقطه ای و متمرکز',
    'هدف',
    'وفاداری',
    'برد استراتژی',
    'آرکتایپ',
];
function normalizeCanvasLabel(value) {
    return value
        .normalize('NFKC')
        .replace(/[\u064A\u0649]/g, 'ی')
        .replace(/\u0643/g, 'ک')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/\u200c/g, ' ')
        .replace(/\\/g, '/')
        .replace(/\.[^./]+$/, '')
        .replace(/[_./-]+/g, ' ')
        .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
        .replace(/^\d+\s*/, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}
function levenshtein(left, right) {
    const rows = left.length + 1;
    const cols = right.length + 1;
    const matrix = Array.from({ length: rows }, () => Array(cols).fill(0));
    for (let i = 0; i < rows; i += 1)
        matrix[i][0] = i;
    for (let j = 0; j < cols; j += 1)
        matrix[0][j] = j;
    for (let i = 1; i < rows; i += 1) {
        for (let j = 1; j < cols; j += 1) {
            const cost = left[i - 1] === right[j - 1] ? 0 : 1;
            matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
        }
    }
    return matrix[left.length][right.length];
}
function similarity(left, right) {
    if (!left || !right)
        return 0;
    if (left === right)
        return 1;
    return 1 - levenshtein(left, right) / Math.max(left.length, right.length);
}
function phraseIn(haystack, needle) {
    if (!needle)
        return false;
    return haystack === needle || haystack.startsWith(`${needle} `) || haystack.endsWith(` ${needle}`) || haystack.includes(` ${needle} `);
}
function tokens(value) {
    return value.split(' ').filter((token) => token.length > 1 && token !== 'های' && token !== 'ها' && token !== 'و');
}
function tokenScore(candidate, part) {
    const left = tokens(candidate);
    const right = tokens(part);
    if (left.length < 2 || right.length < 2)
        return 0;
    const rightSet = new Set(right);
    const leftSet = new Set(left);
    const leftHits = left.filter((token) => rightSet.has(token)).length;
    const rightHits = right.filter((token) => leftSet.has(token)).length;
    if (leftHits === left.length)
        return 0.88;
    if (rightHits === right.length)
        return 0.84;
    return 0;
}
function scoreCandidate(candidate, part) {
    if (!candidate || !part)
        return 0;
    if (candidate === part)
        return 1;
    if (phraseIn(candidate, part))
        return 0.96;
    if (part.length >= 4 && phraseIn(part, candidate) && candidate.length >= 4)
        return 0.9;
    const byTokens = tokenScore(candidate, part);
    if (byTokens)
        return byTokens;
    const ratio = similarity(candidate, part);
    if (part.length <= 3)
        return ratio >= 0.9 ? ratio : 0;
    return ratio >= 0.7 ? ratio : 0;
}
function matchCanvasPart(entryPath, extraParts = []) {
    const parts = [...new Set([...exports.BRAIN_CANVAS_PARTS, ...extraParts])];
    const segments = entryPath
        .replace(/\\/g, '/')
        .split('/')
        .map((segment) => segment.trim())
        .filter(Boolean);
    const fileName = segments[segments.length - 1] ?? '';
    const folderNames = segments.slice(0, -1);
    const candidates = [normalizeCanvasLabel(fileName), ...folderNames.map((name) => normalizeCanvasLabel(name)), normalizeCanvasLabel(entryPath)];
    let best = null;
    for (const part of parts) {
        const normalizedPart = normalizeCanvasLabel(part);
        const score = Math.max(...candidates.map((candidate) => scoreCandidate(candidate, normalizedPart)));
        if (score <= 0)
            continue;
        if (!best || score > best.score || (score === best.score && normalizedPart.length > normalizeCanvasLabel(best.part).length)) {
            best = { part, score };
        }
    }
    return best?.part ?? null;
}
//# sourceMappingURL=canvas-parts.js.map