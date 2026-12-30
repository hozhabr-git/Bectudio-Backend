import type { DataSource } from 'typeorm';
import { PlatformProviderService } from '../components/platform/provider.service';
export async function resolveBrandEmbeddingKey(brandId: string, database: DataSource): Promise<string> {
  return new PlatformProviderService(database).key('OPENAI', brandId);
}
