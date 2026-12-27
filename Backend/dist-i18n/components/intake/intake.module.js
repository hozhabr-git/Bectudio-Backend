"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IntakeModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const brand_entity_1 = require("../../database/brand.entity");
const catalog_entity_1 = require("../../database/catalog.entity");
const intake_entity_1 = require("../../database/intake.entity");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const intake_controller_1 = require("./intake.controller");
const intake_service_1 = require("./intake.service");
let IntakeModule = class IntakeModule {
};
exports.IntakeModule = IntakeModule;
exports.IntakeModule = IntakeModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                intake_entity_1.IntakeSessionEntity,
                intake_entity_1.IntakeAnswerEntity,
                catalog_entity_1.QuestionSectionEntity,
                catalog_entity_1.QuestionEntity,
                brand_entity_1.BrandEntity,
                brand_entity_1.BrandMembershipEntity,
            ]),
        ],
        controllers: [intake_controller_1.IntakeController],
        providers: [intake_service_1.IntakeService, brand_access_guard_1.BrandAccessGuard],
    })
], IntakeModule);
//# sourceMappingURL=intake.module.js.map