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
exports.IntakeAnswerEntity = exports.IntakeSessionEntity = void 0;
const typeorm_1 = require("typeorm");
let IntakeSessionEntity = class IntakeSessionEntity {
    id;
    brandId;
    status;
    completionPercent;
    lockedAt;
    lockedBy;
    createdAt;
    updatedAt;
};
exports.IntakeSessionEntity = IntakeSessionEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], IntakeSessionEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], IntakeSessionEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, default: 'DRAFT' }),
    __metadata("design:type", String)
], IntakeSessionEntity.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'completion_percent', type: 'int', default: 0 }),
    __metadata("design:type", Number)
], IntakeSessionEntity.prototype, "completionPercent", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'locked_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Object)
], IntakeSessionEntity.prototype, "lockedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'locked_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], IntakeSessionEntity.prototype, "lockedBy", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], IntakeSessionEntity.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], IntakeSessionEntity.prototype, "updatedAt", void 0);
exports.IntakeSessionEntity = IntakeSessionEntity = __decorate([
    (0, typeorm_1.Entity)('intake_sessions')
], IntakeSessionEntity);
let IntakeAnswerEntity = class IntakeAnswerEntity {
    id;
    sessionId;
    questionId;
    value;
    updatedBy;
    createdAt;
    updatedAt;
};
exports.IntakeAnswerEntity = IntakeAnswerEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], IntakeAnswerEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'session_id', type: 'uuid' }),
    __metadata("design:type", String)
], IntakeAnswerEntity.prototype, "sessionId", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'question_id', type: 'uuid' }),
    __metadata("design:type", String)
], IntakeAnswerEntity.prototype, "questionId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'jsonb', nullable: true }),
    __metadata("design:type", Object)
], IntakeAnswerEntity.prototype, "value", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'updated_by', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], IntakeAnswerEntity.prototype, "updatedBy", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], IntakeAnswerEntity.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], IntakeAnswerEntity.prototype, "updatedAt", void 0);
exports.IntakeAnswerEntity = IntakeAnswerEntity = __decorate([
    (0, typeorm_1.Entity)('intake_answers'),
    (0, typeorm_1.Index)(['sessionId', 'questionId'], { unique: true })
], IntakeAnswerEntity);
//# sourceMappingURL=intake.entity.js.map