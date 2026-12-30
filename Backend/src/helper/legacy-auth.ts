import { UnauthorizedException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { UserEntity } from '../database/user.entity';

// Imported accounts retain the legacy provider's ban/deletion controls.
// Backend-native accounts have no authUserId and use the normal user lifecycle.
export async function assertLegacyAccountActive(users: Repository<UserEntity>, user: UserEntity) {
  if (process.env.LEGACY_AUTH_ENABLED !== 'true' || !user.authUserId) return;
  const rows = await users.query(`SELECT 1 FROM auth.users a
    JOIN public.users_profile p ON p.auth_user_id=a.id
    WHERE a.id=$1 AND p.id=$2 AND a.deleted_at IS NULL
    AND (a.banned_until IS NULL OR a.banned_until<=now())`, [user.authUserId, user.id]);
  if (!rows.length) throw new UnauthorizedException('Account unavailable');
}
