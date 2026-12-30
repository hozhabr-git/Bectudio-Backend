import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { deleteCanvasObject, objectStorageEnabled, readCanvasObject, writeCanvasObject } from '../../helper/object-storage';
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
import {
  AcceptBrainCanvasZipDto,
  AssignBrainCanvasBrandsDto,
  CreateBrainCanvasDto,
  UpdateBrainCanvasDto,
  UpdateBrainCanvasFileDto,
  UpdateBrainCanvasPartDto,
} from './brain-canvas.dto';
import { matchCanvasPart } from './canvas-parts';
import { extractReadableText } from './extract-text';
import { readZipEntries } from './zip-entries';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_ZIP_BYTES = 32 * 1024 * 1024;

type UploadedCanvasFile = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};

function extractedText(file: UploadedCanvasFile) {
  return extractReadableText(file.originalname, file.mimetype, file.buffer);
}

function mimeFromName(fileName: string) {
  if (/\.txt$/i.test(fileName)) return 'text/plain';
  if (/\.(md|markdown)$/i.test(fileName)) return 'text/markdown';
  if (/\.csv$/i.test(fileName)) return 'text/csv';
  if (/\.json$/i.test(fileName)) return 'application/json';
  if (/\.html?$/i.test(fileName)) return 'text/html';
  if (/\.pdf$/i.test(fileName)) return 'application/pdf';
  if (/\.docx$/i.test(fileName)) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return 'application/octet-stream';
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

  async ensure(actorId: string, dto: CreateBrainCanvasDto) {
    const existing = await this.canvases.findOne({ where: { name: dto.name } });
    if (existing) return this.publicCanvas(existing);
    return this.create(actorId, dto);
  }

  async get(canvasId: string) {
    return this.publicCanvas(await this.requireCanvas(canvasId));
  }

  async getForBrand(brandId: string) {
    const canvas = await this.canvasForBrand(brandId);
    return canvas ? this.publicCanvas(canvas) : null;
  }

  async getPartForBrand(brandId: string, partId: string) {
    const canvas = await this.canvasForBrand(brandId);
    if (!canvas) throw new NotFoundException('Resource not found');
    const part = await this.parts.findOne({ where: { id: partId, canvasId: canvas.id } });
    if (!part) throw new NotFoundException('Resource not found');
    const files = await this.files.find({
      where: { canvasId: canvas.id, partId: part.id },
      order: { createdAt: 'ASC' },
    });
    return {
      id: part.id,
      name: part.name,
      canvasId: canvas.id,
      canvasName: canvas.name,
      files: await Promise.all(files.map(async (file) => {
        const text = file.extractedText || extractReadableText(file.fileName, file.mimeType, file.storagePath ? await readCanvasObject(file.storagePath) : file.content ?? Buffer.alloc(0));
        return {
          id: file.id,
          fileName: file.fileName,
          mimeType: file.mimeType,
          byteSize: file.byteSize,
          hasText: Boolean(text),
          text,
          createdAt: file.createdAt.toISOString(),
        };
      })),
    };
  }

  previewZip(file: UploadedCanvasFile | undefined) {
    const preview = this.matchZip(this.zipFiles(file), []);
    return {
      files: [
        ...preview.matched.map((item) => ({ ...item, partName: item.partName })),
        ...preview.unmatched.map((item) => ({ ...item, partName: null as string | null })),
      ],
      matched: preview.matched,
      unmatched: preview.unmatched,
    };
  }

  async acceptZip(
    canvasId: string,
    actorId: string,
    file: UploadedCanvasFile | undefined,
    dto?: AcceptBrainCanvasZipDto,
  ) {
    const canvas = await this.requireCanvas(canvasId);
    const entries = this.zipFiles(file);
    const byPath = new Map(entries.map((entry) => [entry.path, entry]));
    const matches = dto?.matches?.length
      ? dto.matches
      : this.matchZip(entries, (await this.parts.find({ where: { canvasId } })).map((part) => part.name)).matched;
    if (!matches.length) throw new BadRequestException('Confirm at least one matched canvas file.');
    const accepted: Array<{ fileName: string; partName: string; path: string }> = [];
    for (const match of matches) {
      if (!match.path?.trim() || !match.fileName?.trim() || !match.partName?.trim())
        throw new BadRequestException('Each confirmed file needs a name and a canvas part.');
      const entry = byPath.get(match.path);
      if (!entry) throw new BadRequestException(`The zip file no longer contains ${match.path}.`);
      if (entry.content.length > MAX_FILE_BYTES)
        throw new BadRequestException(`${match.fileName} must be 8 MB or smaller.`);
      await this.addFile(canvasId, actorId, match.partName, {
        originalname: match.fileName,
        mimetype: mimeFromName(match.fileName),
        size: entry.content.length,
        buffer: entry.content,
      });
      accepted.push({ fileName: match.fileName, partName: match.partName, path: match.path });
    }
    return {
      ...(await this.publicCanvas(canvas)),
      accepted,
    };
  }

  async updateCanvas(canvasId: string, dto: UpdateBrainCanvasDto) {
    const canvas = await this.requireCanvas(canvasId);
    if (dto.name) canvas.name = dto.name;
    await this.canvases.save(canvas);
    return this.publicCanvas(canvas);
  }

  async removeCanvas(canvasId: string) {
    await this.requireCanvas(canvasId);
    const files = await this.files.find({ where: { canvasId } });
    for (const file of files) await this.removeSyncedSources(file.id);
    await this.canvases.delete({ id: canvasId });
    for (const file of files) if (file.storagePath) await deleteCanvasObject(file.storagePath);
    return { id: canvasId };
  }

  async updatePart(canvasId: string, partId: string, dto: UpdateBrainCanvasPartDto) {
    await this.requireCanvas(canvasId);
    const part = await this.parts.findOne({ where: { id: partId, canvasId } });
    if (!part) throw new NotFoundException('Resource not found');
    const clash = await this.parts.findOne({ where: { canvasId, name: dto.name } });
    if (clash && clash.id !== part.id) throw new BadRequestException('That canvas part already exists.');
    part.name = dto.name;
    await this.parts.save(part);
    return this.publicCanvas(await this.requireCanvas(canvasId));
  }

  async removePart(canvasId: string, partId: string) {
    await this.requireCanvas(canvasId);
    const part = await this.parts.findOne({ where: { id: partId, canvasId } });
    if (!part) throw new NotFoundException('Resource not found');
    const files = await this.files.find({ where: { canvasId, partId } });
    for (const file of files) await this.removeSyncedSources(file.id);
    await this.parts.delete({ id: partId });
    for (const file of files) if (file.storagePath) await deleteCanvasObject(file.storagePath);
    return this.publicCanvas(await this.requireCanvas(canvasId));
  }

  async updateFile(canvasId: string, fileId: string, dto: UpdateBrainCanvasFileDto) {
    await this.requireCanvas(canvasId);
    const file = await this.files.findOne({ where: { id: fileId, canvasId } });
    if (!file) throw new NotFoundException('Resource not found');
    if (dto.fileName) file.fileName = dto.fileName;
    if (dto.partName) {
      let part = await this.parts.findOne({ where: { canvasId, name: dto.partName } });
      if (!part) part = await this.parts.save(this.parts.create({ canvasId, name: dto.partName }));
      file.partId = part.id;
    }
    await this.files.save(file);
    return this.publicCanvas(await this.requireCanvas(canvasId));
  }

  async removeFile(canvasId: string, fileId: string) {
    await this.requireCanvas(canvasId);
    const file = await this.files.findOne({ where: { id: fileId, canvasId } });
    if (!file) throw new NotFoundException('Resource not found');
    await this.removeSyncedSources(file.id);
    await this.files.delete({ id: fileId });
    if (file.storagePath) await deleteCanvasObject(file.storagePath);
    const remaining = await this.files.count({ where: { canvasId, partId: file.partId } });
    if (!remaining) await this.parts.delete({ id: file.partId });
    return this.publicCanvas(await this.requireCanvas(canvasId));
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
    const fileId = randomUUID();
    const storagePath = objectStorageEnabled() ? `${canvasId}/${fileId}` : null;
    if (storagePath) await writeCanvasObject(storagePath, file.buffer, file.mimetype || 'application/octet-stream');
    const stored = await this.files.save(
      this.files.create({
        id: fileId,
        canvasId,
        partId: part.id,
        fileName: file.originalname.slice(0, 255) || 'upload',
        mimeType: (file.mimetype || 'application/octet-stream').slice(0, 120),
        byteSize: file.buffer.length,
        content: storagePath ? null : file.buffer,
        storagePath,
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

  private zipFiles(file: UploadedCanvasFile | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('Upload a zip file.');
    if (file.size > MAX_ZIP_BYTES || file.buffer.length > MAX_ZIP_BYTES)
      throw new BadRequestException('The zip file must be 32 MB or smaller.');
    const zipName = file.originalname.toLowerCase();
    const zipMime = (file.mimetype || '').toLowerCase();
    if (!zipName.endsWith('.zip') && zipMime !== 'application/zip' && zipMime !== 'application/x-zip-compressed')
      throw new BadRequestException('Upload a zip file that contains the canvas files.');
    try {
      return readZipEntries(file.buffer);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'The zip file could not be read.');
    }
  }

  private matchZip(entries: { path: string; content: Buffer }[], extraParts: string[]) {
    const matched: Array<{ fileName: string; partName: string; path: string; content: Buffer }> = [];
    const unmatched: Array<{ fileName: string; path: string }> = [];
    for (const entry of entries) {
      const partName = matchCanvasPart(entry.path, extraParts);
      const fileName = entry.path.split('/').pop() || entry.path;
      if (!partName) {
        unmatched.push({ fileName, path: entry.path });
        continue;
      }
      if (entry.content.length > MAX_FILE_BYTES) {
        unmatched.push({ fileName, path: entry.path });
        continue;
      }
      matched.push({ fileName, partName, path: entry.path, content: entry.content });
    }
    return {
      matched: matched.map(({ content, ...item }) => item),
      unmatched,
      files: matched,
    };
  }

  private async removeSyncedSources(fileId: string) {
    const syncs = await this.syncs.find({ where: { fileId } });
    for (const sync of syncs) {
      if (!sync.knowledgeFileId) continue;
      await this.files.manager.query('DELETE FROM knowledge_chunks WHERE knowledge_file_id = $1', [sync.knowledgeFileId]);
      await this.files.manager.query('DELETE FROM knowledge_files WHERE id = $1', [sync.knowledgeFileId]);
    }
    await this.syncs.delete({ fileId });
  }

  private async canvasForBrand(brandId: string) {
    const assignments = await this.assignments.find({
      where: { brandId },
      order: { createdAt: 'DESC' },
    });
    if (!assignments.length) return null;
    return this.canvases.findOne({ where: { id: assignments[0].canvasId } });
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
