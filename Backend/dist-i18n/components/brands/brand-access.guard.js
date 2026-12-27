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
exports.BrandAccessGuard = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const typeorm_1 = require("@nestjs/typeorm");
const class_validator_1 = require("class-validator");
const typeorm_2 = require("typeorm");
const auth_decorators_1 = require("../../common/auth.decorators");
const access_1 = require("../../helper/access");
const brand_entity_1 = require("../../database/brand.entity");
let BrandAccessGuard = class BrandAccessGuard {
    reflector;
    brands;
    memberships;
    constructor(reflector, brands, memberships) {
        this.reflector = reflector;
        this.brands = brands;
        this.memberships = memberships;
    }
    async canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const brandId = request.params.brandId;
        const header = request.header('x-brand-id');
        if (!brandId || !(0, class_validator_1.isUUID)(brandId) || (header && header !== brandId))
            throw new common_1.ForbiddenException('You do not have access to this brand');
        const brand = await this.brands.findOne({ where: { id: brandId } });
        if (!brand)
            throw new common_1.NotFoundException('Resource not found');
        if (request.superAdmin)
            return true;
        const membership = await this.memberships.findOne({
            where: { brandId, userId: request.userId, status: 'ACTIVE' },
        });
        const ownerOnly = this.reflector.getAllAndOverride(auth_decorators_1.BRAND_OWNER_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!membership || (ownerOnly && !(0, access_1.isBrandOwnerRole)(membership.role)))
            throw new common_1.ForbiddenException('You do not have access to this brand');
        return true;
    }
};
exports.BrandAccessGuard = BrandAccessGuard;
exports.BrandAccessGuard = BrandAccessGuard = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandEntity)),
    __param(2, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandMembershipEntity)),
    __metadata("design:paramtypes", [core_1.Reflector,
        typeorm_2.Repository,
        typeorm_2.Repository])
], BrandAccessGuard);
//# sourceMappingURL=brand-access.guard.js.map