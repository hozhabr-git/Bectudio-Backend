import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('brands')
export class BrandEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ length: 200 }) name!: string;
  @Column({ type: 'varchar', length: 200, nullable: true }) industry!: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) website!: string | null;
  @Column({ type: 'varchar', length: 40, default: 'CREATED' }) status!: string;
  @Index()
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy!: string | null;
  @Column({ name: 'owner_note', type: 'text', nullable: true }) ownerNote!: string | null;
  @Column({ name: 'studio_visibility', type: 'jsonb', default: () => "'{}'" }) studioVisibility!: Record<string, boolean>;
  @Column({ name: 'owner_note_updated_at', type: 'timestamptz', nullable: true }) ownerNoteUpdatedAt!: Date | null;
  @Column({ name: 'owner_note_updated_by', type: 'uuid', nullable: true }) ownerNoteUpdatedBy!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}

@Entity('plans')
export class PlanEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true, length: 120 }) name!: string;
  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true }) price!: string | null;
  @Column({ type: 'varchar', length: 8, default: 'USD' }) currency!: string;
  @Column({ name: 'duration_days', type: 'int', nullable: true }) durationDays!: number | null;
  @Column({ name: 'included_modules', type: 'jsonb', default: () => "'[]'" }) includedModules!: string[];
  @Column({ name: 'included_agents', type: 'jsonb', default: () => "'[]'" }) includedAgents!: string[];
  @Column({ name: 'is_active', default: true }) isActive!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('brand_memberships')
@Index(['brandId', 'userId', 'role'], { unique: true })
export class BrandMembershipEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'brand_id', type: 'uuid' })
  brandId!: string;
  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;
  @Column({ type: 'varchar', length: 40 }) role!: string;
  @Column({ type: 'varchar', length: 40, default: 'ACTIVE' }) status!: string;
  @Column({ name: 'invited_by', type: 'uuid', nullable: true }) invitedBy!: string | null;
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true }) expiresAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('brand_entitlements')
export class BrandEntitlementEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'brand_id', type: 'uuid' })
  brandId!: string;
  @Index()
  @Column({ name: 'plan_id', type: 'uuid' })
  planId!: string;
  @Column({ type: 'varchar', length: 40 }) source!: string;
  @Column({ type: 'varchar', length: 40, default: 'ACTIVE' }) status!: string;
  @Column({ name: 'starts_at', type: 'timestamptz' }) startsAt!: Date;
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true }) expiresAt!: Date | null;
  @Column({ name: 'granted_by', type: 'uuid', nullable: true }) grantedBy!: string | null;
  @Column({ name: 'manual_reference', type: 'varchar', length: 200, nullable: true }) manualReference!: string | null;
  @Column({ name: 'internal_note', type: 'text', nullable: true }) internalNote!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('access_keys')
export class AccessKeyEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'key_hash', unique: true, length: 64 }) keyHash!: string;
  @Index()
  @Column({ name: 'key_prefix', length: 32 })
  keyPrefix!: string;
  @Column({ type: 'varchar', length: 40 }) type!: string;
  @Column({ type: 'varchar', length: 40, default: 'ACTIVE' }) status!: string;
  @Column({ name: 'target_email', type: 'varchar', length: 254, nullable: true }) targetEmail!: string | null;
  @Column({ name: 'target_brand_id', type: 'uuid', nullable: true }) targetBrandId!: string | null;
  @Column({ name: 'target_role', type: 'varchar', length: 40, nullable: true }) targetRole!: string | null;
  @Column({ name: 'plan_id', type: 'uuid', nullable: true }) planId!: string | null;
  @Column({ name: 'max_redemptions', type: 'int', default: 1 }) maxRedemptions!: number;
  @Column({ name: 'redeemed_count', type: 'int', default: 0 }) redeemedCount!: number;
  @Column({ name: 'expires_at', type: 'timestamptz' }) expiresAt!: Date;
  @Column({ name: 'redeemed_by', type: 'uuid', nullable: true }) redeemedBy!: string | null;
  @Column({ name: 'redeemed_at', type: 'timestamptz', nullable: true }) redeemedAt!: Date | null;
  @Column({ name: 'created_by', type: 'uuid', nullable: true }) createdBy!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
