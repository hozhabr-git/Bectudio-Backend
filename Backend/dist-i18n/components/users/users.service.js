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
exports.UsersService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const user_entity_1 = require("../../database/user.entity");
const response_1 = require("../../common/response");
let UsersService = class UsersService {
    users;
    config;
    constructor(users, config) {
        this.users = users;
        this.config = config;
    }
    async list(query) {
        const builder = this.users.createQueryBuilder('user');
        // Example: GET /api/v1/users?search=alex&role=user&sortBy=name&sortOrder=ASC&page=1&limit=10
        // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
        if (query.search)
            builder.andWhere('(user.name ILIKE :search OR user.email ILIKE :search)', {
                search: `%${query.search.replace(/[\\%_]/g, '\\$&')}%`,
            });
        if (query.role)
            builder.andWhere('user.role = :role', { role: query.role });
        // Extend this allowlist and the DTO together; never interpolate raw query keys.
        const columns = { name: 'user.name', email: 'user.email', createdAt: 'user.createdAt' };
        builder.orderBy(columns[query.sortBy], query.sortOrder).addOrderBy('user.id', 'ASC');
        const [users, total] = await builder
            .skip((query.page - 1) * query.limit)
            .take(query.limit)
            .getManyAndCount();
        const superAdminEmail = this.config.get('SUPERADMIN_EMAIL');
        return new response_1.PageResult(users.map((user) => (0, user_entity_1.publicUser)(user, superAdminEmail)), (0, response_1.paginationMeta)(query.page, query.limit, total));
    }
};
exports.UsersService = UsersService;
exports.UsersService = UsersService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(user_entity_1.UserEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        config_1.ConfigService])
], UsersService);
//# sourceMappingURL=users.service.js.map