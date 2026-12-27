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
exports.AdminAccessKeysController = exports.AdminPlansController = exports.AdminBrandsController = exports.BrandsController = exports.MeBrandsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const auth_decorators_1 = require("../../common/auth.decorators");
const brand_access_guard_1 = require("./brand-access.guard");
const brands_dto_1 = require("./brands.dto");
const brands_service_1 = require("./brands.service");
let MeBrandsController = class MeBrandsController {
    brands;
    constructor(brands) {
        this.brands = brands;
    }
    list(userId, query) {
        return this.brands.listForUser(userId, query);
    }
    redeem(userId, email, dto) {
        return this.brands.redeem(userId, email, dto);
    }
};
exports.MeBrandsController = MeBrandsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, brands_dto_1.BrandListQueryDto]),
    __metadata("design:returntype", void 0)
], MeBrandsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60000 } }),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, auth_decorators_1.CurrentUser)('email')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, brands_dto_1.RedeemBrandDto]),
    __metadata("design:returntype", void 0)
], MeBrandsController.prototype, "redeem", null);
exports.MeBrandsController = MeBrandsController = __decorate([
    (0, swagger_1.ApiTags)('Brands'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('me/brands'),
    __metadata("design:paramtypes", [brands_service_1.BrandsService])
], MeBrandsController);
let BrandsController = class BrandsController {
    brands;
    constructor(brands) {
        this.brands = brands;
    }
    get(user, brandId) {
        return this.brands.getForMember(user.id, brandId, user.superAdmin);
    }
    ownerNote(brandId) {
        return this.brands.getOwnerNote(brandId);
    }
    updateOwnerNote(actorId, brandId, dto) {
        return this.brands.updateOwnerNote(actorId, brandId, dto);
    }
    update(user, brandId, dto) {
        return this.brands.updateForOwner(brandId, dto, user.superAdmin);
    }
};
exports.BrandsController = BrandsController;
__decorate([
    (0, common_1.Get)(':brandId'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BrandsController.prototype, "get", null);
__decorate([
    (0, common_1.Get)(':brandId/owner-note'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BrandsController.prototype, "ownerNote", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Patch)(':brandId/owner-note'),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, brands_dto_1.UpdateBrandOwnerNoteDto]),
    __metadata("design:returntype", void 0)
], BrandsController.prototype, "updateOwnerNote", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Patch)(':brandId'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, brands_dto_1.UpdateBrandDto]),
    __metadata("design:returntype", void 0)
], BrandsController.prototype, "update", null);
exports.BrandsController = BrandsController = __decorate([
    (0, swagger_1.ApiTags)('Brands'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(brand_access_guard_1.BrandAccessGuard),
    (0, common_1.Controller)('brands'),
    __metadata("design:paramtypes", [brands_service_1.BrandsService])
], BrandsController);
let AdminBrandsController = class AdminBrandsController {
    brands;
    constructor(brands) {
        this.brands = brands;
    }
    list(query) {
        return this.brands.listBrands(query);
    }
    create(actorId, dto) {
        return this.brands.createBrand(actorId, dto);
    }
    ownerNote(brandId) {
        return this.brands.getOwnerNote(brandId);
    }
    grant(actorId, brandId, dto) {
        return this.brands.grantEntitlement(actorId, brandId, dto);
    }
};
exports.AdminBrandsController = AdminBrandsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [brands_dto_1.BrandListQueryDto]),
    __metadata("design:returntype", void 0)
], AdminBrandsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, brands_dto_1.CreateBrandDto]),
    __metadata("design:returntype", void 0)
], AdminBrandsController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':brandId/owner-note'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminBrandsController.prototype, "ownerNote", null);
__decorate([
    (0, common_1.Post)(':brandId/entitlements'),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, brands_dto_1.GrantEntitlementDto]),
    __metadata("design:returntype", void 0)
], AdminBrandsController.prototype, "grant", null);
exports.AdminBrandsController = AdminBrandsController = __decorate([
    (0, swagger_1.ApiTags)('Admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, auth_decorators_1.SuperAdmin)(),
    (0, common_1.Controller)('admin/brands'),
    __metadata("design:paramtypes", [brands_service_1.BrandsService])
], AdminBrandsController);
let AdminPlansController = class AdminPlansController {
    brands;
    constructor(brands) {
        this.brands = brands;
    }
    list(query) {
        return this.brands.listPlans(query);
    }
    create(dto) {
        return this.brands.createPlan(dto);
    }
};
exports.AdminPlansController = AdminPlansController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [brands_dto_1.PlanListQueryDto]),
    __metadata("design:returntype", void 0)
], AdminPlansController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [brands_dto_1.CreatePlanDto]),
    __metadata("design:returntype", void 0)
], AdminPlansController.prototype, "create", null);
exports.AdminPlansController = AdminPlansController = __decorate([
    (0, swagger_1.ApiTags)('Admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, auth_decorators_1.SuperAdmin)(),
    (0, common_1.Controller)('admin/plans'),
    __metadata("design:paramtypes", [brands_service_1.BrandsService])
], AdminPlansController);
let AdminAccessKeysController = class AdminAccessKeysController {
    brands;
    constructor(brands) {
        this.brands = brands;
    }
    list(query) {
        return this.brands.listAccessKeys(query);
    }
    create(actorId, dto) {
        return this.brands.createAccessKey(actorId, dto);
    }
};
exports.AdminAccessKeysController = AdminAccessKeysController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [brands_dto_1.AccessKeyListQueryDto]),
    __metadata("design:returntype", void 0)
], AdminAccessKeysController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, brands_dto_1.CreateAccessKeyDto]),
    __metadata("design:returntype", void 0)
], AdminAccessKeysController.prototype, "create", null);
exports.AdminAccessKeysController = AdminAccessKeysController = __decorate([
    (0, swagger_1.ApiTags)('Admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, auth_decorators_1.SuperAdmin)(),
    (0, common_1.Controller)('admin/access-keys'),
    __metadata("design:paramtypes", [brands_service_1.BrandsService])
], AdminAccessKeysController);
//# sourceMappingURL=brands.controller.js.map