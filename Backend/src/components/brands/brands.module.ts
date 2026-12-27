import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccessKeyEntity,
  BrandEntity,
  BrandEntitlementEntity,
  BrandMembershipEntity,
  PlanEntity,
} from '../../database/brand.entity';
import { UserEntity } from '../../database/user.entity';
import { BrandAccessGuard } from './brand-access.guard';
import {
  AdminAccessKeysController,
  AdminBrandsController,
  AdminPlansController,
  BrandsController,
  MeBrandsController,
} from './brands.controller';
import { BrainModule } from '../brain/brain.module';
import { BrandsService } from './brands.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BrandEntity,
      PlanEntity,
      BrandMembershipEntity,
      BrandEntitlementEntity,
      AccessKeyEntity,
      UserEntity,
    ]),
    BrainModule,
  ],
  controllers: [
    MeBrandsController,
    BrandsController,
    AdminBrandsController,
    AdminPlansController,
    AdminAccessKeysController,
  ],
  providers: [BrandsService, BrandAccessGuard],
})
export class BrandsModule {}
