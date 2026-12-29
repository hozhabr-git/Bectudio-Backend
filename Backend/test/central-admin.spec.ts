import 'reflect-metadata';
import { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CentralAdminGuard } from '../src/components/admin/central-admin.guard';

const authId = 'c799e833-0692-487b-b899-fd67dfb2b970';
const profileId = 'c12dc6a2-7484-4437-90a0-7de124be9adb';
const config = new ConfigService({ CENTRAL_ADMIN_SUPABASE_URL: 'https://auth.example', CENTRAL_ADMIN_SUPABASE_SERVICE_KEY: 'test-service-key' });
const guard = new CentralAdminGuard(config);
function context(authorization?: string) {
  const req = { headers: { authorization }, centralAdmin: undefined };
  return { req, ctx: { switchToHttp: () => ({ getRequest: () => req }) } as ExecutionContext };
}
function reply(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status }); }

describe('central platform-owner verification', () => {
  afterEach(() => jest.restoreAllMocks());

  it('requires a bearer session before calling upstream', async () => {
    const fetch = jest.spyOn(global, 'fetch');
    await expect(guard.canActivate(context().ctx)).rejects.toMatchObject({ status: 401 });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('is disabled without explicit trusted configuration', async () => {
    await expect(new CentralAdminGuard(new ConfigService({})).canActivate(context('Bearer session').ctx))
      .rejects.toMatchObject({ status: 503 });
  });
  it('rejects invalid or expired sessions without reading profiles', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(reply({}, 401));
    await expect(guard.canActivate(context('Bearer invalid-session').ctx)).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([{ profiles: [] }, { profiles: [{ id: profileId, global_role: 'REGISTERED_USER' }] }, { profiles: [{ id: profileId, global_role: 'BRAND_OWNER' }] }])
    ('rejects non-platform profiles, including owner claims in editable metadata: %j', async ({ profiles }) => {
      jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply({ id: authId, user_metadata: { global_role: 'PLATFORM_OWNER' } }))
        .mockResolvedValueOnce(reply(profiles));
      await expect(guard.canActivate(context('Bearer user-session').ctx)).rejects.toMatchObject({ status: 403 });
    });
  it('accepts a verified owner profile and obtains the actor from that profile', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply({ id: authId }))
      .mockResolvedValueOnce(reply([{ id: profileId, global_role: 'PLATFORM_OWNER' }]));
    const { req, ctx } = context('Bearer verified-session');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.centralAdmin).toEqual({ id: profileId, authUserId: authId });
    expect(fetch.mock.calls[0][1]?.headers).toEqual({ apikey: 'test-service-key', Authorization: 'Bearer verified-session' });
    expect(fetch.mock.calls[1][0]).toBe(`https://auth.example/rest/v1/users_profile?auth_user_id=eq.${authId}&select=id,global_role&limit=2`);
  });
  it('fails closed when the role lookup is unavailable', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply({ id: authId })).mockResolvedValueOnce(reply({}, 503));
    await expect(guard.canActivate(context('Bearer session').ctx)).rejects.toMatchObject({ status: 503 });
  });
  it('does not follow redirects or continue on network failure', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('upstream offline'));
    await expect(guard.canActivate(context('Bearer session').ctx)).rejects.toMatchObject({ status: 503 });
    expect(fetch.mock.calls[0][1]).toMatchObject({ redirect: 'error', cache: 'no-store' });
  });
});
