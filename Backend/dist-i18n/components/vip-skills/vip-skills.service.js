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
exports.VipSkillsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const brand_entity_1 = require("../../database/brand.entity");
const vip_skill_entity_1 = require("../../database/vip-skill.entity");
function agentKeyFromName(name) {
    const key = name
        .normalize('NFKC')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return key.slice(0, 80);
}
function serviceFromName(name) {
    return name
        .normalize('NFKC')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 120);
}
function publicSkill(skill, assigned = false) {
    return {
        key: skill.agentKey,
        name: skill.name,
        service: skill.service,
        slug: skill.service,
        body: skill.body,
        runtimeAgentKey: skill.runtimeAgentKey,
        pluginKey: skill.pluginKey,
        pluginName: skill.pluginName,
        studio: skill.studio,
        line: skill.line,
        assigned,
        updatedAt: skill.updatedAt.toISOString(),
    };
}
let VipSkillsService = class VipSkillsService {
    skills;
    assignments;
    brands;
    memberships;
    constructor(skills, assignments, brands, memberships) {
        this.skills = skills;
        this.assignments = assignments;
        this.brands = brands;
        this.memberships = memberships;
    }
    async getForUser(user, agentKey) {
        const skill = await this.skills.findOne({ where: { agentKey } });
        if (!skill)
            throw new common_1.NotFoundException('Resource not found');
        if (user.superAdmin)
            return publicSkill(skill, true);
        const memberships = await this.memberships.find({ where: { userId: user.id, status: 'ACTIVE' } });
        if (memberships.length === 0)
            throw new common_1.NotFoundException('Resource not found');
        const assigned = await this.assignments.findOne({
            where: { agentKey, brandId: (0, typeorm_2.In)(memberships.map((row) => row.brandId)) },
        });
        if (!assigned)
            throw new common_1.NotFoundException('Resource not found');
        return publicSkill(skill, true);
    }
    async list() {
        const skills = await this.skills.find({ order: { name: 'ASC' } });
        const assigned = await this.assignments.find();
        const byKey = new Map();
        for (const row of assigned) {
            const current = byKey.get(row.agentKey) ?? [];
            current.push(row.brandId);
            byKey.set(row.agentKey, current);
        }
        return skills.map((skill) => ({ ...publicSkill(skill), brandIds: byKey.get(skill.agentKey) ?? [] }));
    }
    async listForBrand(brandId) {
        const rows = await this.assignments.find({ where: { brandId } });
        if (rows.length === 0)
            return [];
        const skills = await this.skills.find({ where: { agentKey: (0, typeorm_2.In)(rows.map((row) => row.agentKey)) } });
        return skills
            .map((skill) => publicSkill(skill, true))
            .sort((left, right) => left.name.localeCompare(right.name));
    }
    async save(dto) {
        const agentKey = dto.agentKey?.trim() || agentKeyFromName(dto.name ?? '');
        const service = serviceFromName(dto.name ?? agentKey);
        if (!agentKey || !service)
            throw new common_1.ConflictException('Enter a skill name.');
        const existing = await this.skills.findOne({ where: { agentKey } });
        if (!existing && !dto.body?.trim())
            throw new common_1.ConflictException('Paste the skill.');
        if (!existing && !dto.name?.trim())
            throw new common_1.ConflictException('Enter a skill name.');
        const skill = existing
            ? Object.assign(existing, {
                name: dto.name?.trim() || existing.name,
                body: dto.body?.trim() || existing.body,
                line: dto.line ?? existing.line,
                runtimeAgentKey: dto.runtimeAgentKey?.trim() || existing.runtimeAgentKey,
                studio: dto.studio ?? existing.studio,
            })
            : this.skills.create({
                agentKey,
                name: dto.name ?? '',
                service,
                body: dto.body ?? '',
                line: dto.line ?? 'vip',
                runtimeAgentKey: dto.runtimeAgentKey?.trim() || 'SECURE_CHAT',
                studio: dto.studio ?? false,
                pluginKey: null,
                pluginName: null,
            });
        return publicSkill(await this.skills.save(skill));
    }
    async remove(agentKey) {
        const skill = await this.skills.findOne({ where: { agentKey } });
        if (!skill)
            throw new common_1.NotFoundException('Resource not found');
        await this.assignments.delete({ agentKey });
        await this.skills.delete({ agentKey });
        return { agentKey, name: skill.name };
    }
    async assign(brandId, dto) {
        const brand = await this.brands.findOne({ where: { id: brandId } });
        if (!brand)
            throw new common_1.NotFoundException('Resource not found');
        const skill = await this.skills.findOne({ where: { agentKey: dto.agentKey } });
        if (!skill)
            throw new common_1.NotFoundException('Resource not found');
        const existing = await this.assignments.findOne({ where: { brandId, agentKey: dto.agentKey } });
        if (!existing) {
            await this.assignments.save(this.assignments.create({ brandId, agentKey: dto.agentKey }));
        }
        return publicSkill(skill, true);
    }
    async unassign(brandId, agentKey) {
        await this.assignments.delete({ brandId, agentKey });
        return { agentKey };
    }
};
exports.VipSkillsService = VipSkillsService;
exports.VipSkillsService = VipSkillsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(vip_skill_entity_1.VipSkillEntity)),
    __param(1, (0, typeorm_1.InjectRepository)(vip_skill_entity_1.BrandVipSkillAssignmentEntity)),
    __param(2, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandEntity)),
    __param(3, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandMembershipEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository])
], VipSkillsService);
//# sourceMappingURL=vip-skills.service.js.map