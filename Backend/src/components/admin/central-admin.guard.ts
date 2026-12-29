import { CanActivate, ExecutionContext, ForbiddenException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUUID } from 'class-validator';
import type { Request } from 'express';

export type CentralAdminRequest = Request & { centralAdmin: { id: string; authUserId: string } };

/** Only the dedicated studio-access controller accepts central Supabase sessions. */
@Injectable()
export class CentralAdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<CentralAdminRequest>();
    const token = /^Bearer ([^ ]+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException('Authentication required');
    const base = this.config.get<string>('CENTRAL_ADMIN_SUPABASE_URL')?.replace(/\/$/, '');
    const key = this.config.get<string>('CENTRAL_ADMIN_SUPABASE_SERVICE_KEY');
    if (!base || !key) throw new ServiceUnavailableException('Central admin connection is not configured');

    // Let the trusted auth service verify the actual session. Never use decoded
    // claims, client role headers, or the user's editable metadata for authority.
    const userResponse = await this.fetch(`${base}/auth/v1/user`, key, token);
    if (userResponse.status === 401 || userResponse.status === 403)
      throw new UnauthorizedException('Invalid or expired session');
    if (!userResponse.ok) throw new ServiceUnavailableException('Central authentication unavailable');
    const user = await userResponse.json() as { id?: string };
    if (!user.id || !isUUID(user.id)) throw new UnauthorizedException('Invalid or expired session');
    const profileResponse = await this.fetch(
      `${base}/rest/v1/users_profile?auth_user_id=eq.${user.id}&select=id,global_role&limit=2`, key, key,
    );
    if (!profileResponse.ok) throw new ServiceUnavailableException('Central authorization unavailable');
    const profiles = await profileResponse.json() as Array<{ id: string; global_role: string }>;
    if (!Array.isArray(profiles) || profiles.length !== 1 ||
        profiles[0].global_role !== 'PLATFORM_OWNER' || !isUUID(profiles[0].id))
      throw new ForbiddenException('Insufficient permissions');
    request.centralAdmin = { id: profiles[0].id, authUserId: user.id };
    return true;
  }

  private async fetch(url: string, key: string, token: string) {
    try {
      return await fetch(url, {
        headers: { apikey: key, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000), redirect: 'error', cache: 'no-store',
      });
    } catch {
      throw new ServiceUnavailableException('Central authentication unavailable');
    }
  }
}
