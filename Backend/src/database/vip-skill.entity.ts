import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('vip_skills')
export class VipSkillEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'agent_key', unique: true, length: 80 }) agentKey!: string;
  @Column({ length: 200 }) name!: string;
  @Column({ length: 120 }) service!: string;
  @Column({ type: 'text' }) body!: string;
  @Column({ name: 'runtime_agent_key', length: 80, default: 'SECURE_CHAT' }) runtimeAgentKey!: string;
  @Column({ name: 'plugin_key', type: 'varchar', length: 80, nullable: true }) pluginKey!: string | null;
  @Column({ name: 'plugin_name', type: 'varchar', length: 200, nullable: true }) pluginName!: string | null;
  @Column({ default: false }) studio!: boolean;
  @Column({ length: 20, default: 'vip' }) line!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}

@Entity('brand_vip_skill_assignments')
@Index(['brandId', 'agentKey'], { unique: true })
export class BrandVipSkillAssignmentEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'brand_id', type: 'uuid' }) brandId!: string;
  @Column({ name: 'agent_key', length: 80 }) agentKey!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
