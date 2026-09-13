import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { Role, User } from '../contracts';

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true, length: 254 }) email!: string;
  @Column({ length: 100 }) name!: string;
  @Column({ select: false, nullable: true, type: 'varchar' }) passwordHash!: string | null;
  @Column({ unique: true, nullable: true, type: 'varchar', length: 64 }) googleId!: string | null;
  @Column({ type: 'enum', enum: ['admin', 'user'], default: 'user' }) role!: Role;
  @Column({ default: 0, select: false }) tokenVersion!: number;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
}

export function publicUser(user: UserEntity): User {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}
