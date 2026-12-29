import { BrainAttachmentsController } from './brain-attachments.controller';
import { BrainAttachmentsService } from './brain-attachments.service';
import { OwnerNotesController } from './owner-notes.controller';
import { OwnerNotesService } from './owner-notes.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BrandEntity, BrandMembershipEntity } from '../../database/brand.entity';
import { QuestionEntity, QuestionSectionEntity } from '../../database/catalog.entity';
import { IntakeAnswerEntity, IntakeSessionEntity } from '../../database/intake.entity';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import { IntakeController } from './intake.controller';
import { IntakeService } from './intake.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IntakeSessionEntity,
      IntakeAnswerEntity,
      QuestionSectionEntity,
      QuestionEntity,
      BrandEntity,
      BrandMembershipEntity,
    ]),
  ],
  controllers: [IntakeController, OwnerNotesController, BrainAttachmentsController],
  providers: [IntakeService, OwnerNotesService, BrainAttachmentsService, BrandAccessGuard],
})
export class IntakeModule {}
