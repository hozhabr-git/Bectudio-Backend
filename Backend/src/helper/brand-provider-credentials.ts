import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { decryptSecret } from './provider-key-crypto';

// The credential store is shared with the frontend, even when the local Nest
// application database and Supabase run in separate containers.
export async function resolveBrandEmbeddingKey(brandId: string, config: ConfigService): Promise<string> {
  const base = config.get<string>('PROVIDER_SETTINGS_SUPABASE_URL')?.replace(/\/$/, '');
  const serviceKey = config.get<string>('PROVIDER_SETTINGS_SERVICE_ROLE_KEY');
  if (!base || !serviceKey) throw new ServiceUnavailableException('Brand API key storage is not configured.');
  async function rows(table: string, params: Record<string, string>) {
    const response = await fetch(`${base}/rest/v1/${table}?${new URLSearchParams(params)}`, {
      headers: { apikey: serviceKey!, Authorization: `Bearer ${serviceKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new ServiceUnavailableException('Could not verify brand API key settings.');
    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new ServiceUnavailableException('Could not verify brand API key settings.');
    return data as Array<Record<string, unknown>>;
  }
  const [preference] = await rows('brand_provider_preferences', { brand_id: `eq.${brandId}`, select: 'is_guest' });
  if (preference?.is_guest === true) {
    const [stored] = await rows('brand_api_keys', { brand_id: 'is.null', provider: 'eq.OPENAI', is_active: 'eq.true', select: 'encrypted_key' });
    if (typeof stored?.encrypted_key === 'string') {
      try { return decryptSecret(stored.encrypted_key); }
      catch { throw new ServiceUnavailableException('The platform OpenAI key cannot be read.'); }
    }
    const key = config.get<string>('OPENAI_API_KEY')?.trim();
    if (!key) throw new ServiceUnavailableException('The platform OpenAI key is not configured.');
    return key;
  }
  const [provider] = await rows('provider_settings', { provider: 'eq.OPENAI', select: 'enabled' });
  if (provider?.enabled !== true) throw new ServiceUnavailableException('OpenAI is disabled for brand API keys.');
  const [stored] = await rows('brand_provider_credentials', { brand_id: `eq.${brandId}`, provider: 'eq.OPENAI', select: 'encrypted_key' });
  if (typeof stored?.encrypted_key !== 'string') throw new ServiceUnavailableException('This brand needs its own OpenAI API key.');
  try {
    const key = decryptSecret(stored.encrypted_key).trim();
    if (key) return key;
  } catch { /* Never fall back to a platform key. */ }
  throw new ServiceUnavailableException('This brand’s OpenAI key cannot be read. Replace it in brand settings.');
}
