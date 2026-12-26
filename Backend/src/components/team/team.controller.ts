import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { User } from '../../contracts';
import { BrandOwner, CurrentUser, Public } from '../../common/auth.decorators';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import { AcceptInviteDto, CreateTeamMemberDto, InviteTeamMemberDto, PreviewInviteDto } from './team.dto';
import { TeamService } from './team.service';

@ApiTags('Team')
@ApiBearerAuth()
@UseGuards(BrandAccessGuard)
@Controller('brands/:brandId')
export class BrandTeamController {
  constructor(private readonly team: TeamService) {}

  @Get('my-agents')
  mine(@CurrentUser() user: User, @Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.team.mine(user.id, brandId, user.superAdmin);
  }

  @BrandOwner()
  @Get('team')
  list(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.team.list(brandId);
  }

  @BrandOwner()
  @Post('team')
  create(
    @CurrentUser() user: User,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: CreateTeamMemberDto,
  ) {
    return this.team.createMember(user.id, brandId, dto, user.superAdmin);
  }

  @BrandOwner()
  @Post('team/invites')
  invite(
    @CurrentUser() user: User,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: InviteTeamMemberDto,
  ) {
    return this.team.invite(user.id, brandId, dto, user.superAdmin);
  }
}

@ApiTags('Team')
@Controller('team')
export class TeamJoinController {
  constructor(private readonly team: TeamService) {}

  @Public()
  @Post('invites/preview')
  preview(@Body() dto: PreviewInviteDto) {
    return this.team.preview(dto.token);
  }

  @Public()
  @Post('join')
  join(@Body() dto: AcceptInviteDto) {
    return this.team.accept(dto);
  }
}
