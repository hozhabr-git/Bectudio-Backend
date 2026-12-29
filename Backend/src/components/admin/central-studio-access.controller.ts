import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { Public } from '../../common/auth.decorators';
import { BrainService } from '../brain/brain.service';
import { SetStudioVisibilityDto, SetUserAgentAccessDto } from '../brain/brain.dto';
import { ActivityService } from '../activity/activity.service';
import { CentralAdminGuard, CentralAdminRequest } from './central-admin.guard';

// The native JWT guard is replaced only here, by independent central-session
// verification. All other backend controllers retain their existing auth.
@Public()
@UseGuards(CentralAdminGuard)
@Throttle({ default: { limit: 90, ttl: 60000 } })
@Controller('central-admin/studio-access')
export class CentralStudioAccessController {
  constructor(private readonly db: DataSource, private readonly brain: BrainService, private readonly activity: ActivityService) {}

  @Get('brands')
  brands() {
    return this.db.query('SELECT id, name, status FROM brands ORDER BY name, id');
  }

  @Get('brands/:brandId')
  async workspace(@Param('brandId', ParseUUIDPipe) brandId: string) {
    const [brand] = await this.db.query('SELECT id, name, status FROM brands WHERE id=$1', [brandId]);
    if (!brand) throw new NotFoundException('Resource not found');
    const [visibility, agents, members, skills, overrides] = await Promise.all([
      this.brain.studioVisibility(brandId),
      this.brain.listCatalogAgents(),
      this.db.query(`SELECT u.id AS "userId", u.email, u.name AS "fullName", m.role
        FROM brand_memberships m JOIN users u ON u.id=m.user_id
        WHERE m.brand_id=$1 AND m.status='ACTIVE' ORDER BY m.created_at`, [brandId]),
      this.db.query(`SELECT s.agent_key AS key, s.name FROM vip_skills s
        JOIN brand_vip_skill_assignments a ON a.agent_key=s.agent_key
        WHERE a.brand_id=$1 ORDER BY s.name`, [brandId]),
      this.brain.listUserAgentOverrides(brandId),
    ]);
    return { brand, visibility, agents, members, skills, overrides };
  }

  @Patch('brands/:brandId/studios')
  async studios(@Req() req: CentralAdminRequest, @Param('brandId', ParseUUIDPipe) brandId: string, @Body() dto: SetStudioVisibilityDto) {
    const before = await this.brain.studioVisibility(brandId);
    const result = await this.brain.setStudioVisibility(brandId, dto);
    await this.activity.record({ event: 'brand_studio_visibility_updated', area: 'admin', userId: req.centralAdmin.id, brandId,
      detail: { source: 'central_admin', authUserId: req.centralAdmin.authUserId, key: dto.key, before: before[dto.key] ?? null, visible: dto.visible } });
    return result;
  }

  @Patch('brands/:brandId/members')
  async members(@Req() req: CentralAdminRequest, @Param('brandId', ParseUUIDPipe) brandId: string, @Body() dto: SetUserAgentAccessDto) {
    const result = await this.brain.setUserAgentAccess(req.centralAdmin.id, brandId, dto);
    await this.activity.record({ event: 'user_agent_access_updated', area: 'admin', userId: req.centralAdmin.id, brandId,
      detail: { source: 'central_admin', authUserId: req.centralAdmin.authUserId, ...dto } });
    return result;
  }
}
