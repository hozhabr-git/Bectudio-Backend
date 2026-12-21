import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/auth.decorators';
import { CreateDemoRequestDto } from './demo-requests.dto';
import { DemoRequestsService } from './demo-requests.service';

@ApiTags('Demo requests')
@ApiBearerAuth()
@Controller('me/demo-requests')
export class DemoRequestsController {
  constructor(private readonly requests: DemoRequestsService) {}

  @Post()
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  create(@CurrentUser('id') userId: string, @CurrentUser('email') email: string, @Body() dto: CreateDemoRequestDto) {
    return this.requests.create(userId, email, dto.message);
  }
}
