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
exports.ActivityEventEntity = void 0;
const typeorm_1 = require("typeorm");
let ActivityEventEntity = class ActivityEventEntity {
    id;
    createdAt;
    event;
    area;
    userId;
    userEmail;
    brandId;
    brandName;
    stepKey;
    stepLabel;
    detail;
    success;
};
exports.ActivityEventEntity = ActivityEventEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ActivityEventEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ActivityEventEntity.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ length: 80 }),
    __metadata("design:type", String)
], ActivityEventEntity.prototype, "event", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ length: 40 }),
    __metadata("design:type", String)
], ActivityEventEntity.prototype, "area", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], ActivityEventEntity.prototype, "userId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_email', type: 'varchar', length: 254, nullable: true }),
    __metadata("design:type", Object)
], ActivityEventEntity.prototype, "userEmail", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid', nullable: true }),
    __metadata("design:type", Object)
], ActivityEventEntity.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand_name', type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], ActivityEventEntity.prototype, "brandName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'step_key', type: 'varchar', length: 120, nullable: true }),
    __metadata("design:type", Object)
], ActivityEventEntity.prototype, "stepKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'step_label', type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], ActivityEventEntity.prototype, "stepLabel", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'jsonb', default: () => "'{}'" }),
    __metadata("design:type", Object)
], ActivityEventEntity.prototype, "detail", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], ActivityEventEntity.prototype, "success", void 0);
exports.ActivityEventEntity = ActivityEventEntity = __decorate([
    (0, typeorm_1.Entity)('activity_events')
], ActivityEventEntity);
//# sourceMappingURL=activity-log.entity.js.map