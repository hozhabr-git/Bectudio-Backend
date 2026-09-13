import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { Role, User } from '../contracts';
export const PUBLIC = 'auth:public';
export const ROLE_KEY = 'auth:roles';
export const Public = () => SetMetadata(PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLE_KEY, roles);
export interface AuthRequest extends Request {
  user: User;
  userId: string;
  role: Role;
  requestId: string;
}
export const CurrentUser = createParamDecorator(
  (field: keyof User | undefined, context: ExecutionContext) => {
    const user = context.switchToHttp().getRequest<AuthRequest>().user;
    return field ? user?.[field] : user;
  },
);
