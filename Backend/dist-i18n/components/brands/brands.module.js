"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrandsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const brand_entity_1 = require("../../database/brand.entity");
const user_entity_1 = require("../../database/user.entity");
const brand_access_guard_1 = require("./brand-access.guard");
const brands_controller_1 = require("./brands.controller");
const brain_module_1 = require("../brain/brain.module");
const brands_service_1 = require("./brands.service");
let BrandsModule = class BrandsModule {
};
exports.BrandsModule = BrandsModule;
exports.BrandsModule = BrandsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                brand_entity_1.BrandEntity,
                brand_entity_1.PlanEntity,
                brand_entity_1.BrandMembershipEntity,
                brand_entity_1.BrandEntitlementEntity,
                brand_entity_1.AccessKeyEntity,
                user_entity_1.UserEntity,
            ]),
            brain_module_1.BrainModule,
        ],
        controllers: [
            brands_controller_1.MeBrandsController,
            brands_controller_1.BrandsController,
            brands_controller_1.AdminBrandsController,
            brands_controller_1.AdminPlansController,
            brands_controller_1.AdminAccessKeysController,
        ],
        providers: [brands_service_1.BrandsService, brand_access_guard_1.BrandAccessGuard],
    })
], BrandsModule);
//# sourceMappingURL=brands.module.js.map