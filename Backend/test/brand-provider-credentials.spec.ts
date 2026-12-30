import { ConfigService } from '@nestjs/config';
import { resolveBrandEmbeddingKey } from '../src/helper/brand-provider-credentials';
import { encryptSecret } from '../src/helper/provider-key-crypto';
const fetchMock = jest.fn();
const config = new ConfigService({ PROVIDER_SETTINGS_SUPABASE_URL: 'http://localhost:54321', PROVIDER_SETTINGS_SERVICE_ROLE_KEY: 'test-service', OPENAI_API_KEY: 'platform-key' });
let guest = false, credential: string | null = null;
const originalFetch = global.fetch;
const originalKey = process.env.KEY_ENCRYPTION_KEY;
beforeEach(() => {
  guest = false; credential = null; fetchMock.mockReset(); global.fetch = fetchMock;
  process.env.KEY_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  fetchMock.mockImplementation(async (url: string) => {
    const path = new URL(url).pathname;
    const data = path.endsWith('brand_provider_preferences') ? [{ is_guest: guest }] : path.endsWith('provider_settings') ? [{ enabled: true }] : path.endsWith('brand_provider_credentials') && credential ? [{ encrypted_key: credential }] : [];
    return { ok: true, json: async () => data };
  });
});
afterEach(() => { global.fetch = originalFetch; if (originalKey === undefined) delete process.env.KEY_ENCRYPTION_KEY; else process.env.KEY_ENCRYPTION_KEY = originalKey; });
it('blocks non-guests without keys instead of falling back to the platform', async () => {
  await expect(resolveBrandEmbeddingKey('nazari', config)).rejects.toThrow('own OpenAI API key');
  expect(fetchMock.mock.calls.every(([url]) => !url.includes('/brand_api_keys?'))).toBe(true);
});
it('decrypts the selected brand key using the shared storage format', async () => {
  credential = encryptSecret('brand-openai-key');
  await expect(resolveBrandEmbeddingKey('nazari', config)).resolves.toBe('brand-openai-key');
  const [url] = fetchMock.mock.calls.find(([value]) => value.includes('/brand_provider_credentials?'));
  expect(new URL(url).searchParams.get('brand_id')).toBe('eq.nazari');
});
it('uses a platform key only for a guest brand', async () => {
  guest = true;
  credential = 'unreadable-brand-key';
  await expect(resolveBrandEmbeddingKey('guest', config)).resolves.toBe('platform-key');
  expect(fetchMock.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
    '/rest/v1/brand_provider_preferences',
    '/rest/v1/brand_api_keys',
  ]);
  expect(new URL(fetchMock.mock.calls[1][0]).searchParams.get('brand_id')).toBe('is.null');
});
it('does not read a guest brand key when the platform key is missing', async () => {
  guest = true;
  credential = encryptSecret('brand-key');
  const noPlatformKey = new ConfigService({ PROVIDER_SETTINGS_SUPABASE_URL: 'http://localhost:54321', PROVIDER_SETTINGS_SERVICE_ROLE_KEY: 'test-service', OPENAI_API_KEY: '' });
  await expect(resolveBrandEmbeddingKey('guest', noPlatformKey)).rejects.toThrow('platform OpenAI key is not configured');
  expect(fetchMock.mock.calls.some(([url]) => url.includes('/brand_provider_credentials?'))).toBe(false);
});
it('does not fall back after credential or database failures', async () => {
  credential = 'unreadable';
  await expect(resolveBrandEmbeddingKey('nazari', config)).rejects.toThrow('cannot be read');
  fetchMock.mockResolvedValue({ ok: false });
  await expect(resolveBrandEmbeddingKey('nazari', config)).rejects.toThrow('Could not verify');
});
