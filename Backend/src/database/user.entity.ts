import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { GlobalRole, Role, User } from '../contracts';
import { isSuperAdminEmail } from '../helper/access';
import type { PasswordAlgo } from '../helper/password';

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true, length: 254 }) email!: string;
  @Column({ length: 100 }) name!: string;
  @Column({ select: false, nullable: true, type: 'varchar' }) passwordHash!: string | null;
  @Column({ select: false, type: 'varchar', length: 16, default: 'argon2' }) passwordAlgo!: PasswordAlgo;
  @Column({ unique: true, nullable: true, type: 'varchar', length: 64 }) googleId!: string | null;
  @Column({ unique: true, nullable: true, type: 'uuid' }) authUserId!: string | null;
  @Column({ type: 'enum', enum: ['admin', 'user'], default: 'user' }) role!: Role;
  @Column({
    type: 'enum',
    enum: ['registered_user', 'platform_owner', 'supervisor', 'internal_specialist'],
    default: 'registered_user',
  })
  globalRole!: GlobalRole;
  @Column({ default: 0, select: false }) tokenVersion!: number;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
}

export function publicUser(user: UserEntity, superAdminEmail?: string): User {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    globalRole: user.globalRole,
    superAdmin: user.globalRole === 'platform_owner' || isSuperAdminEmail(user.email, superAdminEmail),
    createdAt: user.createdAt.toISOString(),
  };
}
