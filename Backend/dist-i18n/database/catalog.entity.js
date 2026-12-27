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
exports.QuestionEntity = exports.QuestionSectionEntity = exports.AgentEntity = void 0;
const typeorm_1 = require("typeorm");
let AgentEntity = class AgentEntity {
    id;
    key;
    name;
    description;
    requiredModules;
    isActive;
    createdAt;
};
exports.AgentEntity = AgentEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], AgentEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ unique: true, length: 80 }),
    __metadata("design:type", String)
], AgentEntity.prototype, "key", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 200 }),
    __metadata("design:type", String)
], AgentEntity.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], AgentEntity.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'required_modules', type: 'jsonb', default: () => "'[]'" }),
    __metadata("design:type", Array)
], AgentEntity.prototype, "requiredModules", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_active', default: true }),
    __metadata("design:type", Boolean)
], AgentEntity.prototype, "isActive", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], AgentEntity.prototype, "createdAt", void 0);
exports.AgentEntity = AgentEntity = __decorate([
    (0, typeorm_1.Entity)('agents')
], AgentEntity);
let QuestionSectionEntity = class QuestionSectionEntity {
    id;
    key;
    title;
    description;
    orderIndex;
    isRequired;
    createdAt;
};
exports.QuestionSectionEntity = QuestionSectionEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], QuestionSectionEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ unique: true, length: 80 }),
    __metadata("design:type", String)
], QuestionSectionEntity.prototype, "key", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 200 }),
    __metadata("design:type", String)
], QuestionSectionEntity.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], QuestionSectionEntity.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'order_index', type: 'int' }),
    __metadata("design:type", Number)
], QuestionSectionEntity.prototype, "orderIndex", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_required', default: true }),
    __metadata("design:type", Boolean)
], QuestionSectionEntity.prototype, "isRequired", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuestionSectionEntity.prototype, "createdAt", void 0);
exports.QuestionSectionEntity = QuestionSectionEntity = __decorate([
    (0, typeorm_1.Entity)('question_sections')
], QuestionSectionEntity);
let QuestionEntity = class QuestionEntity {
    id;
    sectionId;
    key;
    questionText;
    helpText;
    inputType;
    isRequired;
    orderIndex;
    validationSchema;
    createdAt;
};
exports.QuestionEntity = QuestionEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], QuestionEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Index)(),
    (0, typeorm_1.Column)({ name: 'section_id', type: 'uuid' }),
    __metadata("design:type", String)
], QuestionEntity.prototype, "sectionId", void 0);
__decorate([
    (0, typeorm_1.Column)({ unique: true, length: 120 }),
    __metadata("design:type", String)
], QuestionEntity.prototype, "key", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'question_text', type: 'text' }),
    __metadata("design:type", String)
], QuestionEntity.prototype, "questionText", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'help_text', type: 'text', nullable: true }),
    __metadata("design:type", Object)
], QuestionEntity.prototype, "helpText", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'input_type', type: 'varchar', length: 40 }),
    __metadata("design:type", String)
], QuestionEntity.prototype, "inputType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_required', default: true }),
    __metadata("design:type", Boolean)
], QuestionEntity.prototype, "isRequired", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'order_index', type: 'int' }),
    __metadata("design:type", Number)
], QuestionEntity.prototype, "orderIndex", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'validation_schema', type: 'jsonb', nullable: true }),
    __metadata("design:type", Object)
], QuestionEntity.prototype, "validationSchema", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuestionEntity.prototype, "createdAt", void 0);
exports.QuestionEntity = QuestionEntity = __decorate([
    (0, typeorm_1.Entity)('questions')
], QuestionEntity);
//# sourceMappingURL=catalog.entity.js.map