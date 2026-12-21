import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('agents')
export class AgentEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true, length: 80 }) key!: string;
  @Column({ length: 200 }) name!: string;
  @Column({ type: 'text', nullable: true }) description!: string | null;
  @Column({ name: 'required_modules', type: 'jsonb', default: () => "'[]'" }) requiredModules!: string[];
  @Column({ name: 'is_active', default: true }) isActive!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('question_sections')
export class QuestionSectionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true, length: 80 }) key!: string;
  @Column({ length: 200 }) title!: string;
  @Column({ type: 'text', nullable: true }) description!: string | null;
  @Column({ name: 'order_index', type: 'int' }) orderIndex!: number;
  @Column({ name: 'is_required', default: true }) isRequired!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('questions')
export class QuestionEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'section_id', type: 'uuid' })
  sectionId!: string;
  @Column({ unique: true, length: 120 }) key!: string;
  @Column({ name: 'question_text', type: 'text' }) questionText!: string;
  @Column({ name: 'help_text', type: 'text', nullable: true }) helpText!: string | null;
  @Column({ name: 'input_type', type: 'varchar', length: 40 }) inputType!: string;
  @Column({ name: 'is_required', default: true }) isRequired!: boolean;
  @Column({ name: 'order_index', type: 'int' }) orderIndex!: number;
  @Column({ name: 'validation_schema', type: 'jsonb', nullable: true }) validationSchema!: Record<string, unknown> | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
