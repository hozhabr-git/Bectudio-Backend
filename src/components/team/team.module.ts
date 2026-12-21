import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BrandEntity, BrandMembershipEntity } from '../../database/brand.entity';
import { AgentEntity } from '../../database/catalog.entity';
import { RefreshTokenEntity } from '../../database/refresh-token.entity';
import { BrandMemberAgentEntity, TeamInviteEntity } from '../../database/team.entity';
import { UserEntity } from '../../database/user.entity';
import { ActivityModule } from '../activity/activity.module';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import { MailModule } from '../mail/mail.module';
import { AuthModule } from '../auth/auth.module';
import { BrandTeamController, TeamJoinController } from './team.controller';
import { TeamService } from './team.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      BrandEntity,
      BrandMembershipEntity,
      BrandMemberAgentEntity,
      TeamInviteEntity,
      AgentEntity,
      RefreshTokenEntity,
    ]),
    ActivityModule,
    MailModule,
    AuthModule,
  ],
  controllers: [BrandTeamController, TeamJoinController],
  providers: [TeamService, BrandAccessGuard],
})
export class TeamModule {}
