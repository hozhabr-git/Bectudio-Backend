import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { GlobalRole, Role, User } from '../contracts';
export const PUBLIC = 'auth:public';
export const ROLE_KEY = 'auth:roles';
export const GLOBAL_ROLE_KEY = 'auth:global-roles';
export const SUPERADMIN_KEY = 'auth:superadmin';
export const BRAND_OWNER_KEY = 'auth:brand-owner';
export const Public = () => SetMetadata(PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLE_KEY, roles);
export const GlobalRoles = (...roles: GlobalRole[]) => SetMetadata(GLOBAL_ROLE_KEY, roles);
export const SuperAdmin = () => SetMetadata(SUPERADMIN_KEY, true);
export const BrandOwner = () => SetMetadata(BRAND_OWNER_KEY, true);
export interface AuthRequest extends Request {
  user: User;
  userId: string;
  role: Role;
  globalRole: GlobalRole;
  superAdmin: boolean;
  requestId: string;
}
export const CurrentUser = createParamDecorator(
  (field: keyof User | undefined, context: ExecutionContext) => {
    const user = context.switchToHttp().getRequest<AuthRequest>().user;
    return field ? user?.[field] : user;
  },
);
