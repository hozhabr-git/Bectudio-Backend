import { createHash, randomBytes } from 'node:crypto';

const PREFIX = 'bext_';

export function normalizeAccessKey(rawKey: string) {
  return rawKey.trim();
}

export function hashAccessKey(rawKey: string) {
  return createHash('sha256').update(normalizeAccessKey(rawKey)).digest('hex');
}

export function generateAccessKey() {
  const rawKey = `${PREFIX}${randomBytes(32).toString('base64url')}`;
  return {
    rawKey,
    keyPrefix: rawKey.slice(0, 16),
    keyHash: hashAccessKey(rawKey),
  };
}
