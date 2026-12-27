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
exports.UserEntity = void 0;
exports.publicUser = publicUser;
const typeorm_1 = require("typeorm");
const access_1 = require("../helper/access");
let UserEntity = class UserEntity {
    id;
    email;
    name;
    passwordHash;
    passwordAlgo;
    googleId;
    authUserId;
    role;
    globalRole;
    tokenVersion;
    createdAt;
};
exports.UserEntity = UserEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], UserEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ unique: true, length: 254 }),
    __metadata("design:type", String)
], UserEntity.prototype, "email", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 100 }),
    __metadata("design:type", String)
], UserEntity.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ select: false, nullable: true, type: 'varchar' }),
    __metadata("design:type", Object)
], UserEntity.prototype, "passwordHash", void 0);
__decorate([
    (0, typeorm_1.Column)({ select: false, type: 'varchar', length: 16, default: 'argon2' }),
    __metadata("design:type", String)
], UserEntity.prototype, "passwordAlgo", void 0);
__decorate([
    (0, typeorm_1.Column)({ unique: true, nullable: true, type: 'varchar', length: 64 }),
    __metadata("design:type", Object)
], UserEntity.prototype, "googleId", void 0);
__decorate([
    (0, typeorm_1.Column)({ unique: true, nullable: true, type: 'uuid' }),
    __metadata("design:type", Object)
], UserEntity.prototype, "authUserId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'enum', enum: ['admin', 'user'], default: 'user' }),
    __metadata("design:type", String)
], UserEntity.prototype, "role", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: ['registered_user', 'platform_owner', 'supervisor', 'internal_specialist'],
        default: 'registered_user',
    }),
    __metadata("design:type", String)
], UserEntity.prototype, "globalRole", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: 0, select: false }),
    __metadata("design:type", Number)
], UserEntity.prototype, "tokenVersion", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ type: 'timestamptz' }),
    __metadata("design:type", Date)
], UserEntity.prototype, "createdAt", void 0);
exports.UserEntity = UserEntity = __decorate([
    (0, typeorm_1.Entity)('users')
], UserEntity);
function publicUser(user, superAdminEmail) {
    return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        globalRole: user.globalRole,
        superAdmin: (0, access_1.isSuperAdminEmail)(user.email, superAdminEmail),
        createdAt: user.createdAt.toISOString(),
    };
}
//# sourceMappingURL=user.entity.js.map