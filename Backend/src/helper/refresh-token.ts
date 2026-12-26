import { createHash, randomBytes } from 'node:crypto';

export function createRefreshToken() {
  const raw = randomBytes(32).toString('base64url');
  return { raw, hash: hashRefreshToken(raw) };
}

export function hashRefreshToken(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}
