import { assertLegacyAccountActive } from '../src/helper/legacy-auth';
import type { Repository } from 'typeorm';
import type { UserEntity } from '../src/database/user.entity';
describe('imported account lifecycle', () => {
  const query = jest.fn();
  const repository = { query } as unknown as Repository<UserEntity>;
  beforeEach(() => { process.env.LEGACY_AUTH_ENABLED='true'; query.mockReset(); });
  afterEach(() => { delete process.env.LEGACY_AUTH_ENABLED; });
  it('rejects deleted, banned or detached imported accounts', async () => {
    query.mockResolvedValue([]);
    await expect(assertLegacyAccountActive(repository, { id:'profile',authUserId:'auth' } as UserEntity)).rejects.toThrow('Account unavailable');
  });
  it('checks both auth and profile identities for imported accounts', async () => {
    query.mockResolvedValue([{ '?column?':1 }]);
    await expect(assertLegacyAccountActive(repository, { id:'profile',authUserId:'auth' } as UserEntity)).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledWith(expect.stringContaining('a.banned_until<=now()'), ['auth','profile']);
  });
  it('leaves backend-native accounts on the backend user lifecycle', async () => {
    await assertLegacyAccountActive(repository, { id:'profile',authUserId:null } as UserEntity);
    expect(query).not.toHaveBeenCalled();
  });
});
