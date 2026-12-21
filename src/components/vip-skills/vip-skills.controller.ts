import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BrandOwner, CurrentUser, SuperAdmin } from '../../common/auth.decorators';
import type { User } from '../../contracts';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import { AssignVipSkillDto, SaveVipSkillDto } from './vip-skills.dto';
import { VipSkillsService } from './vip-skills.service';

@ApiTags('VIP skills')
@ApiBearerAuth()
@SuperAdmin()
@Controller('admin/vip-skills')
export class AdminVipSkillsController {
  constructor(private readonly skills: VipSkillsService) {}

  @Get()
  list() {
    return this.skills.list();
  }

  @Post()
  save(@Body() dto: SaveVipSkillDto) {
    return this.skills.save(dto);
  }

  @Delete(':agentKey')
  remove(@Param('agentKey') agentKey: string) {
    return this.skills.remove(agentKey);
  }
}

@ApiTags('VIP skills')
@ApiBearerAuth()
@Controller('vip-skills')
export class VipSkillRecordsController {
  constructor(private readonly skills: VipSkillsService) {}

  @Get(':agentKey')
  get(@CurrentUser() user: User, @Param('agentKey') agentKey: string) {
    return this.skills.getForUser(user, agentKey);
  }
}

@ApiTags('VIP skills')
@ApiBearerAuth()
@UseGuards(BrandAccessGuard)
@Controller('brands/:brandId/vip-skills')
export class BrandVipSkillsController {
  constructor(private readonly skills: VipSkillsService) {}

  @Get()
  list(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.skills.listForBrand(brandId);
  }

  @BrandOwner()
  @Post()
  assign(@Param('brandId', ParseUUIDPipe) brandId: string, @Body() dto: AssignVipSkillDto) {
    return this.skills.assign(brandId, dto);
  }

  @BrandOwner()
  @Delete(':agentKey')
  unassign(@Param('brandId', ParseUUIDPipe) brandId: string, @Param('agentKey') agentKey: string) {
    return this.skills.unassign(brandId, agentKey);
  }
}
