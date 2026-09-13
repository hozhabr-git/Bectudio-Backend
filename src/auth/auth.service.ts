import { Injectable, OnModuleInit, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { UserEntity, publicUser } from '../database/user.entity';
import { hashPassword, verifyPassword } from '../helper/password';
import { TokenService } from '../helper/token.service';
import { GoogleLoginDto, LoginDto } from './auth.dto';

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash!: string;
  private googleClient: OAuth2Client | null = null;

  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    private readonly tokens: TokenService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    this.dummyHash = await hashPassword(randomBytes(32).toString('hex'));
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')?.trim() ?? '';
    if (clientId && !clientId.includes('REPLACE_WITH_GOOGLE')) {
      this.googleClient = new OAuth2Client(clientId);
    }
  }

  async login(dto: LoginDto) {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect(['user.passwordHash', 'user.tokenVersion'])
      .where('user.email = :email', { email: dto.email })
      .getOne();
    const valid = await verifyPassword(user?.passwordHash ?? this.dummyHash, dto.password);
    if (!user || !user.passwordHash || !valid)
      throw new UnauthorizedException('Invalid email or password');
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
      user = await this.users.save(
        this.users.create({
          email,
          name,
          googleId,
          passwordHash: null,
          role: 'user',
        }),
      );
      user = await this.users
        .createQueryBuilder('user')
        .addSelect('user.tokenVersion')
        .where('user.id = :id', { id: user.id })
        .getOne();
      if (!user) throw new UnauthorizedException('Unable to create account');
    } else if (!user.googleId) {
      await this.users.update({ id: user.id }, { googleId });
      user.googleId = googleId;
    }

    return this.issueSession(user);
  }

  async logout(id: string) {
    await this.users.increment({ id }, 'tokenVersion', 1);
    return { message: 'All sessions signed out' };
  }

  private async issueSession(user: UserEntity) {
    return {
      accessToken: await this.tokens.sign(user.id, user.tokenVersion),
      expiresIn: this.tokens.ttl,
      user: publicUser(user),
    };
  }
}
