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
exports.IntakeController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/auth.decorators");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const intake_dto_1 = require("./intake.dto");
const intake_service_1 = require("./intake.service");
let IntakeController = class IntakeController {
    intake;
    constructor(intake) {
        this.intake = intake;
    }
    workspace(brandId) {
        return this.intake.workspace(brandId);
    }
    page(brandId) {
        return this.intake.page(brandId);
    }
    section(brandId, sectionKey) {
        return this.intake.section(brandId, sectionKey);
    }
    save(userId, brandId, dto) {
        return this.intake.save(brandId, userId, dto);
    }
    submit(userId, brandId) {
        return this.intake.submit(brandId, userId);
    }
};
exports.IntakeController = IntakeController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], IntakeController.prototype, "workspace", null);
__decorate([
    (0, common_1.Get)('page'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], IntakeController.prototype, "page", null);
__decorate([
    (0, common_1.Get)('sections/:sectionKey'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('sectionKey')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], IntakeController.prototype, "section", null);
__decorate([
    (0, common_1.Patch)('answers'),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, intake_dto_1.SaveIntakeAnswerDto]),
    __metadata("design:returntype", void 0)
], IntakeController.prototype, "save", null);
__decorate([
    (0, common_1.Post)('submit'),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], IntakeController.prototype, "submit", null);
exports.IntakeController = IntakeController = __decorate([
    (0, swagger_1.ApiTags)('Intake'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(brand_access_guard_1.BrandAccessGuard),
    (0, common_1.Controller)('brands/:brandId/intake'),
    __metadata("design:paramtypes", [intake_service_1.IntakeService])
], IntakeController);
//# sourceMappingURL=intake.controller.js.map