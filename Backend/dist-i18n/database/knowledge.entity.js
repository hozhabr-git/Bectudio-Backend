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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentRunEntity = exports.AgentEntitlementEntity = exports.UserAgentOverrideEntity = exports.KnowledgeChunkEntity = exports.KnowledgeFileEntity = exports.KnowledgeBaseEntity = void 0;
const typeorm_1 = require("typeorm");
let KnowledgeBaseEntity = class KnowledgeBaseEntity {
    id;
    brandId;
    provider;
    providerVectorStoreId;
    status;
    createdAt;
    updatedAt;
};
exports.KnowledgeBaseEntity = KnowledgeBaseEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], KnowledgeBaseEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], KnowledgeBaseEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'LOCAL_PGVECTOR' }),
    __metadata("design:type", String)
], KnowledgeBaseEntity.prototype, "provider", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'provider_vector_store_id', type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], KnowledgeBaseEntity.prototype, "providerVectorStoreId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'NOT_READY' }),
    __metadata("design:type", String)
], KnowledgeBaseEntity.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], KnowledgeBaseEntity.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], KnowledgeBaseEntity.prototype, "updatedAt", void 0);
exports.KnowledgeBaseEntity = KnowledgeBaseEntity = __decorate([
    (0, typeorm_1.Entity)('knowledge_bases'),
    (0, typeorm_1.Index)(['brandId', 'provider'], { unique: true })
], KnowledgeBaseEntity);
let KnowledgeFileEntity = class KnowledgeFileEntity {
    id;
    brandId;
    title;
    sourceText;
    fileId;
    providerFileId;
    ragStatus;
    approvedByPlatformOwner;
    syncedAt;
    createdAt;
};
exports.KnowledgeFileEntity = KnowledgeFileEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], KnowledgeFileEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], KnowledgeFileEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], KnowledgeFileEntity.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'source_text', type: 'text', nullable: true }),
    __metadata("design:type", Object)
], KnowledgeFileEntity.prototype, "sourceText", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'file_id', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], KnowledgeFileEntity.prototype, "fileId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'provider_file_id', type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], KnowledgeFileEntity.prototype, "providerFileId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'rag_status', type: 'varchar', length: 40, default: 'NOT_ELIGIBLE' }),
    __metadata("design:type", String)
], KnowledgeFileEntity.prototype, "ragStatus", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'approved_by_platform_owner', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], KnowledgeFileEntity.prototype, "approvedByPlatformOwner", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'synced_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Object)
], KnowledgeFileEntity.prototype, "syncedAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], KnowledgeFileEntity.prototype, "createdAt", void 0);
exports.KnowledgeFileEntity = KnowledgeFileEntity = __decorate([
    (0, typeorm_1.Entity)('knowledge_files')
], KnowledgeFileEntity);
let KnowledgeChunkEntity = class KnowledgeChunkEntity {
    id;
    knowledgeFileId;
    brandId;
    chunkIndex;
    chunkText;
    tokenCount;
    embeddingModel;
    createdAt;
};
exports.KnowledgeChunkEntity = KnowledgeChunkEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], KnowledgeChunkEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'knowledge_file_id', type: 'uuid' }),
    __metadata("design:type", String)
], KnowledgeChunkEntity.prototype, "knowledgeFileId", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], KnowledgeChunkEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'chunk_index', type: 'int' }),
    __metadata("design:type", Number)
], KnowledgeChunkEntity.prototype, "chunkIndex", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'chunk_text', type: 'text' }),
    __metadata("design:type", String)
], KnowledgeChunkEntity.prototype, "chunkText", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'token_count', type: 'int', default: 0 }),
    __metadata("design:type", Number)
], KnowledgeChunkEntity.prototype, "tokenCount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'embedding_model', type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], KnowledgeChunkEntity.prototype, "embeddingModel", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], KnowledgeChunkEntity.prototype, "createdAt", void 0);
exports.KnowledgeChunkEntity = KnowledgeChunkEntity = __decorate([
    (0, typeorm_1.Entity)('knowledge_chunks')
], KnowledgeChunkEntity);
let UserAgentOverrideEntity = class UserAgentOverrideEntity {
    id;
    brandId;
    userId;
    agentId;
    isEnabled;
    updatedBy;
    updatedAt;
};
exports.UserAgentOverrideEntity = UserAgentOverrideEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], UserAgentOverrideEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], UserAgentOverrideEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid' }),
    __metadata("design:type", String)
], UserAgentOverrideEntity.prototype, "userId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'agent_id', type: 'uuid' }),
    __metadata("design:type", String)
], UserAgentOverrideEntity.prototype, "agentId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_enabled', default: true }),
    __metadata("design:type", Boolean)
], UserAgentOverrideEntity.prototype, "isEnabled", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'updated_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], UserAgentOverrideEntity.prototype, "updatedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], UserAgentOverrideEntity.prototype, "updatedAt", void 0);
exports.UserAgentOverrideEntity = UserAgentOverrideEntity = __decorate([
    (0, typeorm_1.Entity)('user_agent_overrides'),
    (0, typeorm_1.Index)(['brandId', 'userId', 'agentId'], { unique: true })
], UserAgentOverrideEntity);
let AgentEntitlementEntity = class AgentEntitlementEntity {
    id;
    brandId;
    agentId;
    planId;
    status;
    activatedAt;
    createdAt;
};
exports.AgentEntitlementEntity = AgentEntitlementEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], AgentEntitlementEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], AgentEntitlementEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'agent_id', type: 'uuid' }),
    __metadata("design:type", String)
], AgentEntitlementEntity.prototype, "agentId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'plan_id', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AgentEntitlementEntity.prototype, "planId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'LOCKED_BY_PLAN' }),
    __metadata("design:type", String)
], AgentEntitlementEntity.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'activated_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Object)
], AgentEntitlementEntity.prototype, "activatedAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], AgentEntitlementEntity.prototype, "createdAt", void 0);
exports.AgentEntitlementEntity = AgentEntitlementEntity = __decorate([
    (0, typeorm_1.Entity)('agent_entitlements'),
    (0, typeorm_1.Index)(['brandId', 'agentId'], { unique: true })
], AgentEntitlementEntity);
let AgentRunEntity = class AgentRunEntity {
    id;
    brandId;
    agentId;
    userId;
    input;
    output;
    provider;
    model;
    retrievedSources;
    latencyMs;
    createdAt;
};
exports.AgentRunEntity = AgentRunEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], AgentRunEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], AgentRunEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'agent_id', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AgentRunEntity.prototype, "agentId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AgentRunEntity.prototype, "userId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'jsonb', nullable: true }),
    __metadata("design:type", Object)
], AgentRunEntity.prototype, "input", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'jsonb', nullable: true }),
    __metadata("design:type", Object)
], AgentRunEntity.prototype, "output", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], AgentRunEntity.prototype, "provider", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], AgentRunEntity.prototype, "model", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'retrieved_sources', type: 'jsonb', nullable: true }),
    __metadata("design:type", Object)
], AgentRunEntity.prototype, "retrievedSources", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'latency_ms', type: 'int', nullable: true }),
    __metadata("design:type", Object)
], AgentRunEntity.prototype, "latencyMs", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], AgentRunEntity.prototype, "createdAt", void 0);
exports.AgentRunEntity = AgentRunEntity = __decorate([
    (0, typeorm_1.Entity)('agent_runs')
], AgentRunEntity);
//# sourceMappingURL=knowledge.entity.js.map