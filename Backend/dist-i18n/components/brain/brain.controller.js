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
exports.AdminAgentAccessController = exports.BrandCatalogController = exports.CatalogController = exports.BrainController = exports.AdminBrainController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const auth_decorators_1 = require("../../common/auth.decorators");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const brain_dto_1 = require("./brain.dto");
const brain_service_1 = require("./brain.service");
let AdminBrainController = class AdminBrainController {
    brain;
    constructor(brain) {
        this.brain = brain;
    }
    list(brandId, query) {
        return this.brain.listSources(brandId, query);
    }
    create(actorId, brandId, dto) {
        return this.brain.addSource(brandId, actorId, dto);
    }
};
exports.AdminBrainController = AdminBrainController;
__decorate([
    (0, common_1.Get)('sources'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, brain_dto_1.BrainSourceQueryDto]),
    __metadata("design:returntype", void 0)
], AdminBrainController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('sources'),
    (0, throttler_1.Throttle)({ default: { limit: 20, ttl: 60000 } }),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, brain_dto_1.CreateBrainSourceDto]),
    __metadata("design:returntype", void 0)
], AdminBrainController.prototype, "create", null);
exports.AdminBrainController = AdminBrainController = __decorate([
    (0, swagger_1.ApiTags)('Admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, auth_decorators_1.SuperAdmin)(),
    (0, common_1.Controller)('admin/brands/:brandId/brain'),
    __metadata("design:paramtypes", [brain_service_1.BrainService])
], AdminBrainController);
let BrainController = class BrainController {
    brain;
    constructor(brain) {
        this.brain = brain;
    }
    status(brandId) {
        return this.brain.brainStatus(brandId);
    }
    ask(user, brandId, dto) {
        return this.brain.ask(brandId, user.id, dto, user.superAdmin);
    }
};
exports.BrainController = BrainController;
__decorate([
    (0, common_1.Get)('status'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BrainController.prototype, "status", null);
__decorate([
    (0, common_1.Post)('ask'),
    (0, throttler_1.Throttle)({ default: { limit: 20, ttl: 60000 } }),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, brain_dto_1.AskBrainDto]),
    __metadata("design:returntype", void 0)
], BrainController.prototype, "ask", null);
exports.BrainController = BrainController = __decorate([
    (0, swagger_1.ApiTags)('Brain'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(brand_access_guard_1.BrandAccessGuard),
    (0, common_1.Controller)('brands/:brandId/brain'),
    __metadata("design:paramtypes", [brain_service_1.BrainService])
], BrainController);
let CatalogController = class CatalogController {
    brain;
    constructor(brain) {
        this.brain = brain;
    }
    agents() {
        return this.brain.listCatalogAgents();
    }
};
exports.CatalogController = CatalogController;
__decorate([
    (0, common_1.Get)('agents'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "agents", null);
exports.CatalogController = CatalogController = __decorate([
    (0, swagger_1.ApiTags)('Catalog'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('catalog'),
    __metadata("design:paramtypes", [brain_service_1.BrainService])
], CatalogController);
let BrandCatalogController = class BrandCatalogController {
    brain;
    constructor(brain) {
        this.brain = brain;
    }
    entitlements(brandId) {
        return this.brain.listAgentEntitlements(brandId);
    }
    myOverrides(user, brandId) {
        return this.brain.listUserAgentOverrides(brandId, user.id);
    }
};
exports.BrandCatalogController = BrandCatalogController;
__decorate([
    (0, common_1.Get)('agent-entitlements'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BrandCatalogController.prototype, "entitlements", null);
__decorate([
    (0, common_1.Get)('my-agent-overrides'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BrandCatalogController.prototype, "myOverrides", null);
exports.BrandCatalogController = BrandCatalogController = __decorate([
    (0, swagger_1.ApiTags)('Catalog'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(brand_access_guard_1.BrandAccessGuard),
    (0, common_1.Controller)('brands/:brandId'),
    __metadata("design:paramtypes", [brain_service_1.BrainService])
], BrandCatalogController);
let AdminAgentAccessController = class AdminAgentAccessController {
    brain;
    constructor(brain) {
        this.brain = brain;
    }
    list(brandId) {
        return this.brain.listUserAgentOverrides(brandId);
    }
    update(actorId, brandId, dto) {
        return this.brain.setUserAgentAccess(actorId, brandId, dto);
    }
};
exports.AdminAgentAccessController = AdminAgentAccessController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminAgentAccessController.prototype, "list", null);
__decorate([
    (0, common_1.Patch)(),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, brain_dto_1.SetUserAgentAccessDto]),
    __metadata("design:returntype", void 0)
], AdminAgentAccessController.prototype, "update", null);
exports.AdminAgentAccessController = AdminAgentAccessController = __decorate([
    (0, swagger_1.ApiTags)('Admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, auth_decorators_1.SuperAdmin)(),
    (0, common_1.Controller)('admin/brands/:brandId/agent-access'),
    __metadata("design:paramtypes", [brain_service_1.BrainService])
], AdminAgentAccessController);
//# sourceMappingURL=brain.controller.js.map