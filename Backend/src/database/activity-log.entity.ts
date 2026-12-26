import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('activity_events')
export class ActivityEventEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @Index()
  @Column({ length: 80 }) event!: string;
  @Index()
  @Column({ length: 40 }) area!: string;
  @Column({ name: 'user_id', type: 'uuid', nullable: true }) userId!: string | null;
  @Column({ name: 'user_email', type: 'varchar', length: 254, nullable: true }) userEmail!: string | null;
  @Column({ name: 'brand_id', type: 'uuid', nullable: true }) brandId!: string | null;
  @Column({ name: 'brand_name', type: 'varchar', length: 200, nullable: true }) brandName!: string | null;
  @Column({ name: 'step_key', type: 'varchar', length: 120, nullable: true }) stepKey!: string | null;
  @Column({ name: 'step_label', type: 'varchar', length: 200, nullable: true }) stepLabel!: string | null;
  @Column({ type: 'jsonb', default: () => "'{}'" }) detail!: Record<string, unknown>;
  @Column({ default: true }) success!: boolean;
}
