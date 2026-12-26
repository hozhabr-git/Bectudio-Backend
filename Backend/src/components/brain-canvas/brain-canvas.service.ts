import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BrandEntity } from '../../database/brand.entity';
import {
  BrainCanvasBrandEntity,
  BrainCanvasEntity,
  BrainCanvasFileEntity,
  BrainCanvasPartEntity,
  BrainCanvasSyncEntity,
} from '../../database/brain-canvas.entity';
import { BrainService } from '../brain/brain.service';
import { AssignBrainCanvasBrandsDto, CreateBrainCanvasDto } from './brain-canvas.dto';

const MAX_FILE_BYTES = 8 * 1024 * 1024;

type UploadedCanvasFile = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};

function looksLikeText(fileName: string, mimeType: string) {
  const mime = mimeType.toLowerCase();
  if (mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml') return true;
  return /\.(txt|md|markdown|csv|json|xml|html)$/i.test(fileName);
}

function extractedText(file: UploadedCanvasFile) {
  if (!looksLikeText(file.originalname, file.mimetype)) return null;
  const text = file.buffer.toString('utf8').replace(/\u0000/g, '').trim();
  return text.length ? text.slice(0, 6000) : null;
}

@Injectable()
export class BrainCanvasService {
  constructor(
    @InjectRepository(BrainCanvasEntity) private readonly canvases: Repository<BrainCanvasEntity>,
    @InjectRepository(BrainCanvasPartEntity) private readonly parts: Repository<BrainCanvasPartEntity>,
    @InjectRepository(BrainCanvasFileEntity) private readonly files: Repository<BrainCanvasFileEntity>,
    @InjectRepository(BrainCanvasBrandEntity) private readonly assignments: Repository<BrainCanvasBrandEntity>,
    @InjectRepository(BrainCanvasSyncEntity) private readonly syncs: Repository<BrainCanvasSyncEntity>,
    @InjectRepository(BrandEntity) private readonly brands: Repository<BrandEntity>,
    private readonly brain: BrainService,
  ) {}

  async list() {
    const canvases = await this.canvases.find({ order: { createdAt: 'DESC' } });
    return Promise.all(canvases.map((canvas) => this.publicCanvas(canvas)));
  }

  async create(actorId: string, dto: CreateBrainCanvasDto) {
    const canvas = await this.canvases.save(this.canvases.create({ name: dto.name, createdBy: actorId }));
    return this.publicCanvas(canvas);
  }

  async addFile(canvasId: string, actorId: string, partName: string, file: UploadedCanvasFile | undefined) {
    const canvas = await this.requireCanvas(canvasId);
    const name = partName.trim();
    if (!name) throw new BadRequestException('Choose a canvas part.');
    if (name.length > 120) throw new BadRequestException('The canvas part name is too long.');
    if (!file?.buffer?.length) throw new BadRequestException('Upload a file for this canvas part.');
    if (file.size > MAX_FILE_BYTES || file.buffer.length > MAX_FILE_BYTES)
      throw new BadRequestException('The file must be 8 MB or smaller.');
    let part = await this.parts.findOne({ where: { canvasId, name } });
    if (!part) part = await this.parts.save(this.parts.create({ canvasId, name }));
    const stored = await this.files.save(
      this.files.create({
        canvasId,
        partId: part.id,
        fileName: file.originalname.slice(0, 255) || 'upload',
        mimeType: (file.mimetype || 'application/octet-stream').slice(0, 120),
        byteSize: file.buffer.length,
        content: file.buffer,
        extractedText: extractedText(file),
      }),
    );
    const assigned = await this.assignments.find({ where: { canvasId } });
    for (const row of assigned) await this.syncFile(stored, row.brandId, actorId);
    return this.publicCanvas(canvas);
  }

  async assignBrands(canvasId: string, actorId: string, dto: AssignBrainCanvasBrandsDto) {
    const canvas = await this.requireCanvas(canvasId);
    const brandIds = [...new Set(dto.brandIds)];
    const brands = await this.brands.find({ where: { id: In(brandIds) } });
    if (brands.length !== brandIds.length) throw new NotFoundException('One of the selected brands was not found.');
    await this.assignments.delete({ canvasId });
    await this.assignments.save(brandIds.map((brandId) => this.assignments.create({ canvasId, brandId })));
    const files = await this.files.find({ where: { canvasId } });
    for (const brandId of brandIds) {
      for (const file of files) await this.syncFile(file, brandId, actorId);
    }
    return this.publicCanvas(canvas);
  }

  private async syncFile(file: BrainCanvasFileEntity, brandId: string, actorId: string) {
    if (!file.extractedText) return;
    const existing = await this.syncs.findOne({ where: { fileId: file.id, brandId } });
    if (existing) return;
    const part = await this.parts.findOne({ where: { id: file.partId } });
    const title = `${part?.name ?? 'Canvas'} · ${file.fileName}`.slice(0, 200);
    const source = await this.brain.addSource(brandId, actorId, { title, text: file.extractedText });
    await this.syncs.save(
      this.syncs.create({
        fileId: file.id,
        brandId,
        knowledgeFileId: source.id,
      }),
    );
  }

  private async requireCanvas(canvasId: string) {
    const canvas = await this.canvases.findOne({ where: { id: canvasId } });
    if (!canvas) throw new NotFoundException('Resource not found');
    return canvas;
  }

  private async publicCanvas(canvas: BrainCanvasEntity) {
    const [parts, files, brands] = await Promise.all([
      this.parts.find({ where: { canvasId: canvas.id }, order: { createdAt: 'ASC' } }),
      this.files.find({
        where: { canvasId: canvas.id },
        order: { createdAt: 'ASC' },
        select: ['id', 'canvasId', 'partId', 'fileName', 'mimeType', 'byteSize', 'extractedText', 'createdAt'],
      }),
      this.assignments.find({ where: { canvasId: canvas.id } }),
    ]);
    return {
      id: canvas.id,
      name: canvas.name,
      createdAt: canvas.createdAt.toISOString(),
      brandIds: brands.map((row) => row.brandId),
      parts: parts.map((part) => ({
        id: part.id,
        name: part.name,
        files: files
          .filter((file) => file.partId === part.id)
          .map((file) => ({
            id: file.id,
            fileName: file.fileName,
            mimeType: file.mimeType,
            byteSize: file.byteSize,
            hasText: Boolean(file.extractedText),
            createdAt: file.createdAt.toISOString(),
          })),
      })),
    };
  }
}
