import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { In, Repository } from 'typeorm';
import { BRAND_MEMBER_ROLE, BRAND_OWNER_ROLE, isBrandOwnerRole } from '../../helper/access';
import { hashPassword } from '../../helper/password';
import { TokenService } from '../../helper/token.service';
import { createRefreshToken, hashRefreshToken } from '../../helper/refresh-token';
import { AgentEntity } from '../../database/catalog.entity';
import { BrandEntity, BrandMembershipEntity } from '../../database/brand.entity';
import { RefreshTokenEntity } from '../../database/refresh-token.entity';
import { BrandMemberAgentEntity, TeamInviteEntity } from '../../database/team.entity';
import { UserEntity, publicUser } from '../../database/user.entity';
import { ActivityService } from '../activity/activity.service';
import { MailService } from '../mail/mail.service';
import { AcceptInviteDto, CreateTeamMemberDto, InviteTeamMemberDto, UpdateTeamMemberDto } from './team.dto';

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class TeamService {
  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(BrandEntity) private readonly brands: Repository<BrandEntity>,
    @InjectRepository(BrandMembershipEntity) private readonly memberships: Repository<BrandMembershipEntity>,
    @InjectRepository(BrandMemberAgentEntity) private readonly assignments: Repository<BrandMemberAgentEntity>,
    @InjectRepository(TeamInviteEntity) private readonly invites: Repository<TeamInviteEntity>,
    @InjectRepository(AgentEntity) private readonly agents: Repository<AgentEntity>,
    @InjectRepository(RefreshTokenEntity) private readonly refreshTokens: Repository<RefreshTokenEntity>,
    private readonly activity: ActivityService,
    private readonly mail: MailService,
    private readonly tokens: TokenService,
    private readonly config: ConfigService,
  ) {}

  async list(brandId: string) {
    const brand = await this.requireBrand(brandId);
    const memberships = await this.memberships.find({ where: { brandId, status: 'ACTIVE' } });
    const memberIds = memberships.map((row) => row.userId);
    const users = memberIds.length ? await this.users.find({ where: { id: In(memberIds) } }) : [];
    const assigned = memberIds.length ? await this.assignments.find({ where: { brandId, userId: In(memberIds) } }) : [];
    const pending = await this.invites.find({ where: { brandId, status: 'PENDING' }, order: { createdAt: 'DESC' } });
    return {
      brand: { id: brand.id, name: brand.name },
      members: users.map((user) => ({
        userId: user.id,
        email: user.email,
        name: user.name,
        role: memberships.find((row) => row.userId === user.id)?.role ?? BRAND_MEMBER_ROLE,
        agentKeys: assigned.filter((row) => row.userId === user.id).map((row) => row.agentKey),
      })),
      invites: pending.map((invite) => ({
        id: invite.id,
        email: invite.email,
        name: invite.name,
        role: invite.role || BRAND_MEMBER_ROLE,
        agentKeys: invite.agentKeys,
        expiresAt: invite.expiresAt.toISOString(),
      })),
    };
  }

  async mine(userId: string, brandId: string, superAdmin: boolean) {
    if (superAdmin) return { unrestricted: true, agentKeys: [] as string[] };
    const membership = await this.memberships.findOne({ where: { brandId, userId, status: 'ACTIVE' } });
    if (!membership || isBrandOwnerRole(membership.role)) return { unrestricted: true, agentKeys: [] as string[] };
    const assigned = await this.assignments.find({ where: { brandId, userId } });
    return { unrestricted: false, agentKeys: assigned.map((row) => row.agentKey) };
  }

  async createMember(actorId: string, brandId: string, dto: CreateTeamMemberDto, superAdmin: boolean) {
    const brand = await this.requireBrand(brandId);
    const role = this.roleFor(dto.role, dto.agentKeys, superAdmin);
    const agentKeys = isBrandOwnerRole(role) ? [] : await this.knownAgentKeys(dto.agentKeys);
    let user = await this.users.findOne({ where: { email: dto.email } });
    let created = false;
    if (!user) {
      user = await this.users.save(
        this.users.create({
          email: dto.email,
          name: dto.name,
          passwordHash: await hashPassword(dto.password),
          passwordAlgo: 'argon2',
          role: 'user',
          globalRole: 'registered_user',
        }),
      );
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

  async updateMember(actorId: string, brandId: string, userId: string, dto: UpdateTeamMemberDto) {
    const brand = await this.requireBrand(brandId);
    const membership = await this.requireSubUser(brandId, userId);
    const agentKeys = await this.knownAgentKeys(dto.agentKeys);
    if (!agentKeys.length) throw new BadRequestException('Choose at least one skill for a sub user.');
    await this.assignments.delete({ brandId, userId });
    await this.assignments.save(
      agentKeys.map((agentKey) => this.assignments.create({ brandId, userId, agentKey, assignedBy: actorId })),
    );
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

  async removeMember(actorId: string, brandId: string, userId: string) {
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

  async removeInvite(actorId: string, brandId: string, inviteId: string) {
    const brand = await this.requireBrand(brandId);
    const invite = await this.invites.findOne({ where: { id: inviteId, brandId, status: 'PENDING' } });
    if (!invite) throw new NotFoundException('Resource not found');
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

  async invite(actorId: string, brandId: string, dto: InviteTeamMemberDto, superAdmin: boolean) {
    const brand = await this.requireBrand(brandId);
    const role = this.roleFor(dto.role, dto.agentKeys, superAdmin);
    const agentKeys = isBrandOwnerRole(role) ? [] : await this.knownAgentKeys(dto.agentKeys);
    const token = randomBytes(32).toString('base64url');
    await this.invites.save(
      this.invites.create({
        brandId,
        email: dto.email,
        name: dto.name?.trim() || null,
        tokenHash: tokenHash(token),
        agentKeys,
        role,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdBy: actorId,
      }),
    );
    const inviteUrl = `${this.config.getOrThrow<string>('APP_BASE_URL').replace(/\/$/, '')}/join?token=${encodeURIComponent(token)}`;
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

  async preview(token: string) {
    const invite = await this.openInvite(token);
    const brand = await this.requireBrand(invite.brandId);
    const agents = invite.agentKeys.length
      ? await this.agents.find({ where: { key: In(invite.agentKeys) } })
      : [];
    return {
      email: invite.email,
      name: invite.name,
      role: invite.role || BRAND_MEMBER_ROLE,
      brandName: brand.name,
      expiresAt: invite.expiresAt.toISOString(),
      agents: agents.map((agent) => ({ key: agent.key, name: agent.name })),
    };
  }

  async accept(dto: AcceptInviteDto) {
    const invite = await this.openInvite(dto.token);
    const brand = await this.requireBrand(invite.brandId);
    let user = await this.users
      .createQueryBuilder('user')
      .addSelect(['user.passwordHash', 'user.tokenVersion'])
      .where('user.email = :email', { email: invite.email })
      .getOne();
    const passwordHash = await hashPassword(dto.password);
    if (!user) {
      user = await this.users.save(
        this.users.create({
          email: invite.email,
          name: dto.name,
          passwordHash,
          passwordAlgo: 'argon2',
          role: 'user',
          globalRole: 'registered_user',
        }),
      );
    } else {
      await this.users.update(user.id, { name: dto.name, passwordHash, passwordAlgo: 'argon2' });
      user.name = dto.name;
    }
    await this.attachMember(invite.brandId, user.id, invite.createdBy, invite.agentKeys, invite.role || BRAND_MEMBER_ROLE);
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
    const refresh = createRefreshToken();
    const refreshExpiresIn = this.config.getOrThrow<number>('REFRESH_TTL_SECONDS');
    await this.refreshTokens.save(
      this.refreshTokens.create({
        userId: user.id,
        tokenHash: refresh.hash,
        expiresAt: new Date(Date.now() + refreshExpiresIn * 1000),
      }),
    );
    const sessionUser = await this.users
      .createQueryBuilder('user')
      .addSelect('user.tokenVersion')
      .where('user.id = :id', { id: user.id })
      .getOne();
    if (!sessionUser) throw new NotFoundException('Resource not found');
    return {
      accessToken: await this.tokens.sign(sessionUser.id, sessionUser.tokenVersion),
      refreshToken: refresh.raw,
      expiresIn: this.tokens.ttl,
      refreshExpiresIn,
      user: publicUser(sessionUser, this.config.get<string>('SUPERADMIN_EMAIL')),
    };
  }

  private roleFor(role: string | undefined, agentKeys: string[] | undefined, superAdmin: boolean) {
    const next = role === BRAND_OWNER_ROLE ? BRAND_OWNER_ROLE : BRAND_MEMBER_ROLE;
    if (next === BRAND_OWNER_ROLE && !superAdmin)
      throw new ForbiddenException('Only an admin can assign a brand owner.');
    if (next === BRAND_MEMBER_ROLE && !(agentKeys ?? []).some((key) => key.trim()))
      throw new BadRequestException('Choose at least one skill for a sub user.');
    return next;
  }

  private async attachMember(
    brandId: string,
    userId: string,
    actorId: string | null,
    agentKeys: string[],
    role: string,
  ) {
    const memberships = await this.memberships.find({ where: { brandId } });
    const existing = memberships.find((row) => row.userId === userId && row.status === 'ACTIVE')
      ?? memberships.find((row) => row.userId === userId);
    if (isBrandOwnerRole(role)) {
      const otherOwner = memberships.find(
        (row) => row.status === 'ACTIVE' && isBrandOwnerRole(row.role) && row.userId !== userId,
      );
      if (otherOwner) throw new ConflictException('This brand already has an owner.');
    } else if (existing && isBrandOwnerRole(existing.role)) {
      throw new ConflictException('That account is already the brand owner.');
    }
    if (!existing) {
      await this.memberships.save(
        this.memberships.create({
          brandId,
          userId,
          role,
          status: 'ACTIVE',
          invitedBy: actorId,
        }),
      );
    } else {
      existing.role = role;
      existing.status = 'ACTIVE';
      existing.invitedBy = actorId;
      await this.memberships.save(existing);
    }
    await this.assignments.delete({ brandId, userId });
    if (!isBrandOwnerRole(role) && agentKeys.length) {
      await this.assignments.save(
        agentKeys.map((agentKey) => this.assignments.create({ brandId, userId, agentKey, assignedBy: actorId })),
      );
    }
  }

  private async knownAgentKeys(keys: string[] | undefined) {
    const unique = [...new Set((keys ?? []).map((key) => key.trim()).filter(Boolean))];
    if (!unique.length) return [];
    const agents = await this.agents.find({ where: { key: In(unique), isActive: true } });
    if (agents.length !== unique.length) throw new NotFoundException('One of the selected agents is not available.');
    return agents.map((agent) => agent.key);
  }

  private async openInvite(token: string) {
    const invite = await this.invites.findOne({ where: { tokenHash: tokenHash(token), status: 'PENDING' } });
    if (!invite || invite.expiresAt.getTime() <= Date.now()) throw new NotFoundException('This invitation is no longer available.');
    return invite;
  }

  private async requireBrand(brandId: string) {
    const brand = await this.brands.findOne({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Resource not found');
    return brand;
  }

  private async requireSubUser(brandId: string, userId: string) {
    const membership = await this.memberships.findOne({ where: { brandId, userId, status: 'ACTIVE' } });
    if (!membership) throw new NotFoundException('Resource not found');
    if (isBrandOwnerRole(membership.role))
      throw new ForbiddenException('The brand owner cannot be changed from this list.');
    return membership;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}
