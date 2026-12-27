import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BrandEntity, BrandMembershipEntity } from '../../database/brand.entity';
import { AgentEntity } from '../../database/catalog.entity';
import {
  AgentEntitlementEntity,
  AgentRunEntity,
  KnowledgeBaseEntity,
  KnowledgeFileEntity,
  UserAgentOverrideEntity,
} from '../../database/knowledge.entity';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import {
  AdminAgentAccessController,
  AdminBrainController,
  BrainController,
  BrandCatalogController,
  CatalogController,
} from './brain.controller';
import { BrainService } from './brain.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      KnowledgeBaseEntity,
      KnowledgeFileEntity,
      AgentEntity,
      AgentEntitlementEntity,
      AgentRunEntity,
      UserAgentOverrideEntity,
      BrandEntity,
      BrandMembershipEntity,
    ]),
  ],
  controllers: [
    AdminBrainController,
    AdminAgentAccessController,
    BrainController,
    CatalogController,
    BrandCatalogController,
  ],
  providers: [BrainService, BrandAccessGuard],
  exports: [BrainService],
})
export class BrainModule {}
