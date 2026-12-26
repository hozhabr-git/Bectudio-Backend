import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('brand_member_agents')
@Index(['brandId', 'userId', 'agentKey'], { unique: true })
export class BrandMemberAgentEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'brand_id', type: 'uuid' }) brandId!: string;
  @Column({ name: 'user_id', type: 'uuid' }) userId!: string;
  @Column({ name: 'agent_key', length: 80 }) agentKey!: string;
  @Column({ name: 'assigned_by', type: 'uuid', nullable: true }) assignedBy!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('team_invites')
export class TeamInviteEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'brand_id', type: 'uuid' }) brandId!: string;
  @Column({ length: 254 }) email!: string;
  @Column({ type: 'varchar', length: 100, nullable: true }) name!: string | null;
  @Column({ name: 'token_hash', unique: true, length: 64 }) tokenHash!: string;
  @Column({ name: 'agent_keys', type: 'jsonb', default: () => "'[]'" }) agentKeys!: string[];
  @Column({ type: 'varchar', length: 40, default: 'brand_member' }) role!: string;
  @Column({ type: 'varchar', length: 40, default: 'PENDING' }) status!: string;
  @Column({ name: 'expires_at', type: 'timestamptz' }) expiresAt!: Date;
  @Column({ name: 'created_by', type: 'uuid', nullable: true }) createdBy!: string | null;
  @Column({ name: 'accepted_by', type: 'uuid', nullable: true }) acceptedBy!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
