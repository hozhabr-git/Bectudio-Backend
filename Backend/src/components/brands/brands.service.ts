import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { PageResult, paginationMeta } from '../../common/response';
import {
  AccessKeyEntity,
  BrandEntity,
  BrandEntitlementEntity,
  BrandMembershipEntity,
  PlanEntity,
} from '../../database/brand.entity';
import { UserEntity } from '../../database/user.entity';
import { BRAND_OWNER_ROLE } from '../../helper/access';
import { generateAccessKey, hashAccessKey } from '../../helper/access-key';
import { BrainService } from '../brain/brain.service';
import {
  AccessKeyListQueryDto,
  BrandListQueryDto,
  CreateAccessKeyDto,
  CreateBrandDto,
  CreatePlanDto,
  GrantEntitlementDto,
  PlanListQueryDto,
  RedeemBrandDto,
  UpdateBrandDto,
  UpdateBrandOwnerNoteDto,
} from './brands.dto';

function like(value: string) {
  return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}

function isUniqueViolation(error: unknown) {
  return error instanceof QueryFailedError && (error as QueryFailedError & { code?: string }).code === '23505';
}

function publicPlan(plan: PlanEntity) {
  return {
    id: plan.id,
    name: plan.name,
    price: plan.price == null ? null : Number(plan.price),
    currency: plan.currency,
    durationDays: plan.durationDays,
    includedModules: plan.includedModules ?? [],
    includedAgents: plan.includedAgents ?? [],
    isActive: plan.isActive,
    createdAt: plan.createdAt.toISOString(),
  };
}

function publicKey(key: AccessKeyEntity) {
  return {
    id: key.id,
    keyPrefix: key.keyPrefix,
    type: key.type,
    status: key.status,
    targetEmail: key.targetEmail,
    targetBrandId: key.targetBrandId,
    targetRole: key.targetRole,
    planId: key.planId,
    maxRedemptions: key.maxRedemptions,
    redeemedCount: key.redeemedCount,
    expiresAt: key.expiresAt.toISOString(),
    redeemedBy: key.redeemedBy,
    redeemedAt: key.redeemedAt?.toISOString() ?? null,
    createdAt: key.createdAt.toISOString(),
  };
}

@Injectable()
export class BrandsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(BrandEntity) private readonly brands: Repository<BrandEntity>,
    @InjectRepository(PlanEntity) private readonly plans: Repository<PlanEntity>,
    @InjectRepository(AccessKeyEntity) private readonly keys: Repository<AccessKeyEntity>,
    private readonly brain: BrainService,
  ) {}

  async listForUser(userId: string, query: BrandListQueryDto) {
    const builder = this.brands
      .createQueryBuilder('brand')
      .innerJoin(
        BrandMembershipEntity,
        'membership',
        'membership.brandId = brand.id AND membership.userId = :userId AND membership.status = :status',
        { userId, status: 'ACTIVE' },
      );
    // Example: GET /api/v1/me/brands?search=acme&sortBy=name&sortOrder=ASC&page=1&limit=10
    // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
    if (query.search) builder.andWhere('brand.name ILIKE :search', { search: like(query.search) });
    const columns = { name: 'brand.name', createdAt: 'brand.createdAt', status: 'brand.status' };
    const total = await builder.clone().getCount();
    builder
      .select('brand.id', 'id')
      .addSelect('brand.name', 'name')
      .addSelect('brand.industry', 'industry')
      .addSelect('brand.website', 'website')
      .addSelect('brand.status', 'status')
      .addSelect('brand.createdAt', 'createdAt')
      .addSelect('membership.role', 'membershipRole')
      .addSelect(`(SELECT p.name FROM brand_entitlements e LEFT JOIN plans p ON p.id=e.plan_id WHERE e.brand_id=brand.id AND e.status='ACTIVE' AND (e.expires_at IS NULL OR e.expires_at>now()) ORDER BY e.created_at DESC LIMIT 1)`, 'planName')
      .addSelect(
        `EXISTS (SELECT 1 FROM brand_entitlements entitlement WHERE entitlement.brand_id = brand.id AND entitlement.status = 'ACTIVE' AND (entitlement.expires_at IS NULL OR entitlement.expires_at > now()))`,
        'accessActive',
      );
    const rows = await builder
      .orderBy(columns[query.sortBy], query.sortOrder)
      .addOrderBy('brand.id', 'ASC')
      .offset((query.page - 1) * query.limit)
      .limit(query.limit)
      .getRawMany<{
        id: string;
        name: string;
        industry: string | null;
        website: string | null;
        status: string;
        createdAt: Date;
        membershipRole: string;
        planName: string | null;
        accessActive: boolean;
      }>();
    return new PageResult(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        industry: row.industry,
        website: row.website,
        status: row.status,
        membershipRole: row.membershipRole,
        planName: row.planName,
        accessActive: row.accessActive === true || String(row.accessActive) === 'true',
        createdAt: new Date(row.createdAt).toISOString(),
      })),
      paginationMeta(query.page, query.limit, total),
    );
  }

  async getForMember(userId: string, brandId: string, superAdmin = false) {
    if (superAdmin) {
      const brand = await this.brands.findOne({ where: { id: brandId } });
      if (!brand) throw new NotFoundException('Resource not found');
      return {
        id: brand.id,
        name: brand.name,
        industry: brand.industry,
        website: brand.website,
        status: brand.status,
        membershipRole: null,
        createdAt: brand.createdAt.toISOString(),
        accessActive: true,
      };
    }
    const match = await this.brands
      .createQueryBuilder('brand')
      .innerJoin(
        BrandMembershipEntity,
        'membership',
        'membership.brandId = brand.id AND membership.userId = :userId AND membership.status = :status',
        { userId, status: 'ACTIVE' },
      )
      .where('brand.id = :brandId', { brandId })
      .select('brand.id', 'id')
      .addSelect('brand.name', 'name')
      .addSelect('brand.industry', 'industry')
      .addSelect('brand.website', 'website')
      .addSelect('brand.status', 'status')
      .addSelect('brand.createdAt', 'createdAt')
      .addSelect('membership.role', 'membershipRole')
      .getRawOne<{
        id: string;
        name: string;
        industry: string | null;
        website: string | null;
        status: string;
        createdAt: Date;
        membershipRole: string;
      }>();
    if (!match) throw new NotFoundException('Resource not found');
    return {
      id: match.id,
      name: match.name,
      industry: match.industry,
      website: match.website,
      status: match.status,
      membershipRole: match.membershipRole,
      createdAt: new Date(match.createdAt).toISOString(),
      accessActive: true,
    };
  }

  private ownerNotePayload(brand: BrandEntity) {
    return {
      brandId: brand.id,
      brandName: brand.name,
      note: brand.ownerNote,
      updatedAt: brand.ownerNoteUpdatedAt?.toISOString() ?? null,
    };
  }

  async getOwnerNote(brandId: string) {
    const brand = await this.brands.findOne({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Resource not found');
    return this.ownerNotePayload(brand);
  }

  async updateOwnerNote(actorId: string, brandId: string, dto: UpdateBrandOwnerNoteDto) {
    const brand = await this.brands.findOne({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Resource not found');
    const note = dto.note.trim();
    brand.ownerNote = note.length ? note : null;
    brand.ownerNoteUpdatedAt = new Date();
    brand.ownerNoteUpdatedBy = actorId;
    const saved = await this.brands.save(brand);
    return this.ownerNotePayload(saved);
  }

  async updateForOwner(brandId: string, dto: UpdateBrandDto, superAdmin: boolean) {
    const brand = await this.brands.findOne({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Resource not found');
    if (dto.name) brand.name = dto.name;
    if (dto.industry !== undefined) brand.industry = dto.industry;
    if (dto.website !== undefined) brand.website = dto.website;
    const saved = await this.brands.save(brand);
    return {
      id: saved.id,
      name: saved.name,
      industry: saved.industry,
      website: saved.website,
      status: saved.status,
      membershipRole: superAdmin ? null : BRAND_OWNER_ROLE,
      accessActive: true,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  async redeem(userId: string, email: string, dto: RedeemBrandDto) {
    const keyHash = hashAccessKey(dto.accessKey);
    return this.dataSource.transaction(async (manager) => {
      const key = await manager
        .createQueryBuilder(AccessKeyEntity, 'key')
        .setLock('pessimistic_write')
        .where('key.keyHash = :keyHash', { keyHash })
        .getOne();
      if (!key) throw new BadRequestException('Invalid access key');
      if (key.type !== 'CREATE_BRAND') throw new BadRequestException('This access key cannot create a brand');
      if (key.status === 'REDEEMED' || key.redeemedCount >= key.maxRedemptions)
        throw new BadRequestException('This access key has already been redeemed');
      if (key.status === 'REVOKED') throw new BadRequestException('This access key has been revoked');
      if (key.status !== 'ACTIVE') throw new BadRequestException('This access key is not active');
      if (key.expiresAt.getTime() <= Date.now()) throw new BadRequestException('This access key has expired');
      if (key.targetEmail && key.targetEmail.toLowerCase() !== email.toLowerCase())
        throw new BadRequestException('This access key is assigned to another email address');
      let plan: PlanEntity | null = null;
      if (key.planId) {
        plan = await manager.findOne(PlanEntity, { where: { id: key.planId, isActive: true } });
        if (!plan) throw new BadRequestException('The selected plan is not active');
      }
      const brand = await manager.save(
        manager.create(BrandEntity, {
          name: dto.name,
          industry: dto.industry,
          website: dto.website ?? null,
          status: 'CREATED',
          createdBy: userId,
        }),
      );
      await manager.save(
        manager.create(BrandMembershipEntity, {
          brandId: brand.id,
          userId,
          role: BRAND_OWNER_ROLE,
          status: 'ACTIVE',
        }),
      );
      const now = new Date();
      if (plan) {
        await manager.save(
          manager.create(BrandEntitlementEntity, {
            brandId: brand.id,
            planId: plan.id,
            source: 'ACCESS_KEY',
            status: 'ACTIVE',
            startsAt: now,
            expiresAt: plan.durationDays ? new Date(now.getTime() + plan.durationDays * 86400000) : null,
            grantedBy: userId,
          }),
        );
      }
      key.targetBrandId = brand.id;
      key.redeemedBy = userId;
      key.redeemedAt = now;
      key.redeemedCount += 1;
      key.status = key.redeemedCount >= key.maxRedemptions ? 'REDEEMED' : 'ACTIVE';
      await manager.save(key);
      return {
        id: brand.id,
        name: brand.name,
        industry: brand.industry,
        website: brand.website,
        status: brand.status,
        membershipRole: BRAND_OWNER_ROLE,
        accessActive: plan != null,
        createdAt: brand.createdAt.toISOString(),
      };
    }).then(async (created) => {
      await this.brain.activateAllAgents(created.id);
      return created;
    });
  }

  async listBrands(query: BrandListQueryDto) {
    const builder = this.brands.createQueryBuilder('brand');
    // Example: GET /api/v1/admin/brands?search=acme&sortBy=name&sortOrder=ASC&page=1&limit=10
    // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
    if (query.search) builder.andWhere('brand.name ILIKE :search', { search: like(query.search) });
    const columns = { name: 'brand.name', createdAt: 'brand.createdAt', status: 'brand.status' };
    builder.orderBy(columns[query.sortBy], query.sortOrder).addOrderBy('brand.id', 'ASC');
    const [items, total] = await builder
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return new PageResult(
      items.map((brand) => ({
        id: brand.id,
        name: brand.name,
        industry: brand.industry,
        website: brand.website,
        status: brand.status,
        createdBy: brand.createdBy,
        createdAt: brand.createdAt.toISOString(),
        ownerNote: brand.ownerNote,
        ownerNoteUpdatedAt: brand.ownerNoteUpdatedAt?.toISOString() ?? null,
      })),
      paginationMeta(query.page, query.limit, total),
    );
  }

  async createBrand(actorId: string, dto: CreateBrandDto) {
    const created = await this.dataSource.transaction(async (manager) => {
      const brand = await manager.save(
        manager.create(BrandEntity, {
          name: dto.name,
          industry: dto.industry ?? null,
          website: dto.website ?? null,
          status: 'CREATED',
          createdBy: actorId,
        }),
      );
      if (dto.ownerEmail) {
        const owner = await manager.findOne(UserEntity, { where: { email: dto.ownerEmail } });
        if (!owner) throw new NotFoundException('Resource not found');
        await manager.save(
          manager.create(BrandMembershipEntity, {
            brandId: brand.id,
            userId: owner.id,
            role: BRAND_OWNER_ROLE,
            status: 'ACTIVE',
            invitedBy: actorId,
          }),
        );
      }
      return {
        id: brand.id,
        name: brand.name,
        industry: brand.industry,
        website: brand.website,
        status: brand.status,
        createdBy: brand.createdBy,
        createdAt: brand.createdAt.toISOString(),
      };
    });
    await this.brain.activateAllAgents(created.id);
    return created;
  }

  async grantEntitlement(actorId: string, brandId: string, dto: GrantEntitlementDto) {
    const brand = await this.brands.findOne({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Resource not found');
    const plan = await this.plans.findOne({ where: { id: dto.planId, isActive: true } });
    if (!plan) throw new BadRequestException('The selected plan is not active');
    const now = new Date();
    const entitlement = await this.dataSource.getRepository(BrandEntitlementEntity).save(
      this.dataSource.getRepository(BrandEntitlementEntity).create({
        brandId,
        planId: plan.id,
        source: 'MANUAL',
        status: 'ACTIVE',
        startsAt: now,
        expiresAt: plan.durationDays ? new Date(now.getTime() + plan.durationDays * 86400000) : null,
        grantedBy: actorId,
        manualReference: dto.manualReference ?? null,
      }),
    );
    return {
      id: entitlement.id,
      brandId: entitlement.brandId,
      planId: entitlement.planId,
      source: entitlement.source,
      status: entitlement.status,
      startsAt: entitlement.startsAt.toISOString(),
      expiresAt: entitlement.expiresAt?.toISOString() ?? null,
    };
  }

  async listPlans(query: PlanListQueryDto) {
    const builder = this.plans.createQueryBuilder('plan');
    // Example: GET /api/v1/admin/plans?search=studio&sortBy=name&sortOrder=ASC&page=1&limit=10
    // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
    if (query.search) builder.andWhere('plan.name ILIKE :search', { search: like(query.search) });
    const columns = { name: 'plan.name', createdAt: 'plan.createdAt' };
    const [items, total] = await builder
      .orderBy(columns[query.sortBy], query.sortOrder)
      .addOrderBy('plan.id', 'ASC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return new PageResult(items.map(publicPlan), paginationMeta(query.page, query.limit, total));
  }

  async createPlan(dto: CreatePlanDto) {
    try {
      const plan = await this.plans.save(
        this.plans.create({
          name: dto.name,
          currency: dto.currency || 'USD',
          durationDays: dto.durationDays ?? null,
          isActive: true,
        }),
      );
      return publicPlan(plan);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('A plan with this name already exists');
      throw error;
    }
  }

  async listAccessKeys(query: AccessKeyListQueryDto) {
    const builder = this.keys.createQueryBuilder('key');
    // Example: GET /api/v1/admin/access-keys?search=bext_&status=ACTIVE&sortBy=expiresAt&sortOrder=ASC&page=1&limit=10
    // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
    if (query.search)
      builder.andWhere('(key.keyPrefix ILIKE :search OR key.targetEmail ILIKE :search)', {
        search: like(query.search),
      });
    if (query.status) builder.andWhere('key.status = :status', { status: query.status });
    const columns = { createdAt: 'key.createdAt', expiresAt: 'key.expiresAt', status: 'key.status' };
    const [items, total] = await builder
      .orderBy(columns[query.sortBy], query.sortOrder)
      .addOrderBy('key.id', 'ASC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return new PageResult(items.map(publicKey), paginationMeta(query.page, query.limit, total));
  }

  async createAccessKey(actorId: string, dto: CreateAccessKeyDto) {
    if (dto.planId) {
      const plan = await this.plans.findOne({ where: { id: dto.planId, isActive: true } });
      if (!plan) throw new BadRequestException('The selected plan is not active');
    }
    if (dto.targetBrandId) {
      const brand = await this.brands.findOne({ where: { id: dto.targetBrandId } });
      if (!brand) throw new NotFoundException('Resource not found');
    }
    const generated = generateAccessKey();
    const key = await this.keys.save(
      this.keys.create({
        keyHash: generated.keyHash,
        keyPrefix: generated.keyPrefix,
        type: dto.type,
        status: 'ACTIVE',
        targetEmail: dto.targetEmail ?? null,
        targetBrandId: dto.targetBrandId ?? null,
        targetRole: BRAND_OWNER_ROLE,
        planId: dto.planId ?? null,
        maxRedemptions: dto.maxRedemptions,
        redeemedCount: 0,
        expiresAt: new Date(Date.now() + dto.expiresInDays * 86400000),
        createdBy: actorId,
      }),
    );
    return { ...publicKey(key), rawKey: generated.rawKey };
  }
}
