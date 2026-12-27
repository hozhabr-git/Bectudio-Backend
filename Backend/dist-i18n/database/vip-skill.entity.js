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
exports.BrandVipSkillAssignmentEntity = exports.VipSkillEntity = void 0;
const typeorm_1 = require("typeorm");
let VipSkillEntity = class VipSkillEntity {
    id;
    agentKey;
    name;
    service;
    body;
    runtimeAgentKey;
    pluginKey;
    pluginName;
    studio;
    line;
    createdAt;
    updatedAt;
};
exports.VipSkillEntity = VipSkillEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], VipSkillEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'agent_key', unique: true, length: 80 }),
    __metadata("design:type", String)
], VipSkillEntity.prototype, "agentKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 200 }),
    __metadata("design:type", String)
], VipSkillEntity.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 120 }),
    __metadata("design:type", String)
], VipSkillEntity.prototype, "service", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text' }),
    __metadata("design:type", String)
], VipSkillEntity.prototype, "body", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'runtime_agent_key', length: 80, default: 'SECURE_CHAT' }),
    __metadata("design:type", String)
], VipSkillEntity.prototype, "runtimeAgentKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'plugin_key', type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], VipSkillEntity.prototype, "pluginKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'plugin_name', type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], VipSkillEntity.prototype, "pluginName", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: false }),
    __metadata("design:type", Boolean)
], VipSkillEntity.prototype, "studio", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 20, default: 'vip' }),
    __metadata("design:type", String)
], VipSkillEntity.prototype, "line", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], VipSkillEntity.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], VipSkillEntity.prototype, "updatedAt", void 0);
exports.VipSkillEntity = VipSkillEntity = __decorate([
    (0, typeorm_1.Entity)('vip_skills')
], VipSkillEntity);
let BrandVipSkillAssignmentEntity = class BrandVipSkillAssignmentEntity {
    id;
    brandId;
    agentKey;
    createdAt;
};
exports.BrandVipSkillAssignmentEntity = BrandVipSkillAssignmentEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrandVipSkillAssignmentEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrandVipSkillAssignmentEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'agent_key', length: 80 }),
    __metadata("design:type", String)
], BrandVipSkillAssignmentEntity.prototype, "agentKey", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrandVipSkillAssignmentEntity.prototype, "createdAt", void 0);
exports.BrandVipSkillAssignmentEntity = BrandVipSkillAssignmentEntity = __decorate([
    (0, typeorm_1.Entity)('brand_vip_skill_assignments'),
    (0, typeorm_1.Index)(['brandId', 'agentKey'], { unique: true })
], BrandVipSkillAssignmentEntity);
//# sourceMappingURL=vip-skill.entity.js.map