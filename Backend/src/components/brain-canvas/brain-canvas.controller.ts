import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser, SuperAdmin } from '../../common/auth.decorators';
import { AssignBrainCanvasBrandsDto, CreateBrainCanvasDto } from './brain-canvas.dto';
import { BrainCanvasService } from './brain-canvas.service';

type UploadedCanvasFile = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};

@ApiTags('Admin')
@ApiBearerAuth()
@SuperAdmin()
@Controller('admin/brain-canvases')
export class AdminBrainCanvasController {
  constructor(private readonly canvases: BrainCanvasService) {}

  @Get()
  list() {
    return this.canvases.list();
  }

  @Post()
  create(@CurrentUser('id') actorId: string, @Body() dto: CreateBrainCanvasDto) {
    return this.canvases.create(actorId, dto);
  }

  @Post(':canvasId/files')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        partName: { type: 'string' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  addFile(
    @CurrentUser('id') actorId: string,
    @Param('canvasId', ParseUUIDPipe) canvasId: string,
    @Body('partName') partName: string,
    @UploadedFile() file: UploadedCanvasFile,
  ) {
    if (!partName?.trim()) throw new BadRequestException('Choose a canvas part.');
    return this.canvases.addFile(canvasId, actorId, partName, file);
  }

  @Post(':canvasId/brands')
  assign(
    @CurrentUser('id') actorId: string,
    @Param('canvasId', ParseUUIDPipe) canvasId: string,
    @Body() dto: AssignBrainCanvasBrandsDto,
  ) {
    return this.canvases.assignBrands(canvasId, actorId, dto);
  }
}
