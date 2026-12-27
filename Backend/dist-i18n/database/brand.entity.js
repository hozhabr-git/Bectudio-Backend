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
exports.AccessKeyEntity = exports.BrandEntitlementEntity = exports.BrandMembershipEntity = exports.PlanEntity = exports.BrandEntity = void 0;
const typeorm_1 = require("typeorm");
let BrandEntity = class BrandEntity {
    id;
    name;
    industry;
    website;
    status;
    createdBy;
    ownerNote;
    ownerNoteUpdatedAt;
    ownerNoteUpdatedBy;
    createdAt;
    updatedAt;
};
exports.BrandEntity = BrandEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrandEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 200 }),
    __metadata("design:type", String)
], BrandEntity.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], BrandEntity.prototype, "industry", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 500, nullable: true }),
    __metadata("design:type", Object)
], BrandEntity.prototype, "website", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'CREATED' }),
    __metadata("design:type", String)
], BrandEntity.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], BrandEntity.prototype, "createdBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'owner_note', type: 'text', nullable: true }),
    __metadata("design:type", Object)
], BrandEntity.prototype, "ownerNote", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'owner_note_updated_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Object)
], BrandEntity.prototype, "ownerNoteUpdatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'owner_note_updated_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], BrandEntity.prototype, "ownerNoteUpdatedBy", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrandEntity.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrandEntity.prototype, "updatedAt", void 0);
exports.BrandEntity = BrandEntity = __decorate([
    (0, typeorm_1.Entity)('brands')
], BrandEntity);
let PlanEntity = class PlanEntity {
    id;
    name;
    price;
    currency;
    durationDays;
    includedModules;
    includedAgents;
    isActive;
    createdAt;
};
exports.PlanEntity = PlanEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], PlanEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ unique: true, length: 120 }),
    __metadata("design:type", String)
], PlanEntity.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'numeric', precision: 12, scale: 2, nullable: true }),
    __metadata("design:type", Object)
], PlanEntity.prototype, "price", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 8, default: 'USD' }),
    __metadata("design:type", String)
], PlanEntity.prototype, "currency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'duration_days', type: 'int', nullable: true }),
    __metadata("design:type", Object)
], PlanEntity.prototype, "durationDays", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'included_modules', type: 'jsonb', default: () => "'[]'" }),
    __metadata("design:type", Array)
], PlanEntity.prototype, "includedModules", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'included_agents', type: 'jsonb', default: () => "'[]'" }),
    __metadata("design:type", Array)
], PlanEntity.prototype, "includedAgents", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_active', default: true }),
    __metadata("design:type", Boolean)
], PlanEntity.prototype, "isActive", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], PlanEntity.prototype, "createdAt", void 0);
exports.PlanEntity = PlanEntity = __decorate([
    (0, typeorm_1.Entity)('plans')
], PlanEntity);
let BrandMembershipEntity = class BrandMembershipEntity {
    id;
    brandId;
    userId;
    role;
    status;
    invitedBy;
    expiresAt;
    createdAt;
};
exports.BrandMembershipEntity = BrandMembershipEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrandMembershipEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrandMembershipEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrandMembershipEntity.prototype, "userId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40 }),
    __metadata("design:type", String)
], BrandMembershipEntity.prototype, "role", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'ACTIVE' }),
    __metadata("design:type", String)
], BrandMembershipEntity.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'invited_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], BrandMembershipEntity.prototype, "invitedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Object)
], BrandMembershipEntity.prototype, "expiresAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrandMembershipEntity.prototype, "createdAt", void 0);
exports.BrandMembershipEntity = BrandMembershipEntity = __decorate([
    (0, typeorm_1.Entity)('brand_memberships'),
    (0, typeorm_1.Index)(['brandId', 'userId', 'role'], { unique: true })
], BrandMembershipEntity);
let BrandEntitlementEntity = class BrandEntitlementEntity {
    id;
    brandId;
    planId;
    source;
    status;
    startsAt;
    expiresAt;
    grantedBy;
    manualReference;
    internalNote;
    createdAt;
};
exports.BrandEntitlementEntity = BrandEntitlementEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrandEntitlementEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrandEntitlementEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'plan_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrandEntitlementEntity.prototype, "planId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40 }),
    __metadata("design:type", String)
], BrandEntitlementEntity.prototype, "source", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'ACTIVE' }),
    __metadata("design:type", String)
], BrandEntitlementEntity.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'starts_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrandEntitlementEntity.prototype, "startsAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Object)
], BrandEntitlementEntity.prototype, "expiresAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'granted_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], BrandEntitlementEntity.prototype, "grantedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'manual_reference', type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], BrandEntitlementEntity.prototype, "manualReference", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'internal_note', type: 'text', nullable: true }),
    __metadata("design:type", Object)
], BrandEntitlementEntity.prototype, "internalNote", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrandEntitlementEntity.prototype, "createdAt", void 0);
exports.BrandEntitlementEntity = BrandEntitlementEntity = __decorate([
    (0, typeorm_1.Entity)('brand_entitlements')
], BrandEntitlementEntity);
let AccessKeyEntity = class AccessKeyEntity {
    id;
    keyHash;
    keyPrefix;
    type;
    status;
    targetEmail;
    targetBrandId;
    targetRole;
    planId;
    maxRedemptions;
    redeemedCount;
    expiresAt;
    redeemedBy;
    redeemedAt;
    createdBy;
    createdAt;
};
exports.AccessKeyEntity = AccessKeyEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], AccessKeyEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'key_hash', unique: true, length: 64 }),
    __metadata("design:type", String)
], AccessKeyEntity.prototype, "keyHash", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'key_prefix', length: 32 }),
    __metadata("design:type", String)
], AccessKeyEntity.prototype, "keyPrefix", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40 }),
    __metadata("design:type", String)
], AccessKeyEntity.prototype, "type", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'ACTIVE' }),
    __metadata("design:type", String)
], AccessKeyEntity.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'target_email', type: 'varchar', length: 254, nullable: true }),
    __metadata("design:type", Object)
], AccessKeyEntity.prototype, "targetEmail", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'target_brand_id', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AccessKeyEntity.prototype, "targetBrandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'target_role', type: 'varchar', length: 40, nullable: true }),
    __metadata("design:type", Object)
], AccessKeyEntity.prototype, "targetRole", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'plan_id', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AccessKeyEntity.prototype, "planId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'max_redemptions', type: 'int', default: 1 }),
    __metadata("design:type", Number)
], AccessKeyEntity.prototype, "maxRedemptions", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'redeemed_count', type: 'int', default: 0 }),
    __metadata("design:type", Number)
], AccessKeyEntity.prototype, "redeemedCount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], AccessKeyEntity.prototype, "expiresAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'redeemed_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AccessKeyEntity.prototype, "redeemedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'redeemed_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Object)
], AccessKeyEntity.prototype, "redeemedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], AccessKeyEntity.prototype, "createdBy", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], AccessKeyEntity.prototype, "createdAt", void 0);
exports.AccessKeyEntity = AccessKeyEntity = __decorate([
    (0, typeorm_1.Entity)('access_keys')
], AccessKeyEntity);
//# sourceMappingURL=brand.entity.js.map