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
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrainCanvasSyncEntity = exports.BrainCanvasBrandEntity = exports.BrainCanvasFileEntity = exports.BrainCanvasPartEntity = exports.BrainCanvasEntity = void 0;
const typeorm_1 = require("typeorm");
let BrainCanvasEntity = class BrainCanvasEntity {
    id;
    name;
    createdBy;
    createdAt;
};
exports.BrainCanvasEntity = BrainCanvasEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrainCanvasEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 200 }),
    __metadata("design:type", String)
], BrainCanvasEntity.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], BrainCanvasEntity.prototype, "createdBy", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrainCanvasEntity.prototype, "createdAt", void 0);
exports.BrainCanvasEntity = BrainCanvasEntity = __decorate([
    (0, typeorm_1.Entity)('brain_canvases')
], BrainCanvasEntity);
let BrainCanvasPartEntity = class BrainCanvasPartEntity {
    id;
    canvasId;
    name;
    createdAt;
};
exports.BrainCanvasPartEntity = BrainCanvasPartEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrainCanvasPartEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'canvas_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrainCanvasPartEntity.prototype, "canvasId", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 120 }),
    __metadata("design:type", String)
], BrainCanvasPartEntity.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrainCanvasPartEntity.prototype, "createdAt", void 0);
exports.BrainCanvasPartEntity = BrainCanvasPartEntity = __decorate([
    (0, typeorm_1.Entity)('brain_canvas_parts'),
    (0, typeorm_1.Index)(['canvasId', 'name'], { unique: true })
], BrainCanvasPartEntity);
let BrainCanvasFileEntity = class BrainCanvasFileEntity {
    id;
    canvasId;
    partId;
    fileName;
    mimeType;
    byteSize;
    content;
    extractedText;
    createdAt;
};
exports.BrainCanvasFileEntity = BrainCanvasFileEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrainCanvasFileEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'canvas_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrainCanvasFileEntity.prototype, "canvasId", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'part_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrainCanvasFileEntity.prototype, "partId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'file_name', length: 255 }),
    __metadata("design:type", String)
], BrainCanvasFileEntity.prototype, "fileName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'mime_type', length: 120 }),
    __metadata("design:type", String)
], BrainCanvasFileEntity.prototype, "mimeType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'byte_size', type: 'int' }),
    __metadata("design:type", Number)
], BrainCanvasFileEntity.prototype, "byteSize", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'bytea' }),
    __metadata("design:type", Buffer)
], BrainCanvasFileEntity.prototype, "content", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'extracted_text', type: 'text', nullable: true }),
    __metadata("design:type", Object)
], BrainCanvasFileEntity.prototype, "extractedText", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrainCanvasFileEntity.prototype, "createdAt", void 0);
exports.BrainCanvasFileEntity = BrainCanvasFileEntity = __decorate([
    (0, typeorm_1.Entity)('brain_canvas_files')
], BrainCanvasFileEntity);
let BrainCanvasBrandEntity = class BrainCanvasBrandEntity {
    id;
    canvasId;
    brandId;
    createdAt;
};
exports.BrainCanvasBrandEntity = BrainCanvasBrandEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrainCanvasBrandEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'canvas_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrainCanvasBrandEntity.prototype, "canvasId", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrainCanvasBrandEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrainCanvasBrandEntity.prototype, "createdAt", void 0);
exports.BrainCanvasBrandEntity = BrainCanvasBrandEntity = __decorate([
    (0, typeorm_1.Entity)('brain_canvas_brands'),
    (0, typeorm_1.Index)(['canvasId', 'brandId'], { unique: true })
], BrainCanvasBrandEntity);
let BrainCanvasSyncEntity = class BrainCanvasSyncEntity {
    id;
    fileId;
    brandId;
    knowledgeFileId;
    createdAt;
};
exports.BrainCanvasSyncEntity = BrainCanvasSyncEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], BrainCanvasSyncEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'file_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrainCanvasSyncEntity.prototype, "fileId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], BrainCanvasSyncEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'knowledge_file_id', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], BrainCanvasSyncEntity.prototype, "knowledgeFileId", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], BrainCanvasSyncEntity.prototype, "createdAt", void 0);
exports.BrainCanvasSyncEntity = BrainCanvasSyncEntity = __decorate([
    (0, typeorm_1.Entity)('brain_canvas_syncs'),
    (0, typeorm_1.Index)(['fileId', 'brandId'], { unique: true })
], BrainCanvasSyncEntity);
//# sourceMappingURL=brain-canvas.entity.js.map