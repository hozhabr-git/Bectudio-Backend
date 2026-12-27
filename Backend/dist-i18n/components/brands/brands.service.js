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
exports.BrandsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const response_1 = require("../../common/response");
const brand_entity_1 = require("../../database/brand.entity");
const user_entity_1 = require("../../database/user.entity");
const access_1 = require("../../helper/access");
const access_key_1 = require("../../helper/access-key");
const brain_service_1 = require("../brain/brain.service");
function like(value) {
    return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}
function isUniqueViolation(error) {
    return error instanceof typeorm_2.QueryFailedError && error.code === '23505';
}
function publicPlan(plan) {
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
function publicKey(key) {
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
let BrandsService = class BrandsService {
    dataSource;
    brands;
    plans;
    keys;
    brain;
    constructor(dataSource, brands, plans, keys, brain) {
        this.dataSource = dataSource;
        this.brands = brands;
        this.plans = plans;
        this.keys = keys;
        this.brain = brain;
    }
    async listForUser(userId, query) {
        const builder = this.brands
            .createQueryBuilder('brand')
            .innerJoin(brand_entity_1.BrandMembershipEntity, 'membership', 'membership.brandId = brand.id AND membership.userId = :userId AND membership.status = :status', { userId, status: 'ACTIVE' });
        // Example: GET /api/v1/me/brands?search=acme&sortBy=name&sortOrder=ASC&page=1&limit=10
        // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
        if (query.search)
            builder.andWhere('brand.name ILIKE :search', { search: like(query.search) });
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
            .addSelect(`EXISTS (SELECT 1 FROM brand_entitlements entitlement WHERE entitlement.brand_id = brand.id AND entitlement.status = 'ACTIVE' AND (entitlement.expires_at IS NULL OR entitlement.expires_at > now()))`, 'accessActive');
        const rows = await builder
            .orderBy(columns[query.sortBy], query.sortOrder)
            .addOrderBy('brand.id', 'ASC')
            .offset((query.page - 1) * query.limit)
            .limit(query.limit)
            .getRawMany();
        return new response_1.PageResult(rows.map((row) => ({
            id: row.id,
            name: row.name,
            industry: row.industry,
            website: row.website,
            status: row.status,
            membershipRole: row.membershipRole,
            accessActive: row.accessActive === true || String(row.accessActive) === 'true',
            createdAt: new Date(row.createdAt).toISOString(),
        })), (0, response_1.paginationMeta)(query.page, query.limit, total));
    }
    async getForMember(userId, brandId, superAdmin = false) {
        if (superAdmin) {
            const brand = await this.brands.findOne({ where: { id: brandId } });
            if (!brand)
                throw new common_1.NotFoundException('Resource not found');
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
            .innerJoin(brand_entity_1.BrandMembershipEntity, 'membership', 'membership.brandId = brand.id AND membership.userId = :userId AND membership.status = :status', { userId, status: 'ACTIVE' })
            .where('brand.id = :brandId', { brandId })
            .select('brand.id', 'id')
            .addSelect('brand.name', 'name')
            .addSelect('brand.industry', 'industry')
            .addSelect('brand.website', 'website')
            .addSelect('brand.status', 'status')
            .addSelect('brand.createdAt', 'createdAt')
            .addSelect('membership.role', 'membershipRole')
            .getRawOne();
        if (!match)
            throw new common_1.NotFoundException('Resource not found');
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
    ownerNotePayload(brand) {
        return {
            brandId: brand.id,
            brandName: brand.name,
            note: brand.ownerNote,
            updatedAt: brand.ownerNoteUpdatedAt?.toISOString() ?? null,
        };
    }
    async getOwnerNote(brandId) {
        const brand = await this.brands.findOne({ where: { id: brandId } });
        if (!brand)
            throw new common_1.NotFoundException('Resource not found');
        return this.ownerNotePayload(brand);
    }
    async updateOwnerNote(actorId, brandId, dto) {
        const brand = await this.brands.findOne({ where: { id: brandId } });
        if (!brand)
            throw new common_1.NotFoundException('Resource not found');
        const note = dto.note.trim();
        brand.ownerNote = note.length ? note : null;
        brand.ownerNoteUpdatedAt = new Date();
        brand.ownerNoteUpdatedBy = actorId;
        const saved = await this.brands.save(brand);
        return this.ownerNotePayload(saved);
    }
    async updateForOwner(brandId, dto, superAdmin) {
        const brand = await this.brands.findOne({ where: { id: brandId } });
        if (!brand)
            throw new common_1.NotFoundException('Resource not found');
        if (dto.name)
            brand.name = dto.name;
        if (dto.industry !== undefined)
            brand.industry = dto.industry;
        if (dto.website !== undefined)
            brand.website = dto.website;
        const saved = await this.brands.save(brand);
        return {
            id: saved.id,
            name: saved.name,
            industry: saved.industry,
            website: saved.website,
            status: saved.status,
            membershipRole: superAdmin ? null : access_1.BRAND_OWNER_ROLE,
            accessActive: true,
            createdAt: saved.createdAt.toISOString(),
        };
    }
    async redeem(userId, email, dto) {
        const keyHash = (0, access_key_1.hashAccessKey)(dto.accessKey);
        return this.dataSource.transaction(async (manager) => {
            const key = await manager
                .createQueryBuilder(brand_entity_1.AccessKeyEntity, 'key')
                .setLock('pessimistic_write')
                .where('key.keyHash = :keyHash', { keyHash })
                .getOne();
            if (!key)
                throw new common_1.BadRequestException('Invalid access key');
            if (key.type !== 'CREATE_BRAND')
                throw new common_1.BadRequestException('This access key cannot create a brand');
            if (key.status === 'REDEEMED' || key.redeemedCount >= key.maxRedemptions)
                throw new common_1.BadRequestException('This access key has already been redeemed');
            if (key.status === 'REVOKED')
                throw new common_1.BadRequestException('This access key has been revoked');
            if (key.status !== 'ACTIVE')
                throw new common_1.BadRequestException('This access key is not active');
            if (key.expiresAt.getTime() <= Date.now())
                throw new common_1.BadRequestException('This access key has expired');
            if (key.targetEmail && key.targetEmail.toLowerCase() !== email.toLowerCase())
                throw new common_1.BadRequestException('This access key is assigned to another email address');
            let plan = null;
            if (key.planId) {
                plan = await manager.findOne(brand_entity_1.PlanEntity, { where: { id: key.planId, isActive: true } });
                if (!plan)
                    throw new common_1.BadRequestException('The selected plan is not active');
            }
            const brand = await manager.save(manager.create(brand_entity_1.BrandEntity, {
                name: dto.name,
                industry: dto.industry,
                website: dto.website ?? null,
                status: 'CREATED',
                createdBy: userId,
            }));
            await manager.save(manager.create(brand_entity_1.BrandMembershipEntity, {
                brandId: brand.id,
                userId,
                role: access_1.BRAND_OWNER_ROLE,
                status: 'ACTIVE',
            }));
            const now = new Date();
            if (plan) {
                await manager.save(manager.create(brand_entity_1.BrandEntitlementEntity, {
                    brandId: brand.id,
                    planId: plan.id,
                    source: 'ACCESS_KEY',
                    status: 'ACTIVE',
                    startsAt: now,
                    expiresAt: plan.durationDays ? new Date(now.getTime() + plan.durationDays * 86400000) : null,
                    grantedBy: userId,
                }));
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
                membershipRole: access_1.BRAND_OWNER_ROLE,
                accessActive: plan != null,
                createdAt: brand.createdAt.toISOString(),
            };
        }).then(async (created) => {
            await this.brain.activateAllAgents(created.id);
            return created;
        });
    }
    async listBrands(query) {
        const builder = this.brands.createQueryBuilder('brand');
        // Example: GET /api/v1/admin/brands?search=acme&sortBy=name&sortOrder=ASC&page=1&limit=10
        // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
        if (query.search)
            builder.andWhere('brand.name ILIKE :search', { search: like(query.search) });
        const columns = { name: 'brand.name', createdAt: 'brand.createdAt', status: 'brand.status' };
        builder.orderBy(columns[query.sortBy], query.sortOrder).addOrderBy('brand.id', 'ASC');
        const [items, total] = await builder
            .skip((query.page - 1) * query.limit)
            .take(query.limit)
            .getManyAndCount();
        return new response_1.PageResult(items.map((brand) => ({
            id: brand.id,
            name: brand.name,
            industry: brand.industry,
            website: brand.website,
            status: brand.status,
            createdBy: brand.createdBy,
            createdAt: brand.createdAt.toISOString(),
            ownerNote: brand.ownerNote,
            ownerNoteUpdatedAt: brand.ownerNoteUpdatedAt?.toISOString() ?? null,
        })), (0, response_1.paginationMeta)(query.page, query.limit, total));
    }
    async createBrand(actorId, dto) {
        const created = await this.dataSource.transaction(async (manager) => {
            const brand = await manager.save(manager.create(brand_entity_1.BrandEntity, {
                name: dto.name,
                industry: dto.industry ?? null,
                website: dto.website ?? null,
                status: 'CREATED',
                createdBy: actorId,
            }));
            if (dto.ownerEmail) {
                const owner = await manager.findOne(user_entity_1.UserEntity, { where: { email: dto.ownerEmail } });
                if (!owner)
                    throw new common_1.NotFoundException('Resource not found');
                await manager.save(manager.create(brand_entity_1.BrandMembershipEntity, {
                    brandId: brand.id,
                    userId: owner.id,
                    role: access_1.BRAND_OWNER_ROLE,
                    status: 'ACTIVE',
                    invitedBy: actorId,
                }));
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
    async grantEntitlement(actorId, brandId, dto) {
        const brand = await this.brands.findOne({ where: { id: brandId } });
        if (!brand)
            throw new common_1.NotFoundException('Resource not found');
        const plan = await this.plans.findOne({ where: { id: dto.planId, isActive: true } });
        if (!plan)
            throw new common_1.BadRequestException('The selected plan is not active');
        const now = new Date();
        const entitlement = await this.dataSource.getRepository(brand_entity_1.BrandEntitlementEntity).save(this.dataSource.getRepository(brand_entity_1.BrandEntitlementEntity).create({
            brandId,
            planId: plan.id,
            source: 'MANUAL',
            status: 'ACTIVE',
            startsAt: now,
            expiresAt: plan.durationDays ? new Date(now.getTime() + plan.durationDays * 86400000) : null,
            grantedBy: actorId,
            manualReference: dto.manualReference ?? null,
        }));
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
    async listPlans(query) {
        const builder = this.plans.createQueryBuilder('plan');
        // Example: GET /api/v1/admin/plans?search=studio&sortBy=name&sortOrder=ASC&page=1&limit=10
        // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
        if (query.search)
            builder.andWhere('plan.name ILIKE :search', { search: like(query.search) });
        const columns = { name: 'plan.name', createdAt: 'plan.createdAt' };
        const [items, total] = await builder
            .orderBy(columns[query.sortBy], query.sortOrder)
            .addOrderBy('plan.id', 'ASC')
            .skip((query.page - 1) * query.limit)
            .take(query.limit)
            .getManyAndCount();
        return new response_1.PageResult(items.map(publicPlan), (0, response_1.paginationMeta)(query.page, query.limit, total));
    }
    async createPlan(dto) {
        try {
            const plan = await this.plans.save(this.plans.create({
                name: dto.name,
                currency: dto.currency || 'USD',
                durationDays: dto.durationDays ?? null,
                isActive: true,
            }));
            return publicPlan(plan);
        }
        catch (error) {
            if (isUniqueViolation(error))
                throw new common_1.ConflictException('A plan with this name already exists');
            throw error;
        }
    }
    async listAccessKeys(query) {
        const builder = this.keys.createQueryBuilder('key');
        // Example: GET /api/v1/admin/access-keys?search=bext_&status=ACTIVE&sortBy=expiresAt&sortOrder=ASC&page=1&limit=10
        // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
        if (query.search)
            builder.andWhere('(key.keyPrefix ILIKE :search OR key.targetEmail ILIKE :search)', {
                search: like(query.search),
            });
        if (query.status)
            builder.andWhere('key.status = :status', { status: query.status });
        const columns = { createdAt: 'key.createdAt', expiresAt: 'key.expiresAt', status: 'key.status' };
        const [items, total] = await builder
            .orderBy(columns[query.sortBy], query.sortOrder)
            .addOrderBy('key.id', 'ASC')
            .skip((query.page - 1) * query.limit)
            .take(query.limit)
            .getManyAndCount();
        return new response_1.PageResult(items.map(publicKey), (0, response_1.paginationMeta)(query.page, query.limit, total));
    }
    async createAccessKey(actorId, dto) {
        if (dto.planId) {
            const plan = await this.plans.findOne({ where: { id: dto.planId, isActive: true } });
            if (!plan)
                throw new common_1.BadRequestException('The selected plan is not active');
        }
        if (dto.targetBrandId) {
            const brand = await this.brands.findOne({ where: { id: dto.targetBrandId } });
            if (!brand)
                throw new common_1.NotFoundException('Resource not found');
        }
        const generated = (0, access_key_1.generateAccessKey)();
        const key = await this.keys.save(this.keys.create({
            keyHash: generated.keyHash,
            keyPrefix: generated.keyPrefix,
            type: dto.type,
            status: 'ACTIVE',
            targetEmail: dto.targetEmail ?? null,
            targetBrandId: dto.targetBrandId ?? null,
            targetRole: access_1.BRAND_OWNER_ROLE,
            planId: dto.planId ?? null,
            maxRedemptions: dto.maxRedemptions,
            redeemedCount: 0,
            expiresAt: new Date(Date.now() + dto.expiresInDays * 86400000),
            createdBy: actorId,
        }));
        return { ...publicKey(key), rawKey: generated.rawKey };
    }
};
exports.BrandsService = BrandsService;
exports.BrandsService = BrandsService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandEntity)),
    __param(2, (0, typeorm_1.InjectRepository)(brand_entity_1.PlanEntity)),
    __param(3, (0, typeorm_1.InjectRepository)(brand_entity_1.AccessKeyEntity)),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        brain_service_1.BrainService])
], BrandsService);
//# sourceMappingURL=brands.service.js.map