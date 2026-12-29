import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { NoteAnswer } from '../components/intake/note-contributions';

@Entity('intake_sessions')
export class IntakeSessionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'brand_id', type: 'uuid' })
  brandId!: string;
  @Column({ name: 'question_keys', type: 'jsonb', nullable: true }) questionKeys!: string[] | null;
  @Column({ type: 'varchar', length: 40, default: 'DRAFT' }) status!: string;
  @Column({ name: 'completion_percent', type: 'int', default: 0 }) completionPercent!: number;
  @Column({ name: 'locked_at', type: 'timestamptz', nullable: true }) lockedAt!: Date | null;
  @Column({ name: 'locked_by', type: 'uuid', nullable: true }) lockedBy!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}

@Entity('intake_answers')
@Index(['sessionId', 'questionId'], { unique: true })
export class IntakeAnswerEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'session_id', type: 'uuid' })
  sessionId!: string;
  @Index()
  @Column({ name: 'question_id', type: 'uuid' })
  questionId!: string;
  @Column({ type: 'jsonb', nullable: true }) value!: NoteAnswer | null;
  @Column({ name: 'updated_by', type: 'uuid', nullable: true }) updatedBy!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}
