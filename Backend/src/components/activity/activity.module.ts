import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityEventEntity } from '../../database/activity-log.entity';
import { ActivityController, AdminActivityController } from './activity.controller';
import { ActivityService } from './activity.service';

@Module({
  imports: [TypeOrmModule.forFeature([ActivityEventEntity], 'activity')],
  controllers: [ActivityController, AdminActivityController],
  providers: [ActivityService],
  exports: [ActivityService],
})
export class ActivityModule {}
