"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeAccessKey = normalizeAccessKey;
exports.hashAccessKey = hashAccessKey;
exports.generateAccessKey = generateAccessKey;
const node_crypto_1 = require("node:crypto");
const PREFIX = 'bext_';
function normalizeAccessKey(rawKey) {
    return rawKey.trim();
}
function hashAccessKey(rawKey) {
    return (0, node_crypto_1.createHash)('sha256').update(normalizeAccessKey(rawKey)).digest('hex');
}
function generateAccessKey() {
    const rawKey = `${PREFIX}${(0, node_crypto_1.randomBytes)(32).toString('base64url')}`;
    return {
        rawKey,
        keyPrefix: rawKey.slice(0, 16),
        keyHash: hashAccessKey(rawKey),
    };
}
//# sourceMappingURL=access-key.js.map