import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, SuperAdmin } from '../../common/auth.decorators';
import { ActivityListQueryDto, RecordActivityDto } from './activity.dto';
import { ActivityService } from './activity.service';

@ApiTags('Activity')
@ApiBearerAuth()
@Controller('activity')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Post()
  record(@CurrentUser('id') userId: string, @CurrentUser('email') email: string, @Body() dto: RecordActivityDto) {
    return this.activity.recordForUser(userId, email, dto);
  }
}

@ApiTags('Activity')
@ApiBearerAuth()
@SuperAdmin()
@Controller('admin/activity')
export class AdminActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  list(@Query() query: ActivityListQueryDto) {
    return this.activity.list(query);
  }
}
