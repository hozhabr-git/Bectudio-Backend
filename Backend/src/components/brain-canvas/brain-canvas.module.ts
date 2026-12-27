import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BrandEntity, BrandMembershipEntity } from '../../database/brand.entity';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import {
  BrainCanvasBrandEntity,
  BrainCanvasEntity,
  BrainCanvasFileEntity,
  BrainCanvasPartEntity,
  BrainCanvasSyncEntity,
} from '../../database/brain-canvas.entity';
import { BrainModule } from '../brain/brain.module';
import { AdminBrainCanvasController, BrandBrainCanvasController } from './brain-canvas.controller';
import { BrainCanvasService } from './brain-canvas.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BrainCanvasEntity,
      BrainCanvasPartEntity,
      BrainCanvasFileEntity,
      BrainCanvasBrandEntity,
      BrainCanvasSyncEntity,
      BrandEntity,
      BrandMembershipEntity,
    ]),
    BrainModule,
  ],
  controllers: [AdminBrainCanvasController, BrandBrainCanvasController],
  providers: [BrainCanvasService, BrandAccessGuard],
})
export class BrainCanvasModule {}
