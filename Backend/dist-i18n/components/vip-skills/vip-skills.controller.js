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
exports.BrandVipSkillsController = exports.VipSkillRecordsController = exports.AdminVipSkillsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/auth.decorators");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const vip_skills_dto_1 = require("./vip-skills.dto");
const vip_skills_service_1 = require("./vip-skills.service");
let AdminVipSkillsController = class AdminVipSkillsController {
    skills;
    constructor(skills) {
        this.skills = skills;
    }
    list() {
        return this.skills.list();
    }
    save(dto) {
        return this.skills.save(dto);
    }
    remove(agentKey) {
        return this.skills.remove(agentKey);
    }
};
exports.AdminVipSkillsController = AdminVipSkillsController;
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminVipSkillsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [vip_skills_dto_1.SaveVipSkillDto]),
    __metadata("design:returntype", void 0)
], AdminVipSkillsController.prototype, "save", null);
__decorate([
    (0, common_1.Delete)(':agentKey'),
    __param(0, (0, common_1.Param)('agentKey')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminVipSkillsController.prototype, "remove", null);
exports.AdminVipSkillsController = AdminVipSkillsController = __decorate([
    (0, swagger_1.ApiTags)('VIP skills'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, auth_decorators_1.SuperAdmin)(),
    (0, common_1.Controller)('admin/vip-skills'),
    __metadata("design:paramtypes", [vip_skills_service_1.VipSkillsService])
], AdminVipSkillsController);
let VipSkillRecordsController = class VipSkillRecordsController {
    skills;
    constructor(skills) {
        this.skills = skills;
    }
    get(user, agentKey) {
        return this.skills.getForUser(user, agentKey);
    }
};
exports.VipSkillRecordsController = VipSkillRecordsController;
__decorate([
    (0, common_1.Get)(':agentKey'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('agentKey')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], VipSkillRecordsController.prototype, "get", null);
exports.VipSkillRecordsController = VipSkillRecordsController = __decorate([
    (0, swagger_1.ApiTags)('VIP skills'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('vip-skills'),
    __metadata("design:paramtypes", [vip_skills_service_1.VipSkillsService])
], VipSkillRecordsController);
let BrandVipSkillsController = class BrandVipSkillsController {
    skills;
    constructor(skills) {
        this.skills = skills;
    }
    list(brandId) {
        return this.skills.listForBrand(brandId);
    }
    assign(brandId, dto) {
        return this.skills.assign(brandId, dto);
    }
    unassign(brandId, agentKey) {
        return this.skills.unassign(brandId, agentKey);
    }
};
exports.BrandVipSkillsController = BrandVipSkillsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BrandVipSkillsController.prototype, "list", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, vip_skills_dto_1.AssignVipSkillDto]),
    __metadata("design:returntype", void 0)
], BrandVipSkillsController.prototype, "assign", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Delete)(':agentKey'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('agentKey')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], BrandVipSkillsController.prototype, "unassign", null);
exports.BrandVipSkillsController = BrandVipSkillsController = __decorate([
    (0, swagger_1.ApiTags)('VIP skills'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(brand_access_guard_1.BrandAccessGuard),
    (0, common_1.Controller)('brands/:brandId/vip-skills'),
    __metadata("design:paramtypes", [vip_skills_service_1.VipSkillsService])
], BrandVipSkillsController);
//# sourceMappingURL=vip-skills.controller.js.map