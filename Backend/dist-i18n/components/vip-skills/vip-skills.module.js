"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.VipSkillsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const brand_entity_1 = require("../../database/brand.entity");
const vip_skill_entity_1 = require("../../database/vip-skill.entity");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const vip_skills_controller_1 = require("./vip-skills.controller");
const vip_skills_service_1 = require("./vip-skills.service");
let VipSkillsModule = class VipSkillsModule {
};
exports.VipSkillsModule = VipSkillsModule;
exports.VipSkillsModule = VipSkillsModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([vip_skill_entity_1.VipSkillEntity, vip_skill_entity_1.BrandVipSkillAssignmentEntity, brand_entity_1.BrandEntity, brand_entity_1.BrandMembershipEntity])],
        controllers: [vip_skills_controller_1.AdminVipSkillsController, vip_skills_controller_1.BrandVipSkillsController, vip_skills_controller_1.VipSkillRecordsController],
        providers: [vip_skills_service_1.VipSkillsService, brand_access_guard_1.BrandAccessGuard],
    })
], VipSkillsModule);
//# sourceMappingURL=vip-skills.module.js.map