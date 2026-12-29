import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DataSource, EntityManager } from "typeorm";
import { QUESTIONS } from "../../database/seed/brain95";
import {
  CreateBrainAttachmentDto,
  EditBrainAttachmentDto,
} from "./brain-attachments.dto";
const columns = `id,brand_id AS "brandId",question_id AS "questionId",title,kind,description,extracted_text AS "extractedText",file,revision,created_at AS "createdAt",updated_at AS "updatedAt"`;
@Injectable()
export class BrainAttachmentsService {
  constructor(private readonly db: DataSource) {}
  list(brandId: string) {
    return this.db.query(
      `SELECT ${columns} FROM brain_attachments WHERE brand_id=$1 ORDER BY created_at DESC,id`,
      [brandId],
    );
  }
  async get(brandId: string, id: string) {
    const [row] = await this.db.query(
      `SELECT ${columns} FROM brain_attachments WHERE brand_id=$1 AND id=$2`,
      [brandId, id],
    );
    if (!row) throw new NotFoundException("Attachment not found");
    return row;
  }
  private async validate(
    manager: EntityManager,
    brandId: string,
    dto: EditBrainAttachmentDto,
  ) {
    if (!dto.title.trim())
      throw new BadRequestException("Enter an attachment title");
    if (dto.questionId) {
      const [session] = await manager.query(
        "SELECT question_keys FROM intake_sessions WHERE brand_id=$1 ORDER BY created_at DESC LIMIT 1",
        [brandId],
      );
      const keys =
        session?.question_keys ?? QUESTIONS.map((question) => question.key);
      const [question] = await manager.query(
        "SELECT id FROM questions WHERE id=$1 AND key=ANY($2::text[])",
        [dto.questionId, keys],
      );
      if (!question)
        throw new BadRequestException(
          "Question does not belong to this brand canvas",
        );
    }
  }
  async create(brandId: string, actor: string, dto: CreateBrainAttachmentDto) {
    if (dto.id !== dto.file.id || dto.revision !== 1)
      throw new BadRequestException("Invalid attachment identity");
    await this.db.transaction(async (manager) => {
      await manager.query("SELECT id FROM brands WHERE id=$1 FOR UPDATE", [
        brandId,
      ]);
      await this.validate(manager, brandId, dto);
      const [{ count }] = await manager.query(
        "SELECT count(*)::int AS count FROM brain_attachments WHERE brand_id=$1",
        [brandId],
      );
      if (count >= 100)
        throw new ConflictException("This brand already has 100 attachments");
      const result = await manager.query(
        `INSERT INTO brain_attachments (id,brand_id,question_id,title,kind,description,extracted_text,file,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9) ON CONFLICT(id) DO NOTHING RETURNING id`,
        [
          dto.id,
          brandId,
          dto.questionId ?? null,
          dto.title.trim(),
          dto.kind,
          dto.description.trim(),
          dto.extractedText,
          JSON.stringify(dto.file),
          actor,
        ],
      );
      if (!result.length)
        throw new ConflictException("Attachment already exists");
    });
    return this.get(brandId, dto.id);
  }
  async edit(
    brandId: string,
    id: string,
    actor: string,
    dto: EditBrainAttachmentDto,
  ) {
    await this.db.transaction(async (manager) => {
      await this.validate(manager, brandId, dto);
      const rows = await manager.query(
        `UPDATE brain_attachments SET title=$4,kind=$5,description=$6,question_id=$7,revision=revision+1,updated_by=$8,updated_at=now() WHERE brand_id=$1 AND id=$2 AND revision=$3 RETURNING id`,
        [
          brandId,
          id,
          dto.revision,
          dto.title.trim(),
          dto.kind,
          dto.description.trim(),
          dto.questionId ?? null,
          actor,
        ],
      );
      if (!rows[0]?.length)
        throw new ConflictException(
          "Attachment changed. Refresh before editing.",
        );
    });
    return this.get(brandId, id);
  }
  async delete(brandId: string, id: string, revision: number) {
    const rows = await this.db.query(
      `DELETE FROM brain_attachments WHERE brand_id=$1 AND id=$2 AND revision=$3 RETURNING file`,
      [brandId, id, revision],
    );
    if (!rows[0]?.length)
      throw new ConflictException(
        "Attachment changed. Refresh before deleting.",
      );
    return rows[0][0];
  }
}
