import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { IntakeAnswerEntity, IntakeSessionEntity } from '../../database/intake.entity';
import { QuestionEntity } from '../../database/catalog.entity';
import { questionKeys } from './intake.service';
import { ProcessOwnerNoteDto, SaveOwnerNoteDto } from './owner-notes.dto';
import { updateNoteContribution } from './note-contributions';

const normalized = (text: string) => text.replace(/\s+/g, ' ').trim();
const publicColumns = `id, brand_id AS "brandId", text, source, source_text AS "sourceText", attachments, matches, status, error, reply, revision, created_at AS "createdAt", updated_at AS "updatedAt"`;

@Injectable()
export class OwnerNotesService {
  constructor(private readonly db: DataSource) {}

  async list(brandId: string, offset = 0) {
    if (offset < 0 || offset > 100000) throw new BadRequestException('Invalid offset');
    const listColumns = publicColumns.replace('matches,', "(SELECT coalesce(jsonb_agg(item - 'before' - 'after'),'[]'::jsonb) FROM jsonb_array_elements(matches) item) AS matches,");
    const items = await this.db.query(`SELECT ${listColumns} FROM brand_owner_notes WHERE brand_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50 OFFSET $2`, [brandId, offset]);
    const [count] = await this.db.query(`SELECT count(*)::int AS total FROM brand_owner_notes WHERE brand_id=$1`, [brandId]);
    return { items, total: count.total };
  }
  async get(brandId: string, id: string) {
    const [note] = await this.db.query(`SELECT ${publicColumns} FROM brand_owner_notes WHERE brand_id=$1 AND id=$2`, [brandId, id]);
    if (!note) throw new NotFoundException('Note not found');
    return note;
  }
  private async lockSession(manager: EntityManager, brandId: string) {
    const session = await manager.findOne(IntakeSessionEntity, { where: { brandId }, order: { createdAt: 'DESC' }, lock: { mode: 'pessimistic_write' } });
    if (!session) throw new NotFoundException('Questionnaire not found');
    return session;
  }
  private async removeContributions(manager: EntityManager, session: IntakeSessionEntity, id: string, actor: string) {
    const answers = await manager.find(IntakeAnswerEntity, { where: { sessionId: session.id } });
    for (const answer of answers) {
      if (!answer.value?.ownerNoteContributions?.some(item => item.noteId === id)) continue;
      answer.value = updateNoteContribution(answer.value, id);
      answer.updatedBy = actor;
      await manager.save(answer);
    }
  }
  private async completion(manager: EntityManager, session: IntakeSessionEntity) {
    const keys = questionKeys(session);
    const [row] = await manager.query(`SELECT count(*)::int AS filled FROM intake_answers a JOIN questions q ON q.id=a.question_id WHERE a.session_id=$1 AND q.key=ANY($2) AND btrim(coalesce(a.value->>'text',''))<>''`, [session.id, keys]);
    session.completionPercent = keys.length ? Math.round(row.filled / keys.length * 100) : 0;
    await manager.save(session);
    // Keep older home/admin consumers consistent with the durable history.
    await manager.query(`UPDATE brands SET owner_note=(SELECT coalesce(nullif(text,''),nullif(source_text,'')) FROM brand_owner_notes WHERE brand_id=$1 ORDER BY updated_at DESC,id DESC LIMIT 1), owner_note_updated_at=now() WHERE id=$1`, [session.brandId]);
  }
  async save(brandId: string, actor: string, dto: SaveOwnerNoteDto) {
    if (!dto.text.trim() && !dto.attachments.length) throw new BadRequestException('Enter a note or attach a file');
    if (new Set(dto.attachments.map(item => item.id)).size !== dto.attachments.length) throw new BadRequestException('Duplicate attachment');
    await this.db.transaction(async manager => {
      const session = await this.lockSession(manager, brandId);
      const [existing] = await manager.query(`SELECT * FROM brand_owner_notes WHERE id=$1 FOR UPDATE`, [dto.id]);
      if (existing) {
        if (existing.brand_id !== brandId) throw new NotFoundException('Note not found');
        if (existing.revision !== dto.revision) throw new ConflictException('This note changed. Reload before editing.');
        if (existing.session_id !== session.id) throw new ConflictException('This note belongs to an archived questionnaire');
        await this.removeContributions(manager, session, dto.id, actor);
        await manager.query(`UPDATE brand_owner_notes SET text=$2, source=$3, attachments=$4, source_text='', matches='[]', reply='', status='PENDING', error=NULL, revision=revision+1, updated_at=now() WHERE id=$1`, [dto.id, dto.text.trim(), dto.source, JSON.stringify(dto.attachments)]);
      } else {
        if (dto.revision !== 0) throw new NotFoundException('Note not found');
        await manager.query(`INSERT INTO brand_owner_notes (id,brand_id,session_id,created_by,text,source,attachments) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [dto.id, brandId, session.id, actor, dto.text.trim(), dto.source, JSON.stringify(dto.attachments)]);
      }
      await this.completion(manager, session);
    });
    return this.get(brandId, dto.id);
  }
  async process(brandId: string, actor: string, id: string, dto: ProcessOwnerNoteDto) {
    if (new Set(dto.matches.map(match => match.questionId)).size !== dto.matches.length) throw new BadRequestException('Duplicate question');
    if (dto.matches.reduce((total, match) => total + match.text.length, 0) > 60000) throw new BadRequestException('Too much matched text; split this note');
    for (const match of dto.matches) {
      if (match.operation) {
        if (typeof match.expectedText !== 'string' || !match.evidence?.trim() || !normalized(dto.sourceText).includes(normalized(match.evidence)))
          throw new BadRequestException('Commands require the current answer and an exact source instruction');
        if (match.operation === 'clear' ? match.text !== '' : !match.text.trim())
          throw new BadRequestException('Invalid command result');
      } else if (!match.text.trim() || !normalized(dto.sourceText).includes(normalized(match.text)))
        throw new BadRequestException('A matched answer must quote the submitted note or attachment');
    }
    await this.db.transaction(async manager => {
      const session = await this.lockSession(manager, brandId);
      const [note] = await manager.query(`SELECT * FROM brand_owner_notes WHERE brand_id=$1 AND id=$2 FOR UPDATE`, [brandId,id]);
      if (!note) throw new NotFoundException('Note not found');
      if (note.revision !== dto.revision || note.session_id !== session.id) throw new ConflictException('This note changed. Reload before processing.');
      if (note.status === 'APPLIED' || note.status === 'UNMATCHED') return; // safe request retry
      if (note.text && !normalized(dto.sourceText).includes(normalized(note.text))) throw new BadRequestException('The source must include the saved owner command');
      const questions = dto.matches.length ? await manager.find(QuestionEntity, { where: { id: In(dto.matches.map(m => m.questionId)), key: In(questionKeys(session)) } }) : [];
      if (questions.length !== dto.matches.length) throw new NotFoundException('Question not found');
      const matches = [];
      if (!dto.error) for (const match of dto.matches) {
        const question = questions.find(q => q.id === match.questionId)!;
        let answer = await manager.findOne(IntakeAnswerEntity, { where: { sessionId: session.id, questionId: question.id } });
        if (!answer) answer = manager.create(IntakeAnswerEntity, { sessionId: session.id, questionId: question.id });
        const before = answer.value?.text ?? '';
        if (match.expectedText !== undefined && before !== match.expectedText) throw new ConflictException('An answer changed during processing. Retry using the latest canvas.');
        answer.value = updateNoteContribution(answer.value, id, match.text, match.operation);
        if ((answer.value.text?.length ?? 0) > 20000) throw new ConflictException('The combined answer exceeds 20000 characters');
        answer.updatedBy = actor;
        await manager.save(answer);
        matches.push({ questionId: question.id, questionText: question.questionText, text: match.text, operation: match.operation ?? 'append', evidence: match.evidence, before, after: answer.value.text });
      }
      await manager.query(`UPDATE brand_owner_notes SET source_text=$3,matches=$4,status=$5,error=$6,reply=$7,updated_at=now() WHERE brand_id=$1 AND id=$2`, [brandId,id,dto.sourceText,JSON.stringify(matches),dto.error?'FAILED':matches.length?'APPLIED':'UNMATCHED',dto.error??null,dto.reply??'']);
      await this.completion(manager,session);
    });
    return this.get(brandId,id);
  }
  async delete(brandId: string, actor: string, id: string, revision: number) {
    return this.db.transaction(async manager => {
      const session = await this.lockSession(manager,brandId);
      const [note] = await manager.query(`SELECT * FROM brand_owner_notes WHERE brand_id=$1 AND id=$2 FOR UPDATE`, [brandId,id]);
      if (!note) throw new NotFoundException('Note not found');
      if (note.revision !== revision) throw new ConflictException('This note changed. Reload before deleting.');
      if (note.session_id === session.id) await this.removeContributions(manager,session,id,actor);
      await manager.query(`DELETE FROM brand_owner_notes WHERE brand_id=$1 AND id=$2`,[brandId,id]);
      await this.completion(manager,session);
      return { id, attachments: note.attachments };
    });
  }
}
