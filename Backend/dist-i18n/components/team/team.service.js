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
exports.TeamService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const node_crypto_1 = require("node:crypto");
const typeorm_2 = require("typeorm");
const access_1 = require("../../helper/access");
const password_1 = require("../../helper/password");
const token_service_1 = require("../../helper/token.service");
const refresh_token_1 = require("../../helper/refresh-token");
const catalog_entity_1 = require("../../database/catalog.entity");
const brand_entity_1 = require("../../database/brand.entity");
const refresh_token_entity_1 = require("../../database/refresh-token.entity");
const team_entity_1 = require("../../database/team.entity");
const user_entity_1 = require("../../database/user.entity");
const activity_service_1 = require("../activity/activity.service");
const mail_service_1 = require("../mail/mail.service");
function tokenHash(token) {
    return (0, node_crypto_1.createHash)('sha256').update(token).digest('hex');
}
let TeamService = class TeamService {
    users;
    brands;
    memberships;
    assignments;
    invites;
    agents;
    refreshTokens;
    activity;
    mail;
    tokens;
    config;
    constructor(users, brands, memberships, assignments, invites, agents, refreshTokens, activity, mail, tokens, config) {
        this.users = users;
        this.brands = brands;
        this.memberships = memberships;
        this.assignments = assignments;
        this.invites = invites;
        this.agents = agents;
        this.refreshTokens = refreshTokens;
        this.activity = activity;
        this.mail = mail;
        this.tokens = tokens;
        this.config = config;
    }
    async list(brandId) {
        const brand = await this.requireBrand(brandId);
        const memberships = await this.memberships.find({ where: { brandId, status: 'ACTIVE' } });
        const memberIds = memberships.map((row) => row.userId);
        const users = memberIds.length ? await this.users.find({ where: { id: (0, typeorm_2.In)(memberIds) } }) : [];
        const assigned = memberIds.length ? await this.assignments.find({ where: { brandId, userId: (0, typeorm_2.In)(memberIds) } }) : [];
        const pending = await this.invites.find({ where: { brandId, status: 'PENDING' }, order: { createdAt: 'DESC' } });
        return {
            brand: { id: brand.id, name: brand.name },
            members: users.map((user) => ({
                userId: user.id,
                email: user.email,
                name: user.name,
                role: memberships.find((row) => row.userId === user.id)?.role ?? access_1.BRAND_MEMBER_ROLE,
                agentKeys: assigned.filter((row) => row.userId === user.id).map((row) => row.agentKey),
            })),
            invites: pending.map((invite) => ({
                id: invite.id,
                email: invite.email,
                name: invite.name,
                role: invite.role || access_1.BRAND_MEMBER_ROLE,
                agentKeys: invite.agentKeys,
                expiresAt: invite.expiresAt.toISOString(),
            })),
        };
    }
    async mine(userId, brandId, superAdmin) {
        if (superAdmin)
            return { unrestricted: true, agentKeys: [] };
        const membership = await this.memberships.findOne({ where: { brandId, userId, status: 'ACTIVE' } });
        if (!membership || (0, access_1.isBrandOwnerRole)(membership.role))
            return { unrestricted: true, agentKeys: [] };
        const assigned = await this.assignments.find({ where: { brandId, userId } });
        return { unrestricted: false, agentKeys: assigned.map((row) => row.agentKey) };
    }
    async createMember(actorId, brandId, dto, superAdmin) {
        const brand = await this.requireBrand(brandId);
        const role = this.roleFor(dto.role, dto.agentKeys, superAdmin);
        const agentKeys = (0, access_1.isBrandOwnerRole)(role) ? [] : await this.knownAgentKeys(dto.agentKeys);
        let user = await this.users.findOne({ where: { email: dto.email } });
        let created = false;
        if (!user) {
            user = await this.users.save(this.users.create({
                email: dto.email,
                name: dto.name,
                passwordHash: await (0, password_1.hashPassword)(dto.password),
                passwordAlgo: 'argon2',
                role: 'user',
                globalRole: 'registered_user',
            }));
            created = true;
        }
        await this.attachMember(brandId, user.id, actorId, agentKeys, role);
        await this.activity.record({
            event: 'team_member_created',
            area: 'team',
            userId: actorId,
            brandId: brand.id,
            brandName: brand.name,
            stepKey: 'account',
            stepLabel: created ? 'Created a team account' : 'Assigned a brand account',
            detail: { memberEmail: user.email, role, agents: agentKeys.join(',') },
        });
        return {
            userId: user.id,
            email: user.email,
            created,
            role,
            agentKeys,
            message: created
                ? `${user.email} can sign in with the password you set. No license key is required.`
                : `${user.email} already has an account. Their brand role was updated and their password was left unchanged.`,
        };
    }
    async updateMember(actorId, brandId, userId, dto) {
        const brand = await this.requireBrand(brandId);
        const membership = await this.requireSubUser(brandId, userId);
        const agentKeys = await this.knownAgentKeys(dto.agentKeys);
        if (!agentKeys.length)
            throw new common_1.BadRequestException('Choose at least one skill for a sub user.');
        await this.assignments.delete({ brandId, userId });
        await this.assignments.save(agentKeys.map((agentKey) => this.assignments.create({ brandId, userId, agentKey, assignedBy: actorId })));
        await this.activity.record({
            event: 'team_member_updated',
            area: 'team',
            userId: actorId,
            brandId: brand.id,
            brandName: brand.name,
            stepKey: 'agents',
            stepLabel: 'Updated member agents',
            detail: { memberUserId: userId, role: membership.role, agents: agentKeys.join(',') },
        });
        return this.list(brandId);
    }
    async removeMember(actorId, brandId, userId) {
        const brand = await this.requireBrand(brandId);
        const membership = await this.requireSubUser(brandId, userId);
        await this.assignments.delete({ brandId, userId });
        await this.memberships.delete({ id: membership.id });
        await this.activity.record({
            event: 'team_member_removed',
            area: 'team',
            userId: actorId,
            brandId: brand.id,
            brandName: brand.name,
            stepKey: 'remove',
            stepLabel: 'Removed a team member',
            detail: { memberUserId: userId },
        });
        return this.list(brandId);
    }
    async removeInvite(actorId, brandId, inviteId) {
        const brand = await this.requireBrand(brandId);
        const invite = await this.invites.findOne({ where: { id: inviteId, brandId, status: 'PENDING' } });
        if (!invite)
            throw new common_1.NotFoundException('Resource not found');
        invite.status = 'REVOKED';
        await this.invites.save(invite);
        await this.activity.record({
            event: 'team_invite_removed',
            area: 'team',
            userId: actorId,
            brandId: brand.id,
            brandName: brand.name,
            stepKey: 'invite',
            stepLabel: 'Removed a pending invite',
            detail: { memberEmail: invite.email },
        });
        return this.list(brandId);
    }
    async invite(actorId, brandId, dto, superAdmin) {
        const brand = await this.requireBrand(brandId);
        const role = this.roleFor(dto.role, dto.agentKeys, superAdmin);
        const agentKeys = (0, access_1.isBrandOwnerRole)(role) ? [] : await this.knownAgentKeys(dto.agentKeys);
        const token = (0, node_crypto_1.randomBytes)(32).toString('base64url');
        await this.invites.save(this.invites.create({
            brandId,
            email: dto.email,
            name: dto.name?.trim() || null,
            tokenHash: tokenHash(token),
            agentKeys,
            role,
            status: 'PENDING',
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            createdBy: actorId,
        }));
        const inviteUrl = `${this.config.getOrThrow('APP_BASE_URL').replace(/\/$/, '')}/join?token=${encodeURIComponent(token)}`;
        const sent = await this.mail.send({
            to: dto.email,
            subject: `Your ${brand.name} license link`,
            text: `This link is your license key for ${brand.name}. Open it, choose a password, and you will be signed in: ${inviteUrl}`,
            html: `<p>This link is your license key for <strong>${escapeHtml(brand.name)}</strong>.</p><p><a href="${inviteUrl}">Choose a password and sign in</a></p>`,
        });
        await this.activity.record({
            event: 'team_invite_sent',
            area: 'team',
            userId: actorId,
            brandId: brand.id,
            brandName: brand.name,
            stepKey: 'invite',
            stepLabel: sent.ok ? 'Emailed a license link' : 'Created a license link',
            detail: { memberEmail: dto.email, emailed: sent.ok },
            success: true,
        });
        return {
            inviteUrl,
            emailed: sent.ok,
            resendEmailId: sent.id,
            message: sent.ok
                ? `License link sent to ${dto.email}.`
                : `${sent.message} The license link is shown below.`,
        };
    }
    async preview(token) {
        const invite = await this.openInvite(token);
        const brand = await this.requireBrand(invite.brandId);
        const agents = invite.agentKeys.length
            ? await this.agents.find({ where: { key: (0, typeorm_2.In)(invite.agentKeys) } })
            : [];
        return {
            email: invite.email,
            name: invite.name,
            role: invite.role || access_1.BRAND_MEMBER_ROLE,
            brandName: brand.name,
            expiresAt: invite.expiresAt.toISOString(),
            agents: agents.map((agent) => ({ key: agent.key, name: agent.name })),
        };
    }
    async accept(dto) {
        const invite = await this.openInvite(dto.token);
        const brand = await this.requireBrand(invite.brandId);
        let user = await this.users
            .createQueryBuilder('user')
            .addSelect(['user.passwordHash', 'user.tokenVersion'])
            .where('user.email = :email', { email: invite.email })
            .getOne();
        const passwordHash = await (0, password_1.hashPassword)(dto.password);
        if (!user) {
            user = await this.users.save(this.users.create({
                email: invite.email,
                name: dto.name,
                passwordHash,
                passwordAlgo: 'argon2',
                role: 'user',
                globalRole: 'registered_user',
            }));
        }
        else {
            await this.users.update(user.id, { name: dto.name, passwordHash, passwordAlgo: 'argon2' });
            user.name = dto.name;
        }
        await this.attachMember(invite.brandId, user.id, invite.createdBy, invite.agentKeys, invite.role || access_1.BRAND_MEMBER_ROLE);
        await this.invites.update(invite.id, { status: 'ACCEPTED', acceptedBy: user.id });
        await this.activity.record({
            event: 'team_invite_accepted',
            area: 'login',
            userId: user.id,
            userEmail: user.email,
            brandId: brand.id,
            brandName: brand.name,
            stepKey: 'join',
            stepLabel: 'Joined from an invitation',
        });
        const refresh = (0, refresh_token_1.createRefreshToken)();
        const refreshExpiresIn = this.config.getOrThrow('REFRESH_TTL_SECONDS');
        await this.refreshTokens.save(this.refreshTokens.create({
            userId: user.id,
            tokenHash: refresh.hash,
            expiresAt: new Date(Date.now() + refreshExpiresIn * 1000),
        }));
        const sessionUser = await this.users
            .createQueryBuilder('user')
            .addSelect('user.tokenVersion')
            .where('user.id = :id', { id: user.id })
            .getOne();
        if (!sessionUser)
            throw new common_1.NotFoundException('Resource not found');
        return {
            accessToken: await this.tokens.sign(sessionUser.id, sessionUser.tokenVersion),
            refreshToken: refresh.raw,
            expiresIn: this.tokens.ttl,
            refreshExpiresIn,
            user: (0, user_entity_1.publicUser)(sessionUser, this.config.get('SUPERADMIN_EMAIL')),
        };
    }
    roleFor(role, agentKeys, superAdmin) {
        const next = role === access_1.BRAND_OWNER_ROLE ? access_1.BRAND_OWNER_ROLE : access_1.BRAND_MEMBER_ROLE;
        if (next === access_1.BRAND_OWNER_ROLE && !superAdmin)
            throw new common_1.ForbiddenException('Only an admin can assign a brand owner.');
        if (next === access_1.BRAND_MEMBER_ROLE && !(agentKeys ?? []).some((key) => key.trim()))
            throw new common_1.BadRequestException('Choose at least one skill for a sub user.');
        return next;
    }
    async attachMember(brandId, userId, actorId, agentKeys, role) {
        const memberships = await this.memberships.find({ where: { brandId } });
        const existing = memberships.find((row) => row.userId === userId && row.status === 'ACTIVE')
            ?? memberships.find((row) => row.userId === userId);
        if ((0, access_1.isBrandOwnerRole)(role)) {
            const otherOwner = memberships.find((row) => row.status === 'ACTIVE' && (0, access_1.isBrandOwnerRole)(row.role) && row.userId !== userId);
            if (otherOwner)
                throw new common_1.ConflictException('This brand already has an owner.');
        }
        else if (existing && (0, access_1.isBrandOwnerRole)(existing.role)) {
            throw new common_1.ConflictException('That account is already the brand owner.');
        }
        if (!existing) {
            await this.memberships.save(this.memberships.create({
                brandId,
                userId,
                role,
                status: 'ACTIVE',
                invitedBy: actorId,
            }));
        }
        else {
            existing.role = role;
            existing.status = 'ACTIVE';
            existing.invitedBy = actorId;
            await this.memberships.save(existing);
        }
        await this.assignments.delete({ brandId, userId });
        if (!(0, access_1.isBrandOwnerRole)(role) && agentKeys.length) {
            await this.assignments.save(agentKeys.map((agentKey) => this.assignments.create({ brandId, userId, agentKey, assignedBy: actorId })));
        }
    }
    async knownAgentKeys(keys) {
        const unique = [...new Set((keys ?? []).map((key) => key.trim()).filter(Boolean))];
        if (!unique.length)
            return [];
        const agents = await this.agents.find({ where: { key: (0, typeorm_2.In)(unique), isActive: true } });
        if (agents.length !== unique.length)
            throw new common_1.NotFoundException('One of the selected agents is not available.');
        return agents.map((agent) => agent.key);
    }
    async openInvite(token) {
        const invite = await this.invites.findOne({ where: { tokenHash: tokenHash(token), status: 'PENDING' } });
        if (!invite || invite.expiresAt.getTime() <= Date.now())
            throw new common_1.NotFoundException('This invitation is no longer available.');
        return invite;
    }
    async requireBrand(brandId) {
        const brand = await this.brands.findOne({ where: { id: brandId } });
        if (!brand)
            throw new common_1.NotFoundException('Resource not found');
        return brand;
    }
    async requireSubUser(brandId, userId) {
        const membership = await this.memberships.findOne({ where: { brandId, userId, status: 'ACTIVE' } });
        if (!membership)
            throw new common_1.NotFoundException('Resource not found');
        if ((0, access_1.isBrandOwnerRole)(membership.role))
            throw new common_1.ForbiddenException('The brand owner cannot be changed from this list.');
        return membership;
    }
};
exports.TeamService = TeamService;
exports.TeamService = TeamService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(user_entity_1.UserEntity)),
    __param(1, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandEntity)),
    __param(2, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandMembershipEntity)),
    __param(3, (0, typeorm_1.InjectRepository)(team_entity_1.BrandMemberAgentEntity)),
    __param(4, (0, typeorm_1.InjectRepository)(team_entity_1.TeamInviteEntity)),
    __param(5, (0, typeorm_1.InjectRepository)(catalog_entity_1.AgentEntity)),
    __param(6, (0, typeorm_1.InjectRepository)(refresh_token_entity_1.RefreshTokenEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        activity_service_1.ActivityService,
        mail_service_1.MailService,
        token_service_1.TokenService,
        config_1.ConfigService])
], TeamService);
function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}
//# sourceMappingURL=team.service.js.map