import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('knowledge_bases')
@Index(['brandId', 'provider'], { unique: true })
export class KnowledgeBaseEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'brand_id', type: 'uuid' }) brandId!: string;
  @Column({ type: 'varchar', length: 40, default: 'LOCAL_PGVECTOR' }) provider!: string;
  @Column({ name: 'provider_vector_store_id', type: 'varchar', length: 200, nullable: true })
  providerVectorStoreId!: string | null;
  @Column({ type: 'varchar', length: 40, default: 'NOT_READY' }) status!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}

@Entity('knowledge_files')
export class KnowledgeFileEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'brand_id', type: 'uuid' })
  brandId!: string;
  @Column({ type: 'varchar', length: 200, nullable: true }) title!: string | null;
  @Column({ name: 'source_text', type: 'text', nullable: true }) sourceText!: string | null;
  @Column({ name: 'file_id', type: 'uuid', nullable: true }) fileId!: string | null;
  @Column({ name: 'provider_file_id', type: 'varchar', length: 200, nullable: true }) providerFileId!: string | null;
  @Column({ name: 'rag_status', type: 'varchar', length: 40, default: 'NOT_ELIGIBLE' }) ragStatus!: string;
  @Column({ name: 'approved_by_platform_owner', type: 'uuid', nullable: true }) approvedByPlatformOwner!: string | null;
  @Column({ name: 'synced_at', type: 'timestamptz', nullable: true }) syncedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('knowledge_chunks')
export class KnowledgeChunkEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'knowledge_file_id', type: 'uuid' })
  knowledgeFileId!: string;
  @Index()
  @Column({ name: 'brand_id', type: 'uuid' })
  brandId!: string;
  @Column({ name: 'chunk_index', type: 'int' }) chunkIndex!: number;
  @Column({ name: 'chunk_text', type: 'text' }) chunkText!: string;
  @Column({ name: 'token_count', type: 'int', default: 0 }) tokenCount!: number;
  @Column({ name: 'embedding_model', type: 'varchar', length: 80, nullable: true }) embeddingModel!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('user_agent_overrides')
@Index(['brandId', 'userId', 'agentId'], { unique: true })
export class UserAgentOverrideEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'brand_id', type: 'uuid' }) brandId!: string;
  @Column({ name: 'user_id', type: 'uuid' }) userId!: string;
  @Column({ name: 'agent_id', type: 'uuid' }) agentId!: string;
  @Column({ name: 'is_enabled', default: true }) isEnabled!: boolean;
  @Column({ name: 'updated_by', type: 'uuid', nullable: true }) updatedBy!: string | null;
  @Column({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}

@Entity('agent_entitlements')
@Index(['brandId', 'agentId'], { unique: true })
export class AgentEntitlementEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'brand_id', type: 'uuid' }) brandId!: string;
  @Column({ name: 'agent_id', type: 'uuid' }) agentId!: string;
  @Column({ name: 'plan_id', type: 'uuid', nullable: true }) planId!: string | null;
  @Column({ type: 'varchar', length: 40, default: 'LOCKED_BY_PLAN' }) status!: string;
  @Column({ name: 'activated_at', type: 'timestamptz', nullable: true }) activatedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('agent_runs')
export class AgentRunEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'brand_id', type: 'uuid' })
  brandId!: string;
  @Column({ name: 'agent_id', type: 'uuid', nullable: true }) agentId!: string | null;
  @Column({ name: 'user_id', type: 'uuid', nullable: true }) userId!: string | null;
  @Column({ type: 'jsonb', nullable: true }) input!: Record<string, unknown> | null;
  @Column({ type: 'jsonb', nullable: true }) output!: Record<string, unknown> | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) provider!: string | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) model!: string | null;
  @Column({ name: 'retrieved_sources', type: 'jsonb', nullable: true }) retrievedSources!: unknown;
  @Column({ name: 'latency_ms', type: 'int', nullable: true }) latencyMs!: number | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
