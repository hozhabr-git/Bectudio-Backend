import { CanvasObjectStorage1700000000016 } from './migrations/1700000000016-CanvasObjectStorage';
import { BrainAttachments1700000000015 } from './migrations/1700000000015-BrainAttachments';
import { BrandStudioVisibility1700000000014 } from './migrations/1700000000014-BrandStudioVisibility';
import { OwnerCommands1700000000013 } from './migrations/1700000000013-OwnerCommands';
import { OwnerNoteHistory1700000000012 } from './migrations/1700000000012-OwnerNoteHistory';
import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { typeOrmConnection } from '../configuration/database';
import { envFile, validateEnvironment } from '../configuration/environment';
import { UserEntity } from './user.entity';
import { RefreshTokenEntity } from './refresh-token.entity';
import {
  AccessKeyEntity,
  BrandEntity,
  BrandEntitlementEntity,
  BrandMembershipEntity,
  PlanEntity,
} from './brand.entity';
import { AgentEntity, QuestionEntity, QuestionSectionEntity } from './catalog.entity';
import { IntakeAnswerEntity, IntakeSessionEntity } from './intake.entity';
import {
  AgentEntitlementEntity,
  AgentRunEntity,
  KnowledgeBaseEntity,
  KnowledgeChunkEntity,
  KnowledgeFileEntity,
  UserAgentOverrideEntity,
} from './knowledge.entity';
import { InitialUsers1700000000000 } from './migrations/1700000000000-InitialUsers';
import { AddGoogleAuth1700000000001 } from './migrations/1700000000001-AddGoogleAuth';
import { ProductIdentity1700000000002 } from './migrations/1700000000002-ProductIdentity';
import { ProductCatalog1700000000003 } from './migrations/1700000000003-ProductCatalog';
import { Intake1700000000004 } from './migrations/1700000000004-Intake';
import { Brain1700000000005 } from './migrations/1700000000005-Brain';
import { DemoRequests1700000000006 } from './migrations/1700000000006-DemoRequests';
import { VipSkills1700000000007 } from './migrations/1700000000007-VipSkills';
import { TeamAgents1700000000008 } from './migrations/1700000000008-TeamAgents';
import { BrainCanvas1700000000009 } from './migrations/1700000000009-BrainCanvas';
import { AgentAccess1700000000010 } from './migrations/1700000000010-AgentAccess';
import { BrandOwnerNote1700000000011 } from './migrations/1700000000011-BrandOwnerNote';
import { DemoRequestEntity } from './demo-request.entity';
import { BrandVipSkillAssignmentEntity, VipSkillEntity } from './vip-skill.entity';
import { BrandMemberAgentEntity, TeamInviteEntity } from './team.entity';
import {
  BrainCanvasBrandEntity,
  BrainCanvasEntity,
  BrainCanvasFileEntity,
  BrainCanvasPartEntity,
  BrainCanvasSyncEntity,
} from './brain-canvas.entity';
config({ path: envFile, quiet: true });
const env = validateEnvironment(process.env);
export default new DataSource({
  ...typeOrmConnection(env),
  entities: [
    UserEntity,
    RefreshTokenEntity,
    BrandEntity,
    PlanEntity,
    BrandMembershipEntity,
    BrandEntitlementEntity,
    AccessKeyEntity,
    AgentEntity,
    QuestionSectionEntity,
    QuestionEntity,
    IntakeSessionEntity,
    IntakeAnswerEntity,
    KnowledgeBaseEntity,
    KnowledgeFileEntity,
    KnowledgeChunkEntity,
    AgentEntitlementEntity,
    AgentRunEntity,
    DemoRequestEntity,
    VipSkillEntity,
    BrandVipSkillAssignmentEntity,
    BrandMemberAgentEntity,
    TeamInviteEntity,
    BrainCanvasEntity,
    BrainCanvasPartEntity,
    BrainCanvasFileEntity,
    BrainCanvasBrandEntity,
    BrainCanvasSyncEntity,
    UserAgentOverrideEntity,
  ],
  migrations: [
    InitialUsers1700000000000,
    AddGoogleAuth1700000000001,
    ProductIdentity1700000000002,
    ProductCatalog1700000000003,
    Intake1700000000004,
    Brain1700000000005,
    DemoRequests1700000000006,
    VipSkills1700000000007,
    TeamAgents1700000000008,
    BrainCanvas1700000000009,
    AgentAccess1700000000010,
    BrandOwnerNote1700000000011,
    OwnerNoteHistory1700000000012,
    OwnerCommands1700000000013,
    BrandStudioVisibility1700000000014,
    BrainAttachments1700000000015,
    CanvasObjectStorage1700000000016,
  ],
  synchronize: false,
});
