"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrainService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const response_1 = require("../../common/response");
const catalog_entity_1 = require("../../database/catalog.entity");
const knowledge_entity_1 = require("../../database/knowledge.entity");
const brand_entity_1 = require("../../database/brand.entity");
const embedding_1 = require("../../helper/embedding");
const BRAIN_AGENT_KEY = 'BRAND_INTEGRATOR_BRAIN';
function like(value) {
    return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}
let BrainService = class BrainService {
    dataSource;
    config;
    bases;
    files;
    agents;
    entitlements;
    runs;
    overrides;
    memberships;
    constructor(dataSource, config, bases, files, agents, entitlements, runs, overrides, memberships) {
        this.dataSource = dataSource;
        this.config = config;
        this.bases = bases;
        this.files = files;
        this.agents = agents;
        this.entitlements = entitlements;
        this.runs = runs;
        this.overrides = overrides;
        this.memberships = memberships;
    }
    async listSources(brandId, query) {
        await this.ensureBase(brandId);
        const builder = this.files.createQueryBuilder('file').where('file.brandId = :brandId', { brandId });
        // Example: GET /api/v1/admin/brands/:brandId/brain/sources?search=studio&sortBy=title&sortOrder=ASC&page=1&limit=10
        // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
        if (query.search)
            builder.andWhere('file.title ILIKE :search', { search: like(query.search) });
        const columns = { title: 'file.title', createdAt: 'file.createdAt', ragStatus: 'file.ragStatus' };
        builder.orderBy(columns[query.sortBy], query.sortOrder).addOrderBy('file.id', 'ASC');
        const [items, total] = await builder
            .skip((query.page - 1) * query.limit)
            .take(query.limit)
            .getManyAndCount();
        return new response_1.PageResult(items.map((file) => this.publicFile(file)), (0, response_1.paginationMeta)(query.page, query.limit, total));
    }
    async addSource(brandId, actorId, dto) {
        const base = await this.ensureBase(brandId);
        const embedded = await (0, embedding_1.embedText)(dto.text, this.config.get('OPENAI_API_KEY'));
        const chunks = (0, embedding_1.chunkText)(dto.text);
        const file = await this.dataSource.transaction(async (manager) => {
            const created = await manager.getRepository(knowledge_entity_1.KnowledgeFileEntity).save(manager.getRepository(knowledge_entity_1.KnowledgeFileEntity).create({
                brandId,
                title: dto.title,
                sourceText: dto.text,
                ragStatus: 'RAG_SYNCED',
                approvedByPlatformOwner: actorId,
                syncedAt: new Date(),
            }));
            for (const [index, text] of chunks.entries()) {
                await manager.query(`INSERT INTO knowledge_chunks (knowledge_file_id, brand_id, chunk_index, chunk_text, token_count, embedding, embedding_model) VALUES ($1, $2, $3, $4, $5, $6::vector, $7)`, [created.id, brandId, index, text, text.split(/\s+/).length, (0, embedding_1.toVectorLiteral)(embedded.vector), embedded.model]);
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
    async ask(brandId, userId, dto, superAdmin) {
        const started = Date.now();
        const agent = await this.agents.findOne({ where: { key: BRAIN_AGENT_KEY } });
        if (!superAdmin) {
            const entitlement = agent
                ? await this.entitlements.findOne({ where: { brandId, agentId: agent.id, status: 'ACTIVE' } })
                : null;
            if (!entitlement)
                throw new common_1.ForbiddenException('This brand brain is not active');
        }
        const embedded = await (0, embedding_1.embedText)(dto.question, this.config.get('OPENAI_API_KEY'));
        const matches = (await this.dataSource.query(`SELECT chunk.id, chunk.chunk_text AS "chunkText", chunk.knowledge_file_id AS "knowledgeFileId", file.title, 1 - (chunk.embedding <=> $1::vector) AS score
       FROM knowledge_chunks chunk
       JOIN knowledge_files file ON file.id = chunk.knowledge_file_id
       WHERE chunk.brand_id = $2 AND chunk.embedding_model = $3 AND file.rag_status = 'RAG_SYNCED' AND chunk.embedding IS NOT NULL
       ORDER BY chunk.embedding <=> $1::vector
       LIMIT 5`, [(0, embedding_1.toVectorLiteral)(embedded.vector), brandId, embedded.model]));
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
        const run = await this.runs.save(this.runs.create({
            brandId,
            agentId: agent?.id ?? null,
            userId,
            input: { question: dto.question },
            output: { answer, sourceCount: sources.length },
            provider: embedded.model === 'local-hash-v1' ? 'local' : 'openai',
            model: embedded.model,
            retrievedSources: sources.map((source) => ({ id: source.id, title: source.title, score: source.score })),
            latencyMs: Date.now() - started,
        }));
        return { runId: run.id, answer, sources };
    }
    async ensureBase(brandId) {
        const existing = await this.bases.findOne({ where: { brandId, provider: 'LOCAL_PGVECTOR' } });
        if (existing)
            return existing;
        return this.bases.save(this.bases.create({ brandId, provider: 'LOCAL_PGVECTOR', status: 'NOT_READY' }));
    }
    async activateBrain(brandId) {
        const agent = await this.agents.findOne({ where: { key: BRAIN_AGENT_KEY } });
        if (!agent)
            return;
        const existing = await this.entitlements.findOne({ where: { brandId, agentId: agent.id } });
        if (existing) {
            if (existing.status !== 'ACTIVE') {
                existing.status = 'ACTIVE';
                existing.activatedAt = new Date();
                await this.entitlements.save(existing);
            }
            return;
        }
        await this.entitlements.save(this.entitlements.create({ brandId, agentId: agent.id, status: 'ACTIVE', activatedAt: new Date() }));
    }
    async brainStatus(brandId) {
        const base = await this.bases.findOne({ where: { brandId, provider: 'LOCAL_PGVECTOR' } });
        const syncedFileCount = await this.files.count({ where: { brandId, ragStatus: 'RAG_SYNCED' } });
        const ready = Boolean(base) && syncedFileCount > 0;
        return {
            id: base?.id ?? null,
            status: ready ? 'RAG_SYNCED' : (base?.status ?? null),
            providerVectorStoreId: base?.providerVectorStoreId ?? (ready ? base?.id ?? null : null),
            syncedFileCount,
        };
    }
    listCatalogAgents() {
        return this.agents.find({
            where: { isActive: true },
            select: { id: true, key: true, name: true },
            order: { key: 'ASC' },
        });
    }
    listAgentEntitlements(brandId) {
        return this.entitlements.find({
            where: { brandId },
            select: { id: true, agentId: true, status: true, activatedAt: true },
        });
    }
    async activateAllAgents(brandId) {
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
            await this.entitlements.save(this.entitlements.create({ brandId, agentId: agent.id, status: 'ACTIVE', activatedAt: new Date() }));
        }
    }
    async listUserAgentOverrides(brandId, userId) {
        const rows = await this.overrides.find({
            where: userId ? { brandId, userId } : { brandId },
        });
        return rows.map((row) => ({
            userId: row.userId,
            agentId: row.agentId,
            isEnabled: row.isEnabled,
        }));
    }
    async setUserAgentAccess(actorId, brandId, dto) {
        const membership = await this.memberships.findOne({
            where: { brandId, userId: dto.userId, status: 'ACTIVE' },
        });
        if (!membership)
            throw new common_1.NotFoundException('Resource not found');
        const agent = await this.agents.findOne({ where: { id: dto.agentId, key: dto.agentKey, isActive: true } });
        if (!agent)
            throw new common_1.NotFoundException('Resource not found');
        const existing = await this.overrides.findOne({
            where: { brandId, userId: dto.userId, agentId: dto.agentId },
        });
        if (existing) {
            existing.isEnabled = dto.isEnabled;
            existing.updatedBy = actorId;
            existing.updatedAt = new Date();
            await this.overrides.save(existing);
        }
        else {
            await this.overrides.save(this.overrides.create({
                brandId,
                userId: dto.userId,
                agentId: dto.agentId,
                isEnabled: dto.isEnabled,
                updatedBy: actorId,
                updatedAt: new Date(),
            }));
        }
        return this.listUserAgentOverrides(brandId);
    }
    publicFile(file) {
        return {
            id: file.id,
            brandId: file.brandId,
            title: file.title,
            ragStatus: file.ragStatus,
            syncedAt: file.syncedAt?.toISOString() ?? null,
            createdAt: file.createdAt.toISOString(),
        };
    }
};
exports.BrainService = BrainService;
exports.BrainService = BrainService = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, typeorm_1.InjectRepository)(knowledge_entity_1.KnowledgeBaseEntity)),
    __param(3, (0, typeorm_1.InjectRepository)(knowledge_entity_1.KnowledgeFileEntity)),
    __param(4, (0, typeorm_1.InjectRepository)(catalog_entity_1.AgentEntity)),
    __param(5, (0, typeorm_1.InjectRepository)(knowledge_entity_1.AgentEntitlementEntity)),
    __param(6, (0, typeorm_1.InjectRepository)(knowledge_entity_1.AgentRunEntity)),
    __param(7, (0, typeorm_1.InjectRepository)(knowledge_entity_1.UserAgentOverrideEntity)),
    __param(8, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandMembershipEntity)),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        config_1.ConfigService,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository])
], BrainService);
//# sourceMappingURL=brain.service.js.map