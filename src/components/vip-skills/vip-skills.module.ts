import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BrandEntity, BrandMembershipEntity } from '../../database/brand.entity';
import { BrandVipSkillAssignmentEntity, VipSkillEntity } from '../../database/vip-skill.entity';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import { AdminVipSkillsController, BrandVipSkillsController, VipSkillRecordsController } from './vip-skills.controller';
import { VipSkillsService } from './vip-skills.service';

@Module({
  imports: [TypeOrmModule.forFeature([VipSkillEntity, BrandVipSkillAssignmentEntity, BrandEntity, BrandMembershipEntity])],
  controllers: [AdminVipSkillsController, BrandVipSkillsController, VipSkillRecordsController],
  providers: [VipSkillsService, BrandAccessGuard],
})
export class VipSkillsModule {}
