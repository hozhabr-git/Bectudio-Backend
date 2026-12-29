import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AdminUsersController } from './admin-users.controller';
import { BrainModule } from '../brain/brain.module';
import { ActivityModule } from '../activity/activity.module';
import { CentralAdminGuard } from './central-admin.guard';
import { CentralStudioAccessController } from './central-studio-access.controller';

@Module({
  imports: [UsersModule, BrainModule, ActivityModule],
  controllers: [AdminUsersController, CentralStudioAccessController],
  providers: [CentralAdminGuard],
})
export class AdminModule {}
