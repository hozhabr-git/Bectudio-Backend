import { assertLegacyAccountActive } from '../../helper/legacy-auth';
import {
  ConflictException,
  Injectable,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { UserEntity, publicUser } from '../../database/user.entity';
import { RefreshTokenEntity } from '../../database/refresh-token.entity';
import { BrandEntity, BrandMembershipEntity } from '../../database/brand.entity';
import { hashPassword, passwordAlgoFor, verifyPassword } from '../../helper/password';
import { createRefreshToken, hashRefreshToken } from '../../helper/refresh-token';
import { TokenService } from '../../helper/token.service';
import { ActivityService } from '../activity/activity.service';
import { GoogleLoginDto, LoginDto, RefreshDto, RegisterDto } from './auth.dto';

type RequestMeta = { ip?: string; userAgent?: string };

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash!: string;
  private googleClient: OAuth2Client | null = null;

  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(RefreshTokenEntity) private readonly refreshTokens: Repository<RefreshTokenEntity>,
    @InjectRepository(BrandMembershipEntity) private readonly memberships: Repository<BrandMembershipEntity>,
    @InjectRepository(BrandEntity) private readonly brands: Repository<BrandEntity>,
    private readonly tokens: TokenService,
    private readonly activity: ActivityService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    this.dummyHash = await hashPassword(randomBytes(32).toString('hex'));
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')?.trim() ?? '';
    if (clientId && !clientId.includes('REPLACE_WITH_GOOGLE')) {
      this.googleClient = new OAuth2Client(clientId);
    }
  }

  async register(dto: RegisterDto) {
    const existing = await this.users.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('An account with this email already exists');
    const passwordHash = await hashPassword(dto.password);
    const created = await this.users.save(
      this.users.create({
        email: dto.email,
        name: dto.name,
        passwordHash,
        passwordAlgo: 'argon2',
        role: 'user',
        globalRole: 'registered_user',
      }),
    );
    const user = await this.loadSessionUser(created.id);
    await this.recordAuth(user, 'user_registered', 'Account created');
    return this.issueSession(user);
  }

  async login(dto: LoginDto, meta?: RequestMeta) {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect(['user.passwordHash', 'user.passwordAlgo', 'user.tokenVersion'])
      .where('user.email = :email', { email: dto.email })
      .getOne();
    const valid = await verifyPassword(user?.passwordHash ?? this.dummyHash, dto.password);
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
      throw new UnauthorizedException('Invalid email or password');
    }
    if (passwordAlgoFor(user.passwordHash) === 'bcrypt') {
      user.passwordHash = await hashPassword(dto.password);
      user.passwordAlgo = 'argon2';
      await this.users.update(user.id, { passwordHash: user.passwordHash, passwordAlgo: 'argon2' });
    }
    await this.recordAuth(user, 'user_login', 'Signed in', meta);
    return this.issueSession(user);
  }

  async loginWithGoogle(dto: GoogleLoginDto) {
    if (!this.googleClient) throw new ServiceUnavailableException('Google sign-in is not configured');
    const clientId = this.config.getOrThrow<string>('GOOGLE_CLIENT_ID').trim();
    let email: string;
    let name: string;
    let googleId: string;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: dto.idToken,
        audience: clientId,
      });
      const payload = ticket.getPayload();
      if (!payload?.email || !payload.sub || !payload.email_verified)
        throw new UnauthorizedException('Invalid Google credential');
      email = payload.email.trim().toLowerCase();
      name = (payload.name || payload.email.split('@')[0]).slice(0, 100);
      googleId = payload.sub;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid Google credential');
    }

    let user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.tokenVersion')
      .where('user.googleId = :googleId OR user.email = :email', { googleId, email })
      .getOne();

    if (!user) {
      const created = await this.users.save(
        this.users.create({
          email,
          name,
          googleId,
          passwordHash: null,
          passwordAlgo: 'argon2',
          role: 'user',
          globalRole: 'registered_user',
        }),
      );
      user = await this.loadSessionUser(created.id);
    } else if (!user.googleId) {
      await this.users.update({ id: user.id }, { googleId });
      user.googleId = googleId;
    }

    await this.recordAuth(user, 'user_login', 'Signed in with Google');
    return this.issueSession(user);
  }

  async refresh(dto: RefreshDto) {
    const token = await this.refreshTokens.findOne({ where: { tokenHash: hashRefreshToken(dto.refreshToken) } });
    if (!token || token.revokedAt || token.expiresAt.getTime() <= Date.now())
      throw new UnauthorizedException('Invalid or expired refresh token');
    const user = await this.loadSessionUser(token.userId);
    await this.refreshTokens.update(token.id, { revokedAt: new Date() });
    return this.issueSession(user);
  }

  async logout(id: string, email?: string) {
    await this.users.increment({ id }, 'tokenVersion', 1);
    await this.refreshTokens.update({ userId: id, revokedAt: IsNull() }, { revokedAt: new Date() });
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

  private async loadSessionUser(id: string) {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.tokenVersion')
      .where('user.id = :id', { id })
      .getOne();
    if (!user) throw new UnauthorizedException('Unable to create account');
    return user;
  }

  private async issueSession(user: UserEntity) {
    await assertLegacyAccountActive(this.users, user);
    const refresh = createRefreshToken();
    const refreshExpiresIn = this.config.getOrThrow<number>('REFRESH_TTL_SECONDS');
    await this.refreshTokens.save(
      this.refreshTokens.create({
        userId: user.id,
        tokenHash: refresh.hash,
        expiresAt: new Date(Date.now() + refreshExpiresIn * 1000),
      }),
    );
    return {
      accessToken: await this.tokens.sign(user.id, user.tokenVersion),
      refreshToken: refresh.raw,
      expiresIn: this.tokens.ttl,
      refreshExpiresIn,
      user: publicUser(user, this.config.get<string>('SUPERADMIN_EMAIL')),
    };
  }

  private async recordAuth(user: UserEntity, event: string, stepLabel: string, meta?: RequestMeta) {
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

  private requestDetail(meta?: RequestMeta) {
    return {
      ip: meta?.ip?.slice(0, 64) ?? null,
      userAgent: meta?.userAgent?.slice(0, 200) ?? null,
    };
  }
}
