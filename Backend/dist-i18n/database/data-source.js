"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const dotenv_1 = require("dotenv");
const typeorm_1 = require("typeorm");
const database_1 = require("../configuration/database");
const environment_1 = require("../configuration/environment");
const user_entity_1 = require("./user.entity");
const refresh_token_entity_1 = require("./refresh-token.entity");
const brand_entity_1 = require("./brand.entity");
const catalog_entity_1 = require("./catalog.entity");
const intake_entity_1 = require("./intake.entity");
const knowledge_entity_1 = require("./knowledge.entity");
const _1700000000000_InitialUsers_1 = require("./migrations/1700000000000-InitialUsers");
const _1700000000001_AddGoogleAuth_1 = require("./migrations/1700000000001-AddGoogleAuth");
const _1700000000002_ProductIdentity_1 = require("./migrations/1700000000002-ProductIdentity");
const _1700000000003_ProductCatalog_1 = require("./migrations/1700000000003-ProductCatalog");
const _1700000000004_Intake_1 = require("./migrations/1700000000004-Intake");
const _1700000000005_Brain_1 = require("./migrations/1700000000005-Brain");
const _1700000000006_DemoRequests_1 = require("./migrations/1700000000006-DemoRequests");
const _1700000000007_VipSkills_1 = require("./migrations/1700000000007-VipSkills");
const _1700000000008_TeamAgents_1 = require("./migrations/1700000000008-TeamAgents");
const _1700000000009_BrainCanvas_1 = require("./migrations/1700000000009-BrainCanvas");
const _1700000000010_AgentAccess_1 = require("./migrations/1700000000010-AgentAccess");
const _1700000000011_BrandOwnerNote_1 = require("./migrations/1700000000011-BrandOwnerNote");
const demo_request_entity_1 = require("./demo-request.entity");
const vip_skill_entity_1 = require("./vip-skill.entity");
const team_entity_1 = require("./team.entity");
const brain_canvas_entity_1 = require("./brain-canvas.entity");
(0, dotenv_1.config)({ path: environment_1.envFile, quiet: true });
const env = (0, environment_1.validateEnvironment)(process.env);
exports.default = new typeorm_1.DataSource({
    ...(0, database_1.typeOrmConnection)(env),
    entities: [
        user_entity_1.UserEntity,
        refresh_token_entity_1.RefreshTokenEntity,
        brand_entity_1.BrandEntity,
        brand_entity_1.PlanEntity,
        brand_entity_1.BrandMembershipEntity,
        brand_entity_1.BrandEntitlementEntity,
        brand_entity_1.AccessKeyEntity,
        catalog_entity_1.AgentEntity,
        catalog_entity_1.QuestionSectionEntity,
        catalog_entity_1.QuestionEntity,
        intake_entity_1.IntakeSessionEntity,
        intake_entity_1.IntakeAnswerEntity,
        knowledge_entity_1.KnowledgeBaseEntity,
        knowledge_entity_1.KnowledgeFileEntity,
        knowledge_entity_1.KnowledgeChunkEntity,
        knowledge_entity_1.AgentEntitlementEntity,
        knowledge_entity_1.AgentRunEntity,
        demo_request_entity_1.DemoRequestEntity,
        vip_skill_entity_1.VipSkillEntity,
        vip_skill_entity_1.BrandVipSkillAssignmentEntity,
        team_entity_1.BrandMemberAgentEntity,
        team_entity_1.TeamInviteEntity,
        brain_canvas_entity_1.BrainCanvasEntity,
        brain_canvas_entity_1.BrainCanvasPartEntity,
        brain_canvas_entity_1.BrainCanvasFileEntity,
        brain_canvas_entity_1.BrainCanvasBrandEntity,
        brain_canvas_entity_1.BrainCanvasSyncEntity,
        knowledge_entity_1.UserAgentOverrideEntity,
    ],
    migrations: [
        _1700000000000_InitialUsers_1.InitialUsers1700000000000,
        _1700000000001_AddGoogleAuth_1.AddGoogleAuth1700000000001,
        _1700000000002_ProductIdentity_1.ProductIdentity1700000000002,
        _1700000000003_ProductCatalog_1.ProductCatalog1700000000003,
        _1700000000004_Intake_1.Intake1700000000004,
        _1700000000005_Brain_1.Brain1700000000005,
        _1700000000006_DemoRequests_1.DemoRequests1700000000006,
        _1700000000007_VipSkills_1.VipSkills1700000000007,
        _1700000000008_TeamAgents_1.TeamAgents1700000000008,
        _1700000000009_BrainCanvas_1.BrainCanvas1700000000009,
        _1700000000010_AgentAccess_1.AgentAccess1700000000010,
        _1700000000011_BrandOwnerNote_1.BrandOwnerNote1700000000011,
    ],
    synchronize: false,
});
//# sourceMappingURL=data-source.js.map