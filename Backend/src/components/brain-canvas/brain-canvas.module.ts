import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BrandEntity } from '../../database/brand.entity';
import {
  BrainCanvasBrandEntity,
  BrainCanvasEntity,
  BrainCanvasFileEntity,
  BrainCanvasPartEntity,
  BrainCanvasSyncEntity,
} from '../../database/brain-canvas.entity';
import { BrainModule } from '../brain/brain.module';
import { AdminBrainCanvasController } from './brain-canvas.controller';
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
    ]),
    BrainModule,
  ],
  controllers: [AdminBrainCanvasController],
  providers: [BrainCanvasService],
})
export class BrainCanvasModule {}
