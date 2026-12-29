import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type { User } from '../../contracts';
import { Public, CurrentUser } from '../../common/auth.decorators';
import { AuthService } from './auth.service';
import { GoogleLoginDto, LoginDto, RefreshDto, RegisterDto } from './auth.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  login(@Req() request: Request, @Body() dto: LoginDto) {
    return this.auth.login(dto, { ip: request.ip, userAgent: request.get('user-agent') ?? undefined });
  }

  @Public()
  @Post('register')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto);
  }

  @Public()
  @Post('google')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  google(@Body() dto: GoogleLoginDto) {
    return this.auth.loginWithGoogle(dto);
  }

  // One page can validate its session in middleware and server components.
  // Keep this inexpensive authenticated read separate from login attempts.
  @Get('me')
  @Throttle({ default: { limit: 600, ttl: 60000 } })
  @ApiBearerAuth()
  me(@CurrentUser() user: User) {
    return user;
  }

  @Post('logout')
  @HttpCode(200)
  @ApiBearerAuth()
  logout(@CurrentUser('id') id: string, @CurrentUser('email') email: string) {
    return this.auth.logout(id, email);
  }
}
