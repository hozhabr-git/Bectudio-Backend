import { assertLegacyAccountActive } from '../helper/legacy-auth';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { GlobalRole, Role } from '../contracts';
import { isSuperAdminEmail } from '../helper/access';
import { TokenService } from '../helper/token.service';
import { UserEntity, publicUser } from '../database/user.entity';
import { AuthRequest, GLOBAL_ROLE_KEY, PUBLIC, ROLE_KEY, SUPERADMIN_KEY } from './auth.decorators';
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly config: ConfigService,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const match = /^Bearer ([^ ]+)$/i.exec(request.headers.authorization ?? '');
    if (!match) throw new UnauthorizedException('Authentication required');
    let claims;
    try {
      claims = await this.tokens.verify(match[1]);
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }
    // Reload the user so deleted accounts and changed roles take effect immediately.
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.tokenVersion')
      .where('user.id = :id', { id: claims.sub })
      .getOne();
    if (!user || user.tokenVersion !== claims.version)
      throw new UnauthorizedException('Session revoked');
    await assertLegacyAccountActive(this.users, user);
    const superAdminEmail = this.config.get<string>('SUPERADMIN_EMAIL');
    const superAdmin = user.globalRole === 'platform_owner' || isSuperAdminEmail(user.email, superAdminEmail);
    request.user = publicUser(user, superAdminEmail);
    request.userId = user.id;
    request.role = user.role;
    request.globalRole = user.globalRole;
    request.superAdmin = superAdmin;
    if (this.reflector.getAllAndOverride<boolean>(SUPERADMIN_KEY, targets) && !superAdmin)
      throw new ForbiddenException('Insufficient permissions');
    if (superAdmin) return true;
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLE_KEY, targets);
    if (roles?.length && !roles.includes(user.role))
      throw new ForbiddenException('Insufficient permissions');
    const globalRoles = this.reflector.getAllAndOverride<GlobalRole[]>(GLOBAL_ROLE_KEY, targets);
    if (globalRoles?.length && !globalRoles.includes(user.globalRole))
      throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
