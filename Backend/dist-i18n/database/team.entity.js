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
exports.TeamInviteEntity = exports.BrandMemberAgentEntity = void 0;
const typeorm_1 = require("typeorm");
let BrandMemberAgentEntity = class BrandMemberAgentEntity {
    id;
    brandId;
    userId;
    agentKey;
    assignedBy;
    createdAt;
};
exports.BrandMemberAgentEntity = BrandMemberAgentEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrandMemberAgentEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrandMemberAgentEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrandMemberAgentEntity.prototype, "userId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'agent_key', length: 80 }),
    __metadata("design:type", String)
], BrandMemberAgentEntity.prototype, "agentKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assigned_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], BrandMemberAgentEntity.prototype, "assignedBy", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrandMemberAgentEntity.prototype, "createdAt", void 0);
exports.BrandMemberAgentEntity = BrandMemberAgentEntity = __decorate([
    (0, typeorm_1.Entity)('brand_member_agents'),
    (0, typeorm_1.Index)(['brandId', 'userId', 'agentKey'], { unique: true })
], BrandMemberAgentEntity);
let TeamInviteEntity = class TeamInviteEntity {
    id;
    brandId;
    email;
    name;
    tokenHash;
    agentKeys;
    role;
    status;
    expiresAt;
    createdBy;
    acceptedBy;
    createdAt;
};
exports.TeamInviteEntity = TeamInviteEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], TeamInviteEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], TeamInviteEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 254 }),
    __metadata("design:type", String)
], TeamInviteEntity.prototype, "email", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 100, nullable: true }),
    __metadata("design:type", Object)
], TeamInviteEntity.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'token_hash', unique: true, length: 64 }),
    __metadata("design:type", String)
], TeamInviteEntity.prototype, "tokenHash", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'agent_keys', type: 'jsonb', default: () => "'[]'" }),
    __metadata("design:type", Array)
], TeamInviteEntity.prototype, "agentKeys", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'brand_member' }),
    __metadata("design:type", String)
], TeamInviteEntity.prototype, "role", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'PENDING' }),
    __metadata("design:type", String)
], TeamInviteEntity.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TeamInviteEntity.prototype, "expiresAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], TeamInviteEntity.prototype, "createdBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'accepted_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], TeamInviteEntity.prototype, "acceptedBy", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TeamInviteEntity.prototype, "createdAt", void 0);
exports.TeamInviteEntity = TeamInviteEntity = __decorate([
    (0, typeorm_1.Entity)('team_invites')
], TeamInviteEntity);
//# sourceMappingURL=team.entity.js.map