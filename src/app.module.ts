import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { envFile, validateEnvironment } from './configuration/environment';
import { UserEntity } from './database/user.entity';
import { AuthGuard } from './common/auth.guard';
import { ApiExceptionFilter } from './common/response';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { AdminModule } from './admin/admin.module';
import { PublicModule } from './public/public.module';
import { I18nModule } from './i18n/i18n.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: envFile, validate: validateEnvironment }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        installExtensions: false,
        url: config.getOrThrow<string>('DATABASE_URL'),
        ssl: config.get<boolean>('DB_SSL') ? { rejectUnauthorized: true } : false,
        entities: [UserEntity],
        synchronize: false,
        retryAttempts: 3,
      }),
    }),
    I18nModule,
    AuthModule,
    UsersModule,
    AdminModule,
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
