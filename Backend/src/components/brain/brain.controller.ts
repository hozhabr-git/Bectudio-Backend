import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { User } from '../../contracts';
import { CurrentUser, SuperAdmin } from '../../common/auth.decorators';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import { AskBrainDto, BrainSourceQueryDto, CreateBrainSourceDto, SetUserAgentAccessDto, SetStudioVisibilityDto } from './brain.dto';
import { BrainService } from './brain.service';

@ApiTags('Admin')
@ApiBearerAuth()
@SuperAdmin()
@Controller('admin/brands/:brandId/brain')
export class AdminBrainController {
  constructor(private readonly brain: BrainService) {}

  @Get('sources')
  list(@Param('brandId', ParseUUIDPipe) brandId: string, @Query() query: BrainSourceQueryDto) {
    return this.brain.listSources(brandId, query);
  }

  @Post('sources')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  create(
    @CurrentUser('id') actorId: string,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: CreateBrainSourceDto,
  ) {
    return this.brain.addSource(brandId, actorId, dto);
  }
}

@ApiTags('Brain')
@ApiBearerAuth()
@UseGuards(BrandAccessGuard)
@Controller('brands/:brandId/brain')
export class BrainController {
  constructor(private readonly brain: BrainService) {}

  @Get('status')
  status(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.brain.brainStatus(brandId);
  }

  @Post('ask')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  ask(
    @CurrentUser() user: User,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: AskBrainDto,
  ) {
    return this.brain.ask(brandId, user.id, dto, user.superAdmin);
  }
}

@ApiTags('Catalog')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly brain: BrainService) {}

  @Get('agents')
  agents() {
    return this.brain.listCatalogAgents();
  }
}

@ApiTags('Catalog')
@ApiBearerAuth()
@UseGuards(BrandAccessGuard)
@Controller('brands/:brandId')
export class BrandCatalogController {
  constructor(private readonly brain: BrainService) {}

  @Get('studio-visibility')
  studios(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.brain.studioVisibility(brandId);
  }

  @Get('agent-entitlements')
  entitlements(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.brain.listAgentEntitlements(brandId);
  }

  @Get('my-agent-overrides')
  myOverrides(@CurrentUser() user: User, @Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.brain.listUserAgentOverrides(brandId, user.id);
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@SuperAdmin()
@Controller('admin/brands/:brandId/agent-access')
export class AdminAgentAccessController {
  constructor(private readonly brain: BrainService) {}

  @Patch('studios')
  studios(@Param('brandId', ParseUUIDPipe) brandId: string, @Body() dto: SetStudioVisibilityDto) {
    return this.brain.setStudioVisibility(brandId, dto);
  }

  @Get()
  list(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.brain.listUserAgentOverrides(brandId);
  }

  @Patch()
  update(
    @CurrentUser('id') actorId: string,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: SetUserAgentAccessDto,
  ) {
    return this.brain.setUserAgentAccess(actorId, brandId, dto);
  }
}
