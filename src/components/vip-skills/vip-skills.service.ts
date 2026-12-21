import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { User } from '../../contracts';
import { BrandEntity, BrandMembershipEntity } from '../../database/brand.entity';
import { BrandVipSkillAssignmentEntity, VipSkillEntity } from '../../database/vip-skill.entity';
import { AssignVipSkillDto, SaveVipSkillDto } from './vip-skills.dto';

function agentKeyFromName(name: string) {
  const key = name
    .normalize('NFKC')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return key.slice(0, 80);
}

function serviceFromName(name: string) {
  return name
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function publicSkill(skill: VipSkillEntity, assigned = false) {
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

@Injectable()
export class VipSkillsService {
  constructor(
    @InjectRepository(VipSkillEntity) private readonly skills: Repository<VipSkillEntity>,
    @InjectRepository(BrandVipSkillAssignmentEntity)
    private readonly assignments: Repository<BrandVipSkillAssignmentEntity>,
    @InjectRepository(BrandEntity) private readonly brands: Repository<BrandEntity>,
    @InjectRepository(BrandMembershipEntity) private readonly memberships: Repository<BrandMembershipEntity>,
  ) {}

  async getForUser(user: User, agentKey: string) {
    const skill = await this.skills.findOne({ where: { agentKey } });
    if (!skill) throw new NotFoundException('Resource not found');
    if (user.superAdmin) return publicSkill(skill, true);
    const memberships = await this.memberships.find({ where: { userId: user.id, status: 'ACTIVE' } });
    if (memberships.length === 0) throw new NotFoundException('Resource not found');
    const assigned = await this.assignments.findOne({
      where: { agentKey, brandId: In(memberships.map((row) => row.brandId)) },
    });
    if (!assigned) throw new NotFoundException('Resource not found');
    return publicSkill(skill, true);
  }

  async list() {
    const skills = await this.skills.find({ order: { name: 'ASC' } });
    const assigned = await this.assignments.find();
    const byKey = new Map<string, string[]>();
    for (const row of assigned) {
      const current = byKey.get(row.agentKey) ?? [];
      current.push(row.brandId);
      byKey.set(row.agentKey, current);
    }
    return skills.map((skill) => ({ ...publicSkill(skill), brandIds: byKey.get(skill.agentKey) ?? [] }));
  }

  async listForBrand(brandId: string) {
    const rows = await this.assignments.find({ where: { brandId } });
    if (rows.length === 0) return [];
    const skills = await this.skills.find({ where: { agentKey: In(rows.map((row) => row.agentKey)) } });
    return skills
      .map((skill) => publicSkill(skill, true))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async save(dto: SaveVipSkillDto) {
    const agentKey = dto.agentKey?.trim() || agentKeyFromName(dto.name ?? '');
    const service = serviceFromName(dto.name ?? agentKey);
    if (!agentKey || !service) throw new ConflictException('Enter a skill name.');
    const existing = await this.skills.findOne({ where: { agentKey } });
    if (!existing && !dto.body?.trim()) throw new ConflictException('Paste the skill.');
    if (!existing && !dto.name?.trim()) throw new ConflictException('Enter a skill name.');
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

  async remove(agentKey: string) {
    const skill = await this.skills.findOne({ where: { agentKey } });
    if (!skill) throw new NotFoundException('Resource not found');
    await this.assignments.delete({ agentKey });
    await this.skills.delete({ agentKey });
    return { agentKey, name: skill.name };
  }

  async assign(brandId: string, dto: AssignVipSkillDto) {
    const brand = await this.brands.findOne({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Resource not found');
    const skill = await this.skills.findOne({ where: { agentKey: dto.agentKey } });
    if (!skill) throw new NotFoundException('Resource not found');
    const existing = await this.assignments.findOne({ where: { brandId, agentKey: dto.agentKey } });
    if (!existing) {
      await this.assignments.save(this.assignments.create({ brandId, agentKey: dto.agentKey }));
    }
    return publicSkill(skill, true);
  }

  async unassign(brandId: string, agentKey: string) {
    await this.assignments.delete({ brandId, agentKey });
    return { agentKey };
  }
}
