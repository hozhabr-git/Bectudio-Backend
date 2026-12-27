"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrainCanvasModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const brand_entity_1 = require("../../database/brand.entity");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const brain_canvas_entity_1 = require("../../database/brain-canvas.entity");
const brain_module_1 = require("../brain/brain.module");
const brain_canvas_controller_1 = require("./brain-canvas.controller");
const brain_canvas_service_1 = require("./brain-canvas.service");
let BrainCanvasModule = class BrainCanvasModule {
};
exports.BrainCanvasModule = BrainCanvasModule;
exports.BrainCanvasModule = BrainCanvasModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                brain_canvas_entity_1.BrainCanvasEntity,
                brain_canvas_entity_1.BrainCanvasPartEntity,
                brain_canvas_entity_1.BrainCanvasFileEntity,
                brain_canvas_entity_1.BrainCanvasBrandEntity,
                brain_canvas_entity_1.BrainCanvasSyncEntity,
                brand_entity_1.BrandEntity,
                brand_entity_1.BrandMembershipEntity,
            ]),
            brain_module_1.BrainModule,
        ],
        controllers: [brain_canvas_controller_1.AdminBrainCanvasController, brain_canvas_controller_1.BrandBrainCanvasController],
        providers: [brain_canvas_service_1.BrainCanvasService, brand_access_guard_1.BrandAccessGuard],
    })
], BrainCanvasModule);
//# sourceMappingURL=brain-canvas.module.js.map