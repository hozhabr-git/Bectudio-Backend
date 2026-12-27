"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrainCanvasService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const brand_entity_1 = require("../../database/brand.entity");
const brain_canvas_entity_1 = require("../../database/brain-canvas.entity");
const brain_service_1 = require("../brain/brain.service");
const canvas_parts_1 = require("./canvas-parts");
const extract_text_1 = require("./extract-text");
const zip_entries_1 = require("./zip-entries");
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_ZIP_BYTES = 32 * 1024 * 1024;
function extractedText(file) {
    return (0, extract_text_1.extractReadableText)(file.originalname, file.mimetype, file.buffer);
}
function mimeFromName(fileName) {
    if (/\.txt$/i.test(fileName))
        return 'text/plain';
    if (/\.(md|markdown)$/i.test(fileName))
        return 'text/markdown';
    if (/\.csv$/i.test(fileName))
        return 'text/csv';
    if (/\.json$/i.test(fileName))
        return 'application/json';
    if (/\.html?$/i.test(fileName))
        return 'text/html';
    if (/\.pdf$/i.test(fileName))
        return 'application/pdf';
    if (/\.docx$/i.test(fileName))
        return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    return 'application/octet-stream';
}
let BrainCanvasService = class BrainCanvasService {
    canvases;
    parts;
    files;
    assignments;
    syncs;
    brands;
    brain;
    constructor(canvases, parts, files, assignments, syncs, brands, brain) {
        this.canvases = canvases;
        this.parts = parts;
        this.files = files;
        this.assignments = assignments;
        this.syncs = syncs;
        this.brands = brands;
        this.brain = brain;
    }
    async list() {
        const canvases = await this.canvases.find({ order: { createdAt: 'DESC' } });
        return Promise.all(canvases.map((canvas) => this.publicCanvas(canvas)));
    }
    async create(actorId, dto) {
        const canvas = await this.canvases.save(this.canvases.create({ name: dto.name, createdBy: actorId }));
        return this.publicCanvas(canvas);
    }
    async ensure(actorId, dto) {
        const existing = await this.canvases.findOne({ where: { name: dto.name } });
        if (existing)
            return this.publicCanvas(existing);
        return this.create(actorId, dto);
    }
    async get(canvasId) {
        return this.publicCanvas(await this.requireCanvas(canvasId));
    }
    async getForBrand(brandId) {
        const canvas = await this.canvasForBrand(brandId);
        return canvas ? this.publicCanvas(canvas) : null;
    }
    async getPartForBrand(brandId, partId) {
        const canvas = await this.canvasForBrand(brandId);
        if (!canvas)
            throw new common_1.NotFoundException('Resource not found');
        const part = await this.parts.findOne({ where: { id: partId, canvasId: canvas.id } });
        if (!part)
            throw new common_1.NotFoundException('Resource not found');
        const files = await this.files.find({
            where: { canvasId: canvas.id, partId: part.id },
            order: { createdAt: 'ASC' },
        });
        return {
            id: part.id,
            name: part.name,
            canvasId: canvas.id,
            canvasName: canvas.name,
            files: files.map((file) => {
                const text = file.extractedText || (0, extract_text_1.extractReadableText)(file.fileName, file.mimeType, file.content);
                return {
                    id: file.id,
                    fileName: file.fileName,
                    mimeType: file.mimeType,
                    byteSize: file.byteSize,
                    hasText: Boolean(text),
                    text,
                    createdAt: file.createdAt.toISOString(),
                };
            }),
        };
    }
    previewZip(file) {
        const preview = this.matchZip(this.zipFiles(file), []);
        return {
            files: [
                ...preview.matched.map((item) => ({ ...item, partName: item.partName })),
                ...preview.unmatched.map((item) => ({ ...item, partName: null })),
            ],
            matched: preview.matched,
            unmatched: preview.unmatched,
        };
    }
    async acceptZip(canvasId, actorId, file, dto) {
        const canvas = await this.requireCanvas(canvasId);
        const entries = this.zipFiles(file);
        const byPath = new Map(entries.map((entry) => [entry.path, entry]));
        const matches = dto?.matches?.length
            ? dto.matches
            : this.matchZip(entries, (await this.parts.find({ where: { canvasId } })).map((part) => part.name)).matched;
        if (!matches.length)
            throw new common_1.BadRequestException('Confirm at least one matched canvas file.');
        const accepted = [];
        for (const match of matches) {
            if (!match.path?.trim() || !match.fileName?.trim() || !match.partName?.trim())
                throw new common_1.BadRequestException('Each confirmed file needs a name and a canvas part.');
            const entry = byPath.get(match.path);
            if (!entry)
                throw new common_1.BadRequestException(`The zip file no longer contains ${match.path}.`);
            if (entry.content.length > MAX_FILE_BYTES)
                throw new common_1.BadRequestException(`${match.fileName} must be 8 MB or smaller.`);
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
    async updateCanvas(canvasId, dto) {
        const canvas = await this.requireCanvas(canvasId);
        if (dto.name)
            canvas.name = dto.name;
        await this.canvases.save(canvas);
        return this.publicCanvas(canvas);
    }
    async removeCanvas(canvasId) {
        await this.requireCanvas(canvasId);
        const files = await this.files.find({ where: { canvasId } });
        for (const file of files)
            await this.removeSyncedSources(file.id);
        await this.canvases.delete({ id: canvasId });
        return { id: canvasId };
    }
    async updatePart(canvasId, partId, dto) {
        await this.requireCanvas(canvasId);
        const part = await this.parts.findOne({ where: { id: partId, canvasId } });
        if (!part)
            throw new common_1.NotFoundException('Resource not found');
        const clash = await this.parts.findOne({ where: { canvasId, name: dto.name } });
        if (clash && clash.id !== part.id)
            throw new common_1.BadRequestException('That canvas part already exists.');
        part.name = dto.name;
        await this.parts.save(part);
        return this.publicCanvas(await this.requireCanvas(canvasId));
    }
    async removePart(canvasId, partId) {
        await this.requireCanvas(canvasId);
        const part = await this.parts.findOne({ where: { id: partId, canvasId } });
        if (!part)
            throw new common_1.NotFoundException('Resource not found');
        const files = await this.files.find({ where: { canvasId, partId } });
        for (const file of files)
            await this.removeSyncedSources(file.id);
        await this.parts.delete({ id: partId });
        return this.publicCanvas(await this.requireCanvas(canvasId));
    }
    async updateFile(canvasId, fileId, dto) {
        await this.requireCanvas(canvasId);
        const file = await this.files.findOne({ where: { id: fileId, canvasId } });
        if (!file)
            throw new common_1.NotFoundException('Resource not found');
        if (dto.fileName)
            file.fileName = dto.fileName;
        if (dto.partName) {
            let part = await this.parts.findOne({ where: { canvasId, name: dto.partName } });
            if (!part)
                part = await this.parts.save(this.parts.create({ canvasId, name: dto.partName }));
            file.partId = part.id;
        }
        await this.files.save(file);
        return this.publicCanvas(await this.requireCanvas(canvasId));
    }
    async removeFile(canvasId, fileId) {
        await this.requireCanvas(canvasId);
        const file = await this.files.findOne({ where: { id: fileId, canvasId } });
        if (!file)
            throw new common_1.NotFoundException('Resource not found');
        await this.removeSyncedSources(file.id);
        await this.files.delete({ id: fileId });
        const remaining = await this.files.count({ where: { canvasId, partId: file.partId } });
        if (!remaining)
            await this.parts.delete({ id: file.partId });
        return this.publicCanvas(await this.requireCanvas(canvasId));
    }
    async addFile(canvasId, actorId, partName, file) {
        const canvas = await this.requireCanvas(canvasId);
        const name = partName.trim();
        if (!name)
            throw new common_1.BadRequestException('Choose a canvas part.');
        if (name.length > 120)
            throw new common_1.BadRequestException('The canvas part name is too long.');
        if (!file?.buffer?.length)
            throw new common_1.BadRequestException('Upload a file for this canvas part.');
        if (file.size > MAX_FILE_BYTES || file.buffer.length > MAX_FILE_BYTES)
            throw new common_1.BadRequestException('The file must be 8 MB or smaller.');
        let part = await this.parts.findOne({ where: { canvasId, name } });
        if (!part)
            part = await this.parts.save(this.parts.create({ canvasId, name }));
        const stored = await this.files.save(this.files.create({
            canvasId,
            partId: part.id,
            fileName: file.originalname.slice(0, 255) || 'upload',
            mimeType: (file.mimetype || 'application/octet-stream').slice(0, 120),
            byteSize: file.buffer.length,
            content: file.buffer,
            extractedText: extractedText(file),
        }));
        const assigned = await this.assignments.find({ where: { canvasId } });
        for (const row of assigned)
            await this.syncFile(stored, row.brandId, actorId);
        return this.publicCanvas(canvas);
    }
    async assignBrands(canvasId, actorId, dto) {
        const canvas = await this.requireCanvas(canvasId);
        const brandIds = [...new Set(dto.brandIds)];
        const brands = await this.brands.find({ where: { id: (0, typeorm_2.In)(brandIds) } });
        if (brands.length !== brandIds.length)
            throw new common_1.NotFoundException('One of the selected brands was not found.');
        await this.assignments.delete({ canvasId });
        await this.assignments.save(brandIds.map((brandId) => this.assignments.create({ canvasId, brandId })));
        const files = await this.files.find({ where: { canvasId } });
        for (const brandId of brandIds) {
            for (const file of files)
                await this.syncFile(file, brandId, actorId);
        }
        return this.publicCanvas(canvas);
    }
    async syncFile(file, brandId, actorId) {
        if (!file.extractedText)
            return;
        const existing = await this.syncs.findOne({ where: { fileId: file.id, brandId } });
        if (existing)
            return;
        const part = await this.parts.findOne({ where: { id: file.partId } });
        const title = `${part?.name ?? 'Canvas'} · ${file.fileName}`.slice(0, 200);
        const source = await this.brain.addSource(brandId, actorId, { title, text: file.extractedText });
        await this.syncs.save(this.syncs.create({
            fileId: file.id,
            brandId,
            knowledgeFileId: source.id,
        }));
    }
    zipFiles(file) {
        if (!file?.buffer?.length)
            throw new common_1.BadRequestException('Upload a zip file.');
        if (file.size > MAX_ZIP_BYTES || file.buffer.length > MAX_ZIP_BYTES)
            throw new common_1.BadRequestException('The zip file must be 32 MB or smaller.');
        const zipName = file.originalname.toLowerCase();
        const zipMime = (file.mimetype || '').toLowerCase();
        if (!zipName.endsWith('.zip') && zipMime !== 'application/zip' && zipMime !== 'application/x-zip-compressed')
            throw new common_1.BadRequestException('Upload a zip file that contains the canvas files.');
        try {
            return (0, zip_entries_1.readZipEntries)(file.buffer);
        }
        catch (error) {
            throw new common_1.BadRequestException(error instanceof Error ? error.message : 'The zip file could not be read.');
        }
    }
    matchZip(entries, extraParts) {
        const matched = [];
        const unmatched = [];
        for (const entry of entries) {
            const partName = (0, canvas_parts_1.matchCanvasPart)(entry.path, extraParts);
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
    async removeSyncedSources(fileId) {
        const syncs = await this.syncs.find({ where: { fileId } });
        for (const sync of syncs) {
            if (!sync.knowledgeFileId)
                continue;
            await this.files.manager.query('DELETE FROM knowledge_chunks WHERE knowledge_file_id = $1', [sync.knowledgeFileId]);
            await this.files.manager.query('DELETE FROM knowledge_files WHERE id = $1', [sync.knowledgeFileId]);
        }
        await this.syncs.delete({ fileId });
    }
    async canvasForBrand(brandId) {
        const assignments = await this.assignments.find({
            where: { brandId },
            order: { createdAt: 'DESC' },
        });
        if (!assignments.length)
            return null;
        return this.canvases.findOne({ where: { id: assignments[0].canvasId } });
    }
    async requireCanvas(canvasId) {
        const canvas = await this.canvases.findOne({ where: { id: canvasId } });
        if (!canvas)
            throw new common_1.NotFoundException('Resource not found');
        return canvas;
    }
    async publicCanvas(canvas) {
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
};
exports.BrainCanvasService = BrainCanvasService;
exports.BrainCanvasService = BrainCanvasService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(brain_canvas_entity_1.BrainCanvasEntity)),
    __param(1, (0, typeorm_1.InjectRepository)(brain_canvas_entity_1.BrainCanvasPartEntity)),
    __param(2, (0, typeorm_1.InjectRepository)(brain_canvas_entity_1.BrainCanvasFileEntity)),
    __param(3, (0, typeorm_1.InjectRepository)(brain_canvas_entity_1.BrainCanvasBrandEntity)),
    __param(4, (0, typeorm_1.InjectRepository)(brain_canvas_entity_1.BrainCanvasSyncEntity)),
    __param(5, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        brain_service_1.BrainService])
], BrainCanvasService);
//# sourceMappingURL=brain-canvas.service.js.map