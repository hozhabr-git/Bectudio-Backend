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
exports.AuthGuard = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const access_1 = require("../helper/access");
const token_service_1 = require("../helper/token.service");
const user_entity_1 = require("../database/user.entity");
const auth_decorators_1 = require("./auth.decorators");
let AuthGuard = class AuthGuard {
    reflector;
    tokens;
    config;
    users;
    constructor(reflector, tokens, config, users) {
        this.reflector = reflector;
        this.tokens = tokens;
        this.config = config;
        this.users = users;
    }
    async canActivate(context) {
        const targets = [context.getHandler(), context.getClass()];
        if (this.reflector.getAllAndOverride(auth_decorators_1.PUBLIC, targets))
            return true;
        const request = context.switchToHttp().getRequest();
        const match = /^Bearer ([^ ]+)$/i.exec(request.headers.authorization ?? '');
        if (!match)
            throw new common_1.UnauthorizedException('Authentication required');
        let claims;
        try {
            claims = await this.tokens.verify(match[1]);
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid or expired session');
        }
        // Reload the user so deleted accounts and changed roles take effect immediately.
        const user = await this.users
            .createQueryBuilder('user')
            .addSelect('user.tokenVersion')
            .where('user.id = :id', { id: claims.sub })
            .getOne();
        if (!user || user.tokenVersion !== claims.version)
            throw new common_1.UnauthorizedException('Session revoked');
        const superAdminEmail = this.config.get('SUPERADMIN_EMAIL');
        const superAdmin = (0, access_1.isSuperAdminEmail)(user.email, superAdminEmail);
        request.user = (0, user_entity_1.publicUser)(user, superAdminEmail);
        request.userId = user.id;
        request.role = user.role;
        request.globalRole = user.globalRole;
        request.superAdmin = superAdmin;
        if (this.reflector.getAllAndOverride(auth_decorators_1.SUPERADMIN_KEY, targets) && !superAdmin)
            throw new common_1.ForbiddenException('Insufficient permissions');
        if (superAdmin)
            return true;
        const roles = this.reflector.getAllAndOverride(auth_decorators_1.ROLE_KEY, targets);
        if (roles?.length && !roles.includes(user.role))
            throw new common_1.ForbiddenException('Insufficient permissions');
        const globalRoles = this.reflector.getAllAndOverride(auth_decorators_1.GLOBAL_ROLE_KEY, targets);
        if (globalRoles?.length && !globalRoles.includes(user.globalRole))
            throw new common_1.ForbiddenException('Insufficient permissions');
        return true;
    }
};
exports.AuthGuard = AuthGuard;
exports.AuthGuard = AuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __param(3, (0, typeorm_1.InjectRepository)(user_entity_1.UserEntity)),
    __metadata("design:paramtypes", [core_1.Reflector,
        token_service_1.TokenService,
        config_1.ConfigService,
        typeorm_2.Repository])
], AuthGuard);
//# sourceMappingURL=auth.guard.js.map