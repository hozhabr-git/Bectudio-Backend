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
exports.AcceptBrainCanvasZipDto = exports.ZipMatchItemDto = exports.AssignBrainCanvasBrandsDto = exports.UpdateBrainCanvasFileDto = exports.UpdateBrainCanvasPartDto = exports.UpdateBrainCanvasDto = exports.EnsureBrainCanvasDto = exports.CreateBrainCanvasDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const swagger_1 = require("@nestjs/swagger");
const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);
class CreateBrainCanvasDto {
    name;
}
exports.CreateBrainCanvasDto = CreateBrainCanvasDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], CreateBrainCanvasDto.prototype, "name", void 0);
class EnsureBrainCanvasDto extends CreateBrainCanvasDto {
}
exports.EnsureBrainCanvasDto = EnsureBrainCanvasDto;
class UpdateBrainCanvasDto {
    name;
}
exports.UpdateBrainCanvasDto = UpdateBrainCanvasDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], UpdateBrainCanvasDto.prototype, "name", void 0);
class UpdateBrainCanvasPartDto {
    name;
}
exports.UpdateBrainCanvasPartDto = UpdateBrainCanvasPartDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], UpdateBrainCanvasPartDto.prototype, "name", void 0);
class UpdateBrainCanvasFileDto {
    fileName;
    partName;
}
exports.UpdateBrainCanvasFileDto = UpdateBrainCanvasFileDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(255),
    __metadata("design:type", String)
], UpdateBrainCanvasFileDto.prototype, "fileName", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], UpdateBrainCanvasFileDto.prototype, "partName", void 0);
class AssignBrainCanvasBrandsDto {
    brandIds;
}
exports.AssignBrainCanvasBrandsDto = AssignBrainCanvasBrandsDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [String] }),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.IsUUID)('4', { each: true }),
    __metadata("design:type", Array)
], AssignBrainCanvasBrandsDto.prototype, "brandIds", void 0);
class ZipMatchItemDto {
    path;
    fileName;
    partName;
}
exports.ZipMatchItemDto = ZipMatchItemDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], ZipMatchItemDto.prototype, "path", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(255),
    __metadata("design:type", String)
], ZipMatchItemDto.prototype, "fileName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], ZipMatchItemDto.prototype, "partName", void 0);
class AcceptBrainCanvasZipDto {
    matches;
}
exports.AcceptBrainCanvasZipDto = AcceptBrainCanvasZipDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [ZipMatchItemDto] }),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ZipMatchItemDto),
    __metadata("design:type", Array)
], AcceptBrainCanvasZipDto.prototype, "matches", void 0);
//# sourceMappingURL=brain-canvas.dto.js.map