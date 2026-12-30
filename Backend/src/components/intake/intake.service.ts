import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { QUESTIONS } from '../../database/seed/brain95';

export const questionKeys = (session: IntakeSessionEntity) => session.questionKeys ?? QUESTIONS.map(question => question.key);
const currentQuestions = (session: IntakeSessionEntity) => ({ key: In(questionKeys(session)) });
import { BrandMembershipEntity } from '../../database/brand.entity';
import { QuestionEntity, QuestionSectionEntity } from '../../database/catalog.entity';
import { IntakeAnswerEntity, IntakeSessionEntity } from '../../database/intake.entity';
import { isBrandOwnerRole } from '../../helper/access';
import { AppendIntakeNoteDto, SaveIntakeAnswerDto } from './intake.dto';

function answerText(value: { text?: string } | null | undefined) {
  return value?.text?.trim() ?? '';
}

@Injectable()
export class IntakeService {
  constructor(
    @InjectRepository(IntakeSessionEntity) private readonly sessions: Repository<IntakeSessionEntity>,
    @InjectRepository(IntakeAnswerEntity) private readonly answers: Repository<IntakeAnswerEntity>,
    @InjectRepository(QuestionSectionEntity) private readonly sections: Repository<QuestionSectionEntity>,
    @InjectRepository(QuestionEntity) private readonly questions: Repository<QuestionEntity>,
    @InjectRepository(BrandMembershipEntity) private readonly memberships: Repository<BrandMembershipEntity>,
  ) {}

  async page(brandId: string) {
    const session = await this.ensureSession(brandId);
    const questions = await this.questions.find({ where: currentQuestions(session), order: { orderIndex: 'ASC' } });
    const sections = await this.sections.find({ where: { id: In([...new Set(questions.map(q => q.sectionId))]) }, order: { orderIndex: 'ASC' } });
    const saved = await this.answers.find({ where: { sessionId: session.id } });
    const answers: Record<string, string> = {};
    for (const answer of saved) {
      const text = answerText(answer.value);
      if (text && questions.some(question => question.id === answer.questionId)) answers[answer.questionId] = text;
    }
    return {
      session: this.publicSession(session),
      sections: sections.map((section) => ({
        id: section.id,
        key: section.key,
        title: section.title,
        description: section.description,
        orderIndex: section.orderIndex,
        isRequired: section.isRequired,
        questions: questions
          .filter((question) => question.sectionId === section.id)
          .map((question) => ({
            id: question.id,
            sectionId: question.sectionId,
            key: question.key,
            questionText: question.questionText,
            helpText: question.helpText,
            inputType: question.inputType,
            isRequired: question.isRequired,
            orderIndex: question.orderIndex,
            validationSchema: question.validationSchema,
          })),
      })),
      answers,
    };
  }

  async workspace(brandId: string) {
    const session = await this.ensureSession(brandId);
    const questions = await this.questions.find({ where: currentQuestions(session) });
    const sections = await this.sections.find({ where: { id: In([...new Set(questions.map(q => q.sectionId))]) }, order: { orderIndex: 'ASC' } });
    const saved = await this.answers.find({ where: { sessionId: session.id } });
    const filled = new Set(saved.filter((answer) => answerText(answer.value)).map((answer) => answer.questionId));
    return {
      session: this.publicSession(session),
      sections: sections.map((section) => {
        const owned = questions.filter((question) => question.sectionId === section.id);
        const answeredCount = owned.filter((question) => filled.has(question.id)).length;
        return {
          key: section.key,
          title: section.title,
          orderIndex: section.orderIndex,
          questionCount: owned.length,
          answeredCount,
        };
      }),
    };
  }

  async section(brandId: string, sectionKey: string) {
    const session = await this.ensureSession(brandId);
    const section = await this.sections
      .createQueryBuilder('section')
      .where('LOWER(section.key) = LOWER(:key)', { key: sectionKey })
      .andWhere('section.id IN (SELECT section_id FROM questions WHERE key IN (:...keys))', { keys: questionKeys(session) })
      .getOne();
    if (!section) throw new NotFoundException('Resource not found');
    const questions = await this.questions.find({
      where: { sectionId: section.id, ...currentQuestions(session) },
      order: { orderIndex: 'ASC' },
    });
    const saved = questions.length
      ? await this.answers
          .createQueryBuilder('answer')
          .where('answer.sessionId = :sessionId', { sessionId: session.id })
          .andWhere('answer.questionId IN (:...ids)', { ids: questions.map((question) => question.id) })
          .getMany()
      : [];
    const byQuestion = new Map(saved.map((answer) => [answer.questionId, answerText(answer.value)]));
    return {
      session: this.publicSession(session),
      section: { key: section.key, title: section.title, orderIndex: section.orderIndex },
      questions: questions.map((question) => ({
        id: question.id,
        key: question.key,
        questionText: question.questionText,
        helpText: question.helpText,
        inputType: question.inputType,
        orderIndex: question.orderIndex,
        answer: byQuestion.get(question.id) ?? '',
      })),
    };
  }

  async save(brandId: string, userId: string, dto: SaveIntakeAnswerDto) {
    await this.assertCanEdit(brandId, userId);
    const session = await this.ensureSession(brandId);
    const text = dto.value.trim();
    const question = await this.questions.findOne({ where: { id: dto.questionId, ...currentQuestions(session) } });
    if (!question) throw new NotFoundException('Resource not found');
    await this.sessions.manager.transaction(async manager => {
      const current = await manager.findOneOrFail(IntakeSessionEntity, { where: { id: session.id, brandId }, lock: { mode: 'pessimistic_write' } });
      let answer = await manager.findOne(IntakeAnswerEntity, { where: { sessionId: current.id, questionId: question.id } });
      if (dto.expectedText !== undefined && answerText(answer?.value) !== dto.expectedText.trim())
        throw new ConflictException('This answer changed while you were editing. Reload before saving.');
      if (!answer) answer = manager.create(IntakeAnswerEntity, { sessionId: current.id, questionId: question.id });
      // Explicit manual edits become the new baseline and detach old note contributions.
      answer.value = { text };
      answer.updatedBy = userId;
      await manager.save(answer);
    });
    const completionPercent = await this.refreshCompletion(session);
    return { questionId: question.id, value: text, completionPercent };
  }

  async appendNote(brandId: string, userId: string, dto: AppendIntakeNoteDto) {
    await this.assertCanEdit(brandId, userId);
    const text = dto.note.trim();
    if (!text) throw new ConflictException('Enter a note first');
    const session = await this.ensureSession(brandId);
    await this.sessions.manager.transaction(async manager => {
      const current = await manager.findOneOrFail(IntakeSessionEntity, {
        where: { id: session.id, brandId }, lock: { mode: 'pessimistic_write' },
      });
      const questions = await manager.find(QuestionEntity, {
        where: { ...currentQuestions(session), id: In(dto.questionIds) },
      });
      if (questions.length !== dto.questionIds.length) throw new NotFoundException('Question not found');
      for (const question of questions) {
        const [answer] = await manager.query(`
          INSERT INTO intake_answers (session_id, question_id, value, updated_by)
          VALUES ($1, $2, jsonb_build_object('text', $3::text), $4)
          ON CONFLICT (session_id, question_id) DO UPDATE SET
            value = jsonb_build_object('text', CASE
              WHEN position($3::text in coalesce(intake_answers.value->>'text', '')) > 0
                THEN intake_answers.value->>'text'
              ELSE concat_ws(E'\\n\\n', nullif(btrim(intake_answers.value->>'text'), ''), $3::text)
            END), updated_by = $4, updated_at = now()
          RETURNING value
        `, [current.id, question.id, text, userId]);
        if (answer.value.text.length > 20000) throw new ConflictException('The combined answer exceeds 20000 characters');
      }
    });
    const completionPercent = await this.refreshCompletion(session);
    return { questionIds: dto.questionIds, completionPercent };
  }

  async submit(brandId: string, userId: string) {
    await this.assertCanEdit(brandId, userId);
    const session = await this.ensureSession(brandId);
    this.assertEditable(session);
    const completionPercent = await this.refreshCompletion(session);
    if (completionPercent < 100) throw new ConflictException('Answer every question before submitting');
    session.status = 'SUBMITTED';
    session.lockedAt = new Date();
    session.lockedBy = userId;
    session.completionPercent = 100;
    await this.sessions.save(session);
    return this.publicSession(session);
  }

  private async assertCanEdit(brandId: string, userId: string) {
    const membership = await this.memberships.findOne({ where: { brandId, userId, status: 'ACTIVE' } });
    if (membership && !isBrandOwnerRole(membership.role))
      throw new ForbiddenException('Only the brand owner can edit the questionnaire.');
  }

  private assertEditable(session: IntakeSessionEntity) {
    if (session.status !== 'DRAFT') throw new ConflictException('This questionnaire is already submitted');
  }

  private async ensureSession(brandId: string) {
    const existing = await this.sessions.findOne({ where: { brandId }, order: { createdAt: 'DESC' } });
    if (existing) return existing;
    const created = await this.sessions.save(this.sessions.create({ brandId, status: 'DRAFT', completionPercent: 0 }));
    // Reload database-assigned question keys so the very first page also uses
    // the shared admin bank instead of the legacy seed fallback.
    return this.sessions.findOneOrFail({ where: { id: created.id } });
  }

  private async refreshCompletion(session: IntakeSessionEntity) {
    const total = await this.questions.count({ where: currentQuestions(session) });
    const filled = total
      ? await this.answers
          .createQueryBuilder('answer')
          .innerJoin(QuestionEntity, 'question', 'question.id = answer.questionId')
          .where('answer.sessionId = :sessionId', { sessionId: session.id })
          .andWhere('question.key IN (:...keys)', { keys: questionKeys(session) })
          .andWhere(`COALESCE(answer.value ->> 'text', '') <> ''`)
          .getCount()
      : 0;
    const completionPercent = total ? Math.round((filled / total) * 100) : 0;
    if (session.completionPercent !== completionPercent) {
      session.completionPercent = completionPercent;
      await this.sessions.update(session.id, { completionPercent });
    }
    return completionPercent;
  }

  private publicSession(session: IntakeSessionEntity) {
    return {
      id: session.id,
      brandId: session.brandId,
      status: session.status,
      completionPercent: session.completionPercent,
      lockedAt: session.lockedAt?.toISOString() ?? null,
    };
  }
}
