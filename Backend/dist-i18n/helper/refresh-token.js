"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRefreshToken = createRefreshToken;
exports.hashRefreshToken = hashRefreshToken;
const node_crypto_1 = require("node:crypto");
function createRefreshToken() {
    const raw = (0, node_crypto_1.randomBytes)(32).toString('base64url');
    return { raw, hash: hashRefreshToken(raw) };
}
function hashRefreshToken(raw) {
    return (0, node_crypto_1.createHash)('sha256').update(raw).digest('hex');
}
//# sourceMappingURL=refresh-token.js.map