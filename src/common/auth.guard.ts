import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Role } from '../contracts';
import { TokenService } from '../helper/token.service';
import { UserEntity, publicUser } from '../database/user.entity';
import { AuthRequest, PUBLIC, ROLE_KEY } from './auth.decorators';
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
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
    request.user = publicUser(user);
    request.userId = user.id;
    request.role = user.role;
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLE_KEY, targets);
    if (roles?.length && !roles.includes(user.role))
      throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
