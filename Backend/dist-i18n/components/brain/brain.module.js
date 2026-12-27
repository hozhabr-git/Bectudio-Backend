"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrainModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const brand_entity_1 = require("../../database/brand.entity");
const catalog_entity_1 = require("../../database/catalog.entity");
const knowledge_entity_1 = require("../../database/knowledge.entity");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const brain_controller_1 = require("./brain.controller");
const brain_service_1 = require("./brain.service");
let BrainModule = class BrainModule {
};
exports.BrainModule = BrainModule;
exports.BrainModule = BrainModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                knowledge_entity_1.KnowledgeBaseEntity,
                knowledge_entity_1.KnowledgeFileEntity,
                catalog_entity_1.AgentEntity,
                knowledge_entity_1.AgentEntitlementEntity,
                knowledge_entity_1.AgentRunEntity,
                knowledge_entity_1.UserAgentOverrideEntity,
                brand_entity_1.BrandEntity,
                brand_entity_1.BrandMembershipEntity,
            ]),
        ],
        controllers: [
            brain_controller_1.AdminBrainController,
            brain_controller_1.AdminAgentAccessController,
            brain_controller_1.BrainController,
            brain_controller_1.CatalogController,
            brain_controller_1.BrandCatalogController,
        ],
        providers: [brain_service_1.BrainService, brand_access_guard_1.BrandAccessGuard],
        exports: [brain_service_1.BrainService],
    })
], BrainModule);
//# sourceMappingURL=brain.module.js.map