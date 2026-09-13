import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '../src/helper/token.service';
import { hashPassword, verifyPassword } from '../src/helper/password';
import { validateEnvironment } from '../src/configuration/environment';
const config = {
  JWT_SECRET: 's'.repeat(64),
  JWT_ISSUER: 'test-api',
  JWT_AUDIENCE: 'test-web',
  JWT_TTL_SECONDS: 900,
};
it('hashes passwords with Argon2id and rejects wrong passwords', async () => {
  const hash = await hashPassword('test-password-123');
  expect(hash).toContain('$argon2id$');
  expect(await verifyPassword(hash, 'test-password-123')).toBe(true);
  expect(await verifyPassword(hash, 'incorrect')).toBe(false);
});
it('rejects expired tokens and wrong audiences', async () => {
  const jwt = new JwtService(),
    tokens = new TokenService(jwt, new ConfigService(config));
  const base = {
    secret: config.JWT_SECRET,
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
  };
  const payload = { sub: '00000000-0000-4000-8000-000000000001', version: 0 };
  await expect(
    tokens.verify(await jwt.signAsync(payload, { ...base, expiresIn: -1 })),
  ).rejects.toThrow();
  await expect(
    tokens.verify(await jwt.signAsync(payload, { ...base, audience: 'wrong', expiresIn: 900 })),
  ).rejects.toThrow();
});
it('fails startup for weak secrets or production HTTP origins', () => {
  const base = {
    DATABASE_URL: 'postgresql://localhost/test',
    CORS_ORIGINS: 'http://localhost:3000',
    JWT_SECRET: 's'.repeat(64),
  };
  expect(() => validateEnvironment({ ...base, JWT_SECRET: 'weak' })).toThrow();
  expect(() => validateEnvironment({ ...base, JWT_SECRET: 'REPLACE_' + 'x'.repeat(48) })).toThrow();
  expect(() => validateEnvironment({ ...base, NODE_ENV: 'production' })).toThrow();
});
