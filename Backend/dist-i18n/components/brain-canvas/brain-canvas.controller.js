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
exports.BrandBrainCanvasController = exports.AdminBrainCanvasController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/auth.decorators");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const brain_canvas_dto_1 = require("./brain-canvas.dto");
const brain_canvas_service_1 = require("./brain-canvas.service");
let AdminBrainCanvasController = class AdminBrainCanvasController {
    canvases;
    constructor(canvases) {
        this.canvases = canvases;
    }
    list() {
        return this.canvases.list();
    }
    create(actorId, dto) {
        return this.canvases.create(actorId, dto);
    }
    ensure(actorId, dto) {
        return this.canvases.ensure(actorId, dto);
    }
    previewZip(file) {
        return this.canvases.previewZip(file);
    }
    get(canvasId) {
        return this.canvases.get(canvasId);
    }
    update(canvasId, dto) {
        return this.canvases.updateCanvas(canvasId, dto);
    }
    remove(canvasId) {
        return this.canvases.removeCanvas(canvasId);
    }
    addFile(actorId, canvasId, partName, file) {
        if (!partName?.trim())
            throw new common_1.BadRequestException('Choose a canvas part.');
        return this.canvases.addFile(canvasId, actorId, partName, file);
    }
    updatePart(canvasId, partId, dto) {
        return this.canvases.updatePart(canvasId, partId, dto);
    }
    removePart(canvasId, partId) {
        return this.canvases.removePart(canvasId, partId);
    }
    updateFile(canvasId, fileId, dto) {
        return this.canvases.updateFile(canvasId, fileId, dto);
    }
    removeFile(canvasId, fileId) {
        return this.canvases.removeFile(canvasId, fileId);
    }
    acceptZip(actorId, canvasId, file, matches) {
        let dto;
        if (matches) {
            try {
                dto = { matches: JSON.parse(matches) };
            }
            catch {
                throw new common_1.BadRequestException('The zip match list could not be read.');
            }
        }
        return this.canvases.acceptZip(canvasId, actorId, file, dto);
    }
    assign(actorId, canvasId, dto) {
        return this.canvases.assignBrands(canvasId, actorId, dto);
    }
};
exports.AdminBrainCanvasController = AdminBrainCanvasController;
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, brain_canvas_dto_1.CreateBrainCanvasDto]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "create", null);
__decorate([
    (0, common_1.Post)('ensure'),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, brain_canvas_dto_1.EnsureBrainCanvasDto]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "ensure", null);
__decorate([
    (0, common_1.Post)('zip/preview'),
    (0, swagger_1.ApiConsumes)('multipart/form-data'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: 32 * 1024 * 1024 } })),
    __param(0, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "previewZip", null);
__decorate([
    (0, common_1.Get)(':canvasId'),
    __param(0, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "get", null);
__decorate([
    (0, common_1.Patch)(':canvasId'),
    __param(0, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, brain_canvas_dto_1.UpdateBrainCanvasDto]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':canvasId'),
    __param(0, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "remove", null);
__decorate([
    (0, common_1.Post)(':canvasId/files'),
    (0, swagger_1.ApiConsumes)('multipart/form-data'),
    (0, swagger_1.ApiBody)({
        schema: {
            type: 'object',
            properties: {
                partName: { type: 'string' },
                file: { type: 'string', format: 'binary' },
            },
        },
    }),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: 8 * 1024 * 1024 } })),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)('partName')),
    __param(3, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "addFile", null);
__decorate([
    (0, common_1.Patch)(':canvasId/parts/:partId'),
    __param(0, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('partId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, brain_canvas_dto_1.UpdateBrainCanvasPartDto]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "updatePart", null);
__decorate([
    (0, common_1.Delete)(':canvasId/parts/:partId'),
    __param(0, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('partId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "removePart", null);
__decorate([
    (0, common_1.Patch)(':canvasId/files/:fileId'),
    __param(0, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('fileId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, brain_canvas_dto_1.UpdateBrainCanvasFileDto]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "updateFile", null);
__decorate([
    (0, common_1.Delete)(':canvasId/files/:fileId'),
    __param(0, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('fileId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "removeFile", null);
__decorate([
    (0, common_1.Post)(':canvasId/zip'),
    (0, swagger_1.ApiConsumes)('multipart/form-data'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: 32 * 1024 * 1024 } })),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.UploadedFile)()),
    __param(3, (0, common_1.Body)('matches')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, String]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "acceptZip", null);
__decorate([
    (0, common_1.Post)(':canvasId/brands'),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, common_1.Param)('canvasId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, brain_canvas_dto_1.AssignBrainCanvasBrandsDto]),
    __metadata("design:returntype", void 0)
], AdminBrainCanvasController.prototype, "assign", null);
exports.AdminBrainCanvasController = AdminBrainCanvasController = __decorate([
    (0, swagger_1.ApiTags)('Admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, auth_decorators_1.SuperAdmin)(),
    (0, common_1.Controller)('admin/brain-canvases'),
    __metadata("design:paramtypes", [brain_canvas_service_1.BrainCanvasService])
], AdminBrainCanvasController);
let BrandBrainCanvasController = class BrandBrainCanvasController {
    canvases;
    constructor(canvases) {
        this.canvases = canvases;
    }
    canvas(brandId) {
        return this.canvases.getForBrand(brandId);
    }
    part(brandId, partId) {
        return this.canvases.getPartForBrand(brandId, partId);
    }
};
exports.BrandBrainCanvasController = BrandBrainCanvasController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BrandBrainCanvasController.prototype, "canvas", null);
__decorate([
    (0, common_1.Get)('parts/:partId'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Param)('partId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], BrandBrainCanvasController.prototype, "part", null);
exports.BrandBrainCanvasController = BrandBrainCanvasController = __decorate([
    (0, swagger_1.ApiTags)('Brain'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(brand_access_guard_1.BrandAccessGuard),
    (0, common_1.Controller)('brands/:brandId/brain/canvas'),
    __metadata("design:paramtypes", [brain_canvas_service_1.BrainCanvasService])
], BrandBrainCanvasController);
//# sourceMappingURL=brain-canvas.controller.js.map