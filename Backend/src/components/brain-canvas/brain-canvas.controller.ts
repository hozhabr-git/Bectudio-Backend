import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser, SuperAdmin } from '../../common/auth.decorators';
import { BrandAccessGuard } from '../brands/brand-access.guard';
import {
  AcceptBrainCanvasZipDto,
  AssignBrainCanvasBrandsDto,
  CreateBrainCanvasDto,
  EnsureBrainCanvasDto,
  UpdateBrainCanvasDto,
  UpdateBrainCanvasFileDto,
  UpdateBrainCanvasPartDto,
} from './brain-canvas.dto';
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

  @Post('ensure')
  ensure(@CurrentUser('id') actorId: string, @Body() dto: EnsureBrainCanvasDto) {
    return this.canvases.ensure(actorId, dto);
  }

  @Post('zip/preview')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 32 * 1024 * 1024 } }))
  previewZip(@UploadedFile() file: UploadedCanvasFile) {
    return this.canvases.previewZip(file);
  }

  @Get(':canvasId')
  get(@Param('canvasId', ParseUUIDPipe) canvasId: string) {
    return this.canvases.get(canvasId);
  }

  @Patch(':canvasId')
  update(@Param('canvasId', ParseUUIDPipe) canvasId: string, @Body() dto: UpdateBrainCanvasDto) {
    return this.canvases.updateCanvas(canvasId, dto);
  }

  @Delete(':canvasId')
  remove(@Param('canvasId', ParseUUIDPipe) canvasId: string) {
    return this.canvases.removeCanvas(canvasId);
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

  @Patch(':canvasId/parts/:partId')
  updatePart(
    @Param('canvasId', ParseUUIDPipe) canvasId: string,
    @Param('partId', ParseUUIDPipe) partId: string,
    @Body() dto: UpdateBrainCanvasPartDto,
  ) {
    return this.canvases.updatePart(canvasId, partId, dto);
  }

  @Delete(':canvasId/parts/:partId')
  removePart(
    @Param('canvasId', ParseUUIDPipe) canvasId: string,
    @Param('partId', ParseUUIDPipe) partId: string,
  ) {
    return this.canvases.removePart(canvasId, partId);
  }

  @Patch(':canvasId/files/:fileId')
  updateFile(
    @Param('canvasId', ParseUUIDPipe) canvasId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Body() dto: UpdateBrainCanvasFileDto,
  ) {
    return this.canvases.updateFile(canvasId, fileId, dto);
  }

  @Delete(':canvasId/files/:fileId')
  removeFile(
    @Param('canvasId', ParseUUIDPipe) canvasId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    return this.canvases.removeFile(canvasId, fileId);
  }

  @Post(':canvasId/zip')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 32 * 1024 * 1024 } }))
  acceptZip(
    @CurrentUser('id') actorId: string,
    @Param('canvasId', ParseUUIDPipe) canvasId: string,
    @UploadedFile() file: UploadedCanvasFile,
    @Body('matches') matches?: string,
  ) {
    let dto: AcceptBrainCanvasZipDto | undefined;
    if (matches) {
      try {
        dto = { matches: JSON.parse(matches) };
      } catch {
        throw new BadRequestException('The zip match list could not be read.');
      }
    }
    return this.canvases.acceptZip(canvasId, actorId, file, dto);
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

@ApiTags('Brain')
@ApiBearerAuth()
@UseGuards(BrandAccessGuard)
@Controller('brands/:brandId/brain/canvas')
export class BrandBrainCanvasController {
  constructor(private readonly canvases: BrainCanvasService) {}

  @Get()
  canvas(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.canvases.getForBrand(brandId);
  }

  @Get('parts/:partId')
  part(
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Param('partId', ParseUUIDPipe) partId: string,
  ) {
    return this.canvases.getPartForBrand(brandId, partId);
  }
}
