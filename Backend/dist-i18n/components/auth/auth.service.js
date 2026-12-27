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
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const node_crypto_1 = require("node:crypto");
const google_auth_library_1 = require("google-auth-library");
const user_entity_1 = require("../../database/user.entity");
const refresh_token_entity_1 = require("../../database/refresh-token.entity");
const brand_entity_1 = require("../../database/brand.entity");
const password_1 = require("../../helper/password");
const refresh_token_1 = require("../../helper/refresh-token");
const token_service_1 = require("../../helper/token.service");
const activity_service_1 = require("../activity/activity.service");
let AuthService = class AuthService {
    users;
    refreshTokens;
    memberships;
    brands;
    tokens;
    activity;
    config;
    dummyHash;
    googleClient = null;
    constructor(users, refreshTokens, memberships, brands, tokens, activity, config) {
        this.users = users;
        this.refreshTokens = refreshTokens;
        this.memberships = memberships;
        this.brands = brands;
        this.tokens = tokens;
        this.activity = activity;
        this.config = config;
    }
    async onModuleInit() {
        this.dummyHash = await (0, password_1.hashPassword)((0, node_crypto_1.randomBytes)(32).toString('hex'));
        const clientId = this.config.get('GOOGLE_CLIENT_ID')?.trim() ?? '';
        if (clientId && !clientId.includes('REPLACE_WITH_GOOGLE')) {
            this.googleClient = new google_auth_library_1.OAuth2Client(clientId);
        }
    }
    async register(dto) {
        const existing = await this.users.findOne({ where: { email: dto.email } });
        if (existing)
            throw new common_1.ConflictException('An account with this email already exists');
        const passwordHash = await (0, password_1.hashPassword)(dto.password);
        const created = await this.users.save(this.users.create({
            email: dto.email,
            name: dto.name,
            passwordHash,
            passwordAlgo: 'argon2',
            role: 'user',
            globalRole: 'registered_user',
        }));
        const user = await this.loadSessionUser(created.id);
        await this.recordAuth(user, 'user_registered', 'Account created');
        return this.issueSession(user);
    }
    async login(dto, meta) {
        const user = await this.users
            .createQueryBuilder('user')
            .addSelect(['user.passwordHash', 'user.passwordAlgo', 'user.tokenVersion'])
            .where('user.email = :email', { email: dto.email })
            .getOne();
        const valid = await (0, password_1.verifyPassword)(user?.passwordHash ?? this.dummyHash, dto.password);
        if (!user || !user.passwordHash || !valid) {
            await this.activity.record({
                event: 'user_login_failed',
                area: 'login',
                userEmail: dto.email,
                stepKey: 'login',
                stepLabel: 'Sign-in failed',
                success: false,
                detail: this.requestDetail(meta),
            });
            throw new common_1.UnauthorizedException('Invalid email or password');
        }
        if ((0, password_1.passwordAlgoFor)(user.passwordHash) === 'bcrypt') {
            user.passwordHash = await (0, password_1.hashPassword)(dto.password);
            user.passwordAlgo = 'argon2';
            await this.users.update(user.id, { passwordHash: user.passwordHash, passwordAlgo: 'argon2' });
        }
        await this.recordAuth(user, 'user_login', 'Signed in', meta);
        return this.issueSession(user);
    }
    async loginWithGoogle(dto) {
        if (!this.googleClient)
            throw new common_1.ServiceUnavailableException('Google sign-in is not configured');
        const clientId = this.config.getOrThrow('GOOGLE_CLIENT_ID').trim();
        let email;
        let name;
        let googleId;
        try {
            const ticket = await this.googleClient.verifyIdToken({
                idToken: dto.idToken,
                audience: clientId,
            });
            const payload = ticket.getPayload();
            if (!payload?.email || !payload.sub || !payload.email_verified)
                throw new common_1.UnauthorizedException('Invalid Google credential');
            email = payload.email.trim().toLowerCase();
            name = (payload.name || payload.email.split('@')[0]).slice(0, 100);
            googleId = payload.sub;
        }
        catch (error) {
            if (error instanceof common_1.UnauthorizedException)
                throw error;
            throw new common_1.UnauthorizedException('Invalid Google credential');
        }
        let user = await this.users
            .createQueryBuilder('user')
            .addSelect('user.tokenVersion')
            .where('user.googleId = :googleId OR user.email = :email', { googleId, email })
            .getOne();
        if (!user) {
            const created = await this.users.save(this.users.create({
                email,
                name,
                googleId,
                passwordHash: null,
                passwordAlgo: 'argon2',
                role: 'user',
                globalRole: 'registered_user',
            }));
            user = await this.loadSessionUser(created.id);
        }
        else if (!user.googleId) {
            await this.users.update({ id: user.id }, { googleId });
            user.googleId = googleId;
        }
        await this.recordAuth(user, 'user_login', 'Signed in with Google');
        return this.issueSession(user);
    }
    async refresh(dto) {
        const token = await this.refreshTokens.findOne({ where: { tokenHash: (0, refresh_token_1.hashRefreshToken)(dto.refreshToken) } });
        if (!token || token.revokedAt || token.expiresAt.getTime() <= Date.now())
            throw new common_1.UnauthorizedException('Invalid or expired refresh token');
        const user = await this.loadSessionUser(token.userId);
        await this.refreshTokens.update(token.id, { revokedAt: new Date() });
        return this.issueSession(user);
    }
    async logout(id, email) {
        await this.users.increment({ id }, 'tokenVersion', 1);
        await this.refreshTokens.update({ userId: id, revokedAt: (0, typeorm_2.IsNull)() }, { revokedAt: new Date() });
        await this.activity.record({
            event: 'user_logout',
            area: 'login',
            userId: id,
            userEmail: email,
            stepKey: 'logout',
            stepLabel: 'Signed out',
        });
        return { message: 'All sessions signed out' };
    }
    async loadSessionUser(id) {
        const user = await this.users
            .createQueryBuilder('user')
            .addSelect('user.tokenVersion')
            .where('user.id = :id', { id })
            .getOne();
        if (!user)
            throw new common_1.UnauthorizedException('Unable to create account');
        return user;
    }
    async issueSession(user) {
        const refresh = (0, refresh_token_1.createRefreshToken)();
        const refreshExpiresIn = this.config.getOrThrow('REFRESH_TTL_SECONDS');
        await this.refreshTokens.save(this.refreshTokens.create({
            userId: user.id,
            tokenHash: refresh.hash,
            expiresAt: new Date(Date.now() + refreshExpiresIn * 1000),
        }));
        return {
            accessToken: await this.tokens.sign(user.id, user.tokenVersion),
            refreshToken: refresh.raw,
            expiresIn: this.tokens.ttl,
            refreshExpiresIn,
            user: (0, user_entity_1.publicUser)(user, this.config.get('SUPERADMIN_EMAIL')),
        };
    }
    async recordAuth(user, event, stepLabel, meta) {
        const membership = await this.memberships.findOne({ where: { userId: user.id, status: 'ACTIVE' } });
        const brand = membership ? await this.brands.findOne({ where: { id: membership.brandId } }) : null;
        await this.activity.record({
            event,
            area: 'login',
            userId: user.id,
            userEmail: user.email,
            brandId: brand?.id,
            brandName: brand?.name,
            stepKey: 'login',
            stepLabel,
            detail: this.requestDetail(meta),
        });
    }
    requestDetail(meta) {
        return {
            ip: meta?.ip?.slice(0, 64) ?? null,
            userAgent: meta?.userAgent?.slice(0, 200) ?? null,
        };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(user_entity_1.UserEntity)),
    __param(1, (0, typeorm_1.InjectRepository)(refresh_token_entity_1.RefreshTokenEntity)),
    __param(2, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandMembershipEntity)),
    __param(3, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        token_service_1.TokenService,
        activity_service_1.ActivityService,
        config_1.ConfigService])
], AuthService);
//# sourceMappingURL=auth.service.js.map