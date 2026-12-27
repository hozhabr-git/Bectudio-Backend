"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const throttler_1 = require("@nestjs/throttler");
const database_1 = require("./configuration/database");
const environment_1 = require("./configuration/environment");
const user_entity_1 = require("./database/user.entity");
const refresh_token_entity_1 = require("./database/refresh-token.entity");
const brand_entity_1 = require("./database/brand.entity");
const catalog_entity_1 = require("./database/catalog.entity");
const intake_entity_1 = require("./database/intake.entity");
const auth_guard_1 = require("./common/auth.guard");
const response_1 = require("./common/response");
const auth_module_1 = require("./components/auth/auth.module");
const users_module_1 = require("./components/users/users.module");
const admin_module_1 = require("./components/admin/admin.module");
const brands_module_1 = require("./components/brands/brands.module");
const intake_module_1 = require("./components/intake/intake.module");
const brain_module_1 = require("./components/brain/brain.module");
const brain_canvas_module_1 = require("./components/brain-canvas/brain-canvas.module");
const demo_requests_module_1 = require("./components/demo-requests/demo-requests.module");
const vip_skills_module_1 = require("./components/vip-skills/vip-skills.module");
const demo_request_entity_1 = require("./database/demo-request.entity");
const vip_skill_entity_1 = require("./database/vip-skill.entity");
const knowledge_entity_1 = require("./database/knowledge.entity");
const public_module_1 = require("./components/public/public.module");
const i18n_module_1 = require("./i18n/i18n.module");
const activity_log_entity_1 = require("./database/activity-log.entity");
const team_entity_1 = require("./database/team.entity");
const brain_canvas_entity_1 = require("./database/brain-canvas.entity");
const activity_module_1 = require("./components/activity/activity.module");
const team_module_1 = require("./components/team/team.module");
const health_controller_1 = require("./components/health/health.controller");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({ isGlobal: true, envFilePath: environment_1.envFile, validate: environment_1.validateEnvironment }),
            typeorm_1.TypeOrmModule.forRootAsync({
                inject: [config_1.ConfigService],
                useFactory: (config) => ({
                    ...(0, database_1.typeOrmConnection)({
                        DB_HOST: config.getOrThrow('DB_HOST'),
                        DB_PORT: config.getOrThrow('DB_PORT'),
                        DB_NAME: config.getOrThrow('DB_NAME'),
                        DB_USER: config.getOrThrow('DB_USER'),
                        DB_PASSWORD: config.get('DB_PASSWORD') ?? '',
                        DB_SSL: config.get('DB_SSL'),
                    }),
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
                    synchronize: false,
                    retryAttempts: 3,
                }),
            }),
            typeorm_1.TypeOrmModule.forRootAsync({
                name: 'activity',
                inject: [config_1.ConfigService],
                useFactory: async (config) => {
                    const settings = (0, database_1.activityDatabaseSettings)({
                        NODE_ENV: config.get('NODE_ENV'),
                        DB_HOST: config.getOrThrow('DB_HOST'),
                        DB_PORT: config.getOrThrow('DB_PORT'),
                        DB_NAME: config.getOrThrow('DB_NAME'),
                        DB_USER: config.getOrThrow('DB_USER'),
                        DB_PASSWORD: config.get('DB_PASSWORD') ?? '',
                        DB_SSL: config.get('DB_SSL'),
                        LOG_DB_HOST: config.get('LOG_DB_HOST'),
                        LOG_DB_PORT: config.get('LOG_DB_PORT'),
                        LOG_DB_NAME: config.get('LOG_DB_NAME'),
                        LOG_DB_USER: config.get('LOG_DB_USER'),
                        LOG_DB_PASSWORD: config.get('LOG_DB_PASSWORD'),
                        LOG_DB_SSL: config.get('LOG_DB_SSL'),
                    });
                    if (config.get('NODE_ENV') !== 'test')
                        await (0, database_1.ensureActivityDatabase)(settings);
                    return {
                        type: 'postgres',
                        host: settings.host,
                        port: settings.port,
                        username: settings.username,
                        password: settings.password,
                        database: settings.database,
                        ssl: settings.ssl,
                        entities: [activity_log_entity_1.ActivityEventEntity],
                        synchronize: false,
                        retryAttempts: 3,
                    };
                },
            }),
            i18n_module_1.I18nModule,
            auth_module_1.AuthModule,
            users_module_1.UsersModule,
            admin_module_1.AdminModule,
            brands_module_1.BrandsModule,
            intake_module_1.IntakeModule,
            brain_module_1.BrainModule,
            brain_canvas_module_1.BrainCanvasModule,
            demo_requests_module_1.DemoRequestsModule,
            vip_skills_module_1.VipSkillsModule,
            activity_module_1.ActivityModule,
            team_module_1.TeamModule,
            public_module_1.PublicModule,
            throttler_1.ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
        ],
        controllers: [health_controller_1.HealthController],
        providers: [
            { provide: core_1.APP_GUARD, useClass: throttler_1.ThrottlerGuard },
            { provide: core_1.APP_GUARD, useClass: auth_guard_1.AuthGuard },
            { provide: core_1.APP_FILTER, useClass: response_1.ApiExceptionFilter },
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map