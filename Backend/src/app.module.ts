import { Module } from '@nestjs/common';
import { PlatformModule } from './components/platform/platform.module';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { activityDatabaseSettings, ensureActivityDatabase, typeOrmConnection } from './configuration/database';
import { envFile, validateEnvironment } from './configuration/environment';
import { UserEntity } from './database/user.entity';
import { RefreshTokenEntity } from './database/refresh-token.entity';
import {
  AccessKeyEntity,
  BrandEntity,
  BrandEntitlementEntity,
  BrandMembershipEntity,
  PlanEntity,
} from './database/brand.entity';
import { AgentEntity, QuestionEntity, QuestionSectionEntity } from './database/catalog.entity';
import { IntakeAnswerEntity, IntakeSessionEntity } from './database/intake.entity';
import { AuthGuard } from './common/auth.guard';
import { ApiExceptionFilter } from './common/response';
import { AuthModule } from './components/auth/auth.module';
import { UsersModule } from './components/users/users.module';
import { AdminModule } from './components/admin/admin.module';
import { BrandsModule } from './components/brands/brands.module';
import { IntakeModule } from './components/intake/intake.module';
import { BrainModule } from './components/brain/brain.module';
import { BrainCanvasModule } from './components/brain-canvas/brain-canvas.module';
import { DemoRequestsModule } from './components/demo-requests/demo-requests.module';
import { VipSkillsModule } from './components/vip-skills/vip-skills.module';
import { DemoRequestEntity } from './database/demo-request.entity';
import { BrandVipSkillAssignmentEntity, VipSkillEntity } from './database/vip-skill.entity';
import {
  AgentEntitlementEntity,
  AgentRunEntity,
  KnowledgeBaseEntity,
  KnowledgeChunkEntity,
  KnowledgeFileEntity,
  UserAgentOverrideEntity,
} from './database/knowledge.entity';
import { PublicModule } from './components/public/public.module';
import { I18nModule } from './i18n/i18n.module';
import { ActivityEventEntity } from './database/activity-log.entity';
import { BrandMemberAgentEntity, TeamInviteEntity } from './database/team.entity';
import {
  BrainCanvasBrandEntity,
  BrainCanvasEntity,
  BrainCanvasFileEntity,
  BrainCanvasPartEntity,
  BrainCanvasSyncEntity,
} from './database/brain-canvas.entity';
import { ActivityModule } from './components/activity/activity.module';
import { TeamModule } from './components/team/team.module';
import { HealthController } from './components/health/health.controller';

@Module({
  imports: [
    PlatformModule,
    ConfigModule.forRoot({ isGlobal: true, envFilePath: envFile, validate: validateEnvironment }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...typeOrmConnection({
          DB_HOST: config.getOrThrow<string>('DB_HOST'),
          DB_PORT: config.getOrThrow<number>('DB_PORT'),
          DB_NAME: config.getOrThrow<string>('DB_NAME'),
          DB_USER: config.getOrThrow<string>('DB_USER'),
          DB_PASSWORD: config.get<string>('DB_PASSWORD') ?? '',
          DB_SSL: config.get<boolean>('DB_SSL'),
        }),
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
        synchronize: false,
        retryAttempts: 3,
      }),
    }),
    TypeOrmModule.forRootAsync({
      name: 'activity',
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        const settings = activityDatabaseSettings({
          NODE_ENV: config.get<string>('NODE_ENV'),
          DB_HOST: config.getOrThrow<string>('DB_HOST'),
          DB_PORT: config.getOrThrow<number>('DB_PORT'),
          DB_NAME: config.getOrThrow<string>('DB_NAME'),
          DB_USER: config.getOrThrow<string>('DB_USER'),
          DB_PASSWORD: config.get<string>('DB_PASSWORD') ?? '',
          DB_SSL: config.get<boolean>('DB_SSL'),
          LOG_DB_HOST: config.get<string>('LOG_DB_HOST'),
          LOG_DB_PORT: config.get<number>('LOG_DB_PORT'),
          LOG_DB_NAME: config.get<string>('LOG_DB_NAME'),
          LOG_DB_USER: config.get<string>('LOG_DB_USER'),
          LOG_DB_PASSWORD: config.get<string>('LOG_DB_PASSWORD'),
          LOG_DB_SSL: config.get<boolean>('LOG_DB_SSL'),
        });
        if (config.get('NODE_ENV') !== 'test') await ensureActivityDatabase(settings);
        return {
          name: 'activity',
          type: 'postgres' as const,
          host: settings.host,
          port: settings.port,
          username: settings.username,
          password: settings.password,
          database: settings.database,
          ssl: settings.ssl,
          entities: [ActivityEventEntity],
          synchronize: false,
          retryAttempts: 3,
        };
      },
    }),
    I18nModule,
    AuthModule,
    UsersModule,
    AdminModule,
    BrandsModule,
    IntakeModule,
    BrainModule,
    BrainCanvasModule,
    DemoRequestsModule,
    VipSkillsModule,
    ActivityModule,
    TeamModule,
    PublicModule,
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
