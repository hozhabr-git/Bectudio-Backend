import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { PageResult, paginationMeta } from '../../common/response';
import { AgentEntity } from '../../database/catalog.entity';
import {
  AgentEntitlementEntity,
  AgentRunEntity,
  KnowledgeBaseEntity,
  KnowledgeFileEntity,
  UserAgentOverrideEntity,
} from '../../database/knowledge.entity';
import { BrandMembershipEntity } from '../../database/brand.entity';
import { chunkText, embedText, toVectorLiteral } from '../../helper/embedding';
import { resolveBrandEmbeddingKey } from '../../helper/brand-provider-credentials';
import { AskBrainDto, BrainSourceQueryDto, CreateBrainSourceDto, SetUserAgentAccessDto, SetStudioVisibilityDto } from './brain.dto';

const BRAIN_AGENT_KEY = 'BRAND_INTEGRATOR_BRAIN';

function like(value: string) {
  return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}

@Injectable()
export class BrainService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    @InjectRepository(KnowledgeBaseEntity) private readonly bases: Repository<KnowledgeBaseEntity>,
    @InjectRepository(KnowledgeFileEntity) private readonly files: Repository<KnowledgeFileEntity>,
    @InjectRepository(AgentEntity) private readonly agents: Repository<AgentEntity>,
    @InjectRepository(AgentEntitlementEntity) private readonly entitlements: Repository<AgentEntitlementEntity>,
    @InjectRepository(AgentRunEntity) private readonly runs: Repository<AgentRunEntity>,
    @InjectRepository(UserAgentOverrideEntity) private readonly overrides: Repository<UserAgentOverrideEntity>,
    @InjectRepository(BrandMembershipEntity) private readonly memberships: Repository<BrandMembershipEntity>,
  ) {}

  async listSources(brandId: string, query: BrainSourceQueryDto) {
    await this.ensureBase(brandId);
    const builder = this.files.createQueryBuilder('file').where('file.brandId = :brandId', { brandId });
    // Example: GET /api/v1/admin/brands/:brandId/brain/sources?search=studio&sortBy=title&sortOrder=ASC&page=1&limit=10
    // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
    if (query.search) builder.andWhere('file.title ILIKE :search', { search: like(query.search) });
    const columns = { title: 'file.title', createdAt: 'file.createdAt', ragStatus: 'file.ragStatus' };
    builder.orderBy(columns[query.sortBy], query.sortOrder).addOrderBy('file.id', 'ASC');
    const [items, total] = await builder
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return new PageResult(items.map((file) => this.publicFile(file)), paginationMeta(query.page, query.limit, total));
  }

  async addSource(brandId: string, actorId: string, dto: CreateBrainSourceDto) {
    const base = await this.ensureBase(brandId);
    const embedded = await embedText(dto.text, await resolveBrandEmbeddingKey(brandId, this.dataSource));
    const chunks = chunkText(dto.text);
    const file = await this.dataSource.transaction(async (manager) => {
      const created = await manager.getRepository(KnowledgeFileEntity).save(
        manager.getRepository(KnowledgeFileEntity).create({
          brandId,
          title: dto.title,
          sourceText: dto.text,
          ragStatus: 'RAG_SYNCED',
          approvedByPlatformOwner: actorId,
          syncedAt: new Date(),
        }),
      );
      for (const [index, text] of chunks.entries()) {
        await manager.query(
          `INSERT INTO knowledge_chunks (knowledge_file_id, brand_id, chunk_index, chunk_text, token_count, embedding, embedding_model) VALUES ($1, $2, $3, $4, $5, $6::vector, $7)`,
          [created.id, brandId, index, text, text.split(/\s+/).length, toVectorLiteral(embedded.vector), embedded.model],
        );
      }
      created.ragStatus = 'RAG_SYNCED';
      return created;
    });
    if (base.status !== 'READY') {
      base.status = 'READY';
      await this.bases.save(base);
    }
    await this.activateBrain(brandId);
    return this.publicFile(file);
  }

  async ask(brandId: string, userId: string, dto: AskBrainDto, superAdmin: boolean) {
    const started = Date.now();
    const agent = await this.agents.findOne({ where: { key: BRAIN_AGENT_KEY } });
    if (!superAdmin) {
      const entitlement = agent
        ? await this.entitlements.findOne({ where: { brandId, agentId: agent.id, status: 'ACTIVE' } })
        : null;
      if (!entitlement) throw new ForbiddenException('This brand brain is not active');
    }
    const embedded = await embedText(dto.question, await resolveBrandEmbeddingKey(brandId, this.dataSource));
    const matches = (await this.dataSource.query(
      `SELECT chunk.id, chunk.chunk_text AS "chunkText", chunk.knowledge_file_id AS "knowledgeFileId", file.title, 1 - (chunk.embedding <=> $1::vector) AS score
       FROM knowledge_chunks chunk
       JOIN knowledge_files file ON file.id = chunk.knowledge_file_id
       WHERE chunk.brand_id = $2 AND chunk.embedding_model = $3 AND file.rag_status = 'RAG_SYNCED' AND chunk.embedding IS NOT NULL
       ORDER BY chunk.embedding <=> $1::vector
       LIMIT 5`,
      [toVectorLiteral(embedded.vector), brandId, embedded.model],
    )) as { id: string; chunkText: string; knowledgeFileId: string; title: string | null; score: number }[];
    const sources = matches
      .filter((match) => Number(match.score) > 0)
      .map((match) => ({
        id: match.id,
        knowledgeFileId: match.knowledgeFileId,
        title: match.title,
        text: match.chunkText,
        score: Number(match.score),
      }));
    const answer = sources.length
      ? sources.map((source) => source.text).join('\n\n')
      : '';
    const run = await this.runs.save(
      this.runs.create({
        brandId,
        agentId: agent?.id ?? null,
        userId,
        input: { question: dto.question },
        output: { answer, sourceCount: sources.length },
        provider: embedded.model === 'local-hash-v1' ? 'local' : 'openai',
        model: embedded.model,
        retrievedSources: sources.map((source) => ({ id: source.id, title: source.title, score: source.score })),
        latencyMs: Date.now() - started,
      }),
    );
    return { runId: run.id, answer, sources };
  }

  private async ensureBase(brandId: string) {
    const existing = await this.bases.findOne({ where: { brandId, provider: 'LOCAL_PGVECTOR' } });
    if (existing) return existing;
    return this.bases.save(this.bases.create({ brandId, provider: 'LOCAL_PGVECTOR', status: 'NOT_READY' }));
  }

  private async activateBrain(brandId: string) {
    const agent = await this.agents.findOne({ where: { key: BRAIN_AGENT_KEY } });
    if (!agent) return;
    const existing = await this.entitlements.findOne({ where: { brandId, agentId: agent.id } });
    if (existing) {
      if (existing.status !== 'ACTIVE') {
        existing.status = 'ACTIVE';
        existing.activatedAt = new Date();
        await this.entitlements.save(existing);
      }
      return;
    }
    await this.entitlements.save(
      this.entitlements.create({ brandId, agentId: agent.id, status: 'ACTIVE', activatedAt: new Date() }),
    );
  }

  async brainStatus(brandId: string) {
    const [questionnaire] = await this.dataSource.query(
      `SELECT count(*)::int AS "answeredQuestionCount" FROM intake_answers a
       JOIN questions q ON q.id=a.question_id
       WHERE a.session_id=(SELECT id FROM intake_sessions WHERE brand_id=$1 ORDER BY created_at DESC LIMIT 1)
       AND (q.key LIKE 'BRAIN95_%' OR q.key IN (SELECT jsonb_array_elements_text(question_keys) FROM intake_sessions WHERE id=a.session_id)) AND btrim(coalesce(a.value->>'text',''))<>''`, [brandId],
    );
    const base = await this.bases.findOne({ where: { brandId, provider: 'LOCAL_PGVECTOR' } });
    const syncedFileCount = await this.files.count({ where: { brandId, ragStatus: 'RAG_SYNCED' } });
    const ready = Boolean(base) && syncedFileCount > 0;
    return {
      id: base?.id ?? null,
      status: ready ? 'RAG_SYNCED' : (base?.status ?? null),
      providerVectorStoreId: base?.providerVectorStoreId ?? (ready ? base?.id ?? null : null),
      syncedFileCount,
      answeredQuestionCount: questionnaire?.answeredQuestionCount ?? 0,
    };
  }

  listCatalogAgents() {
    return this.agents.find({
      where: { isActive: true },
      select: { id: true, key: true, name: true },
      order: { key: 'ASC' },
    });
  }

  listAgentEntitlements(brandId: string) {
    return this.entitlements.find({
      where: { brandId },
      select: { id: true, agentId: true, status: true, activatedAt: true },
    });
  }

  async activateAllAgents(brandId: string) {
    const agents = await this.agents.find({ where: { isActive: true } });
    for (const agent of agents) {
      const existing = await this.entitlements.findOne({ where: { brandId, agentId: agent.id } });
      if (existing) {
        if (existing.status !== 'ACTIVE' && existing.status !== 'SUSPENDED') {
          existing.status = 'ACTIVE';
          existing.activatedAt = existing.activatedAt ?? new Date();
          await this.entitlements.save(existing);
        }
        continue;
      }
      await this.entitlements.save(
        this.entitlements.create({ brandId, agentId: agent.id, status: 'ACTIVE', activatedAt: new Date() }),
      );
    }
  }

  async listUserAgentOverrides(brandId: string, userId?: string) {
    const rows = await this.overrides.find({
      where: userId ? { brandId, userId } : { brandId },
    });
    return rows.map((row) => ({
      userId: row.userId,
      agentId: row.agentId,
      isEnabled: row.isEnabled,
    }));
  }

  async studioVisibility(brandId: string): Promise<Record<string, boolean>> {
    const [brand] = await this.dataSource.query('SELECT studio_visibility FROM brands WHERE id=$1', [brandId]);
    if (!brand) throw new NotFoundException('Resource not found');
    return brand.studio_visibility;
  }

  async setStudioVisibility(brandId: string, dto: SetStudioVisibilityDto) {
    await this.studioVisibility(brandId);
    const builtIn = ['SERVICE_SOCIAL_NETWORKS', 'SERVICE_ARCHITECTURE', 'SERVICE_METAVERSE'];
    const [known] = await this.dataSource.query(`SELECT 1 FROM agents WHERE key=$2 AND is_active=true
      UNION ALL SELECT 1 FROM brand_vip_skill_assignments WHERE brand_id=$1 AND agent_key=$2 LIMIT 1`, [brandId, dto.key]);
    if (!builtIn.includes(dto.key) && !known) throw new NotFoundException('Studio is not assigned to this brand');
    await this.dataSource.query(`UPDATE brands SET studio_visibility=jsonb_set(studio_visibility, ARRAY[$2::text], $3::jsonb), updated_at=now() WHERE id=$1`, [brandId, dto.key, JSON.stringify(dto.visible)]);
    return this.studioVisibility(brandId);
  }

  async setUserAgentAccess(actorId: string, brandId: string, dto: SetUserAgentAccessDto) {
    const membership = await this.memberships.findOne({
      where: { brandId, userId: dto.userId, status: 'ACTIVE' },
    });
    if (!membership) throw new NotFoundException('Resource not found');
    const agent = await this.agents.findOne({ where: { id: dto.agentId, key: dto.agentKey, isActive: true } });
    if (!agent) throw new NotFoundException('Resource not found');
    const existing = await this.overrides.findOne({
      where: { brandId, userId: dto.userId, agentId: dto.agentId },
    });
    if (existing) {
      existing.isEnabled = dto.isEnabled;
      existing.updatedBy = actorId;
      existing.updatedAt = new Date();
      await this.overrides.save(existing);
    } else {
      await this.overrides.save(
        this.overrides.create({
          brandId,
          userId: dto.userId,
          agentId: dto.agentId,
          isEnabled: dto.isEnabled,
          updatedBy: actorId,
          updatedAt: new Date(),
        }),
      );
    }
    return this.listUserAgentOverrides(brandId);
  }

  private publicFile(file: KnowledgeFileEntity) {
    return {
      id: file.id,
      brandId: file.brandId,
      title: file.title,
      ragStatus: file.ragStatus,
      syncedAt: file.syncedAt?.toISOString() ?? null,
      createdAt: file.createdAt.toISOString(),
    };
  }
}
