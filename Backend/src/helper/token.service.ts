import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { isUUID } from 'class-validator';
export interface TokenClaims {
  sub: string;
  version: number;
}
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}
  get ttl(): number {
    return this.config.getOrThrow<number>('JWT_TTL_SECONDS');
  }
  private get options() {
    return {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      issuer: this.config.getOrThrow<string>('JWT_ISSUER'),
      audience: this.config.getOrThrow<string>('JWT_AUDIENCE'),
    };
  }
  sign(sub: string, version: number) {
    return this.jwt.signAsync(
      { sub, version },
      { ...this.options, algorithm: 'HS256', expiresIn: this.ttl, jwtid: randomUUID() },
    );
  }
  async verify(token: string): Promise<TokenClaims> {
    const claims = await this.jwt.verifyAsync<TokenClaims>(token, {
      ...this.options,
      algorithms: ['HS256'],
    });
    if (typeof claims.sub !== 'string' || !isUUID(claims.sub) || !Number.isInteger(claims.version))
      throw new Error('Invalid claims');
    return claims;
  }
}
