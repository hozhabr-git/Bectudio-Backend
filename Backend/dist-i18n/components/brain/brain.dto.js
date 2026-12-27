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
exports.SetUserAgentAccessDto = exports.AskBrainDto = exports.CreateBrainSourceDto = exports.BrainSourceQueryDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const swagger_1 = require("@nestjs/swagger");
const list_query_dto_1 = require("../../common/list-query.dto");
const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);
class BrainSourceQueryDto extends list_query_dto_1.ListQueryDto {
    search;
    sortBy = 'createdAt';
}
exports.BrainSourceQueryDto = BrainSourceQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    (0, class_transformer_1.Transform)(trim),
    __metadata("design:type", String)
], BrainSourceQueryDto.prototype, "search", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: ['title', 'createdAt', 'ragStatus'], default: 'createdAt' }),
    (0, class_validator_1.IsIn)(['title', 'createdAt', 'ragStatus']),
    __metadata("design:type", String)
], BrainSourceQueryDto.prototype, "sortBy", void 0);
class CreateBrainSourceDto {
    title;
    text;
}
exports.CreateBrainSourceDto = CreateBrainSourceDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], CreateBrainSourceDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(6000),
    __metadata("design:type", String)
], CreateBrainSourceDto.prototype, "text", void 0);
class AskBrainDto {
    question;
}
exports.AskBrainDto = AskBrainDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], AskBrainDto.prototype, "question", void 0);
class SetUserAgentAccessDto {
    userId;
    agentId;
    agentKey;
    isEnabled;
}
exports.SetUserAgentAccessDto = SetUserAgentAccessDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsUUID)('4'),
    __metadata("design:type", String)
], SetUserAgentAccessDto.prototype, "userId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsUUID)('4'),
    __metadata("design:type", String)
], SetUserAgentAccessDto.prototype, "agentId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], SetUserAgentAccessDto.prototype, "agentKey", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], SetUserAgentAccessDto.prototype, "isEnabled", void 0);
//# sourceMappingURL=brain.dto.js.map