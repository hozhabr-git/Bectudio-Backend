import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BrandMembershipEntity } from '../../database/brand.entity';
import { QuestionEntity, QuestionSectionEntity } from '../../database/catalog.entity';
import { IntakeAnswerEntity, IntakeSessionEntity } from '../../database/intake.entity';
import { isBrandOwnerRole } from '../../helper/access';
import { SaveIntakeAnswerDto } from './intake.dto';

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
    const sections = await this.sections.find({ order: { orderIndex: 'ASC' } });
    const questions = await this.questions.find({ order: { orderIndex: 'ASC' } });
    const saved = await this.answers.find({ where: { sessionId: session.id } });
    const answers: Record<string, string> = {};
    for (const answer of saved) {
      const text = answerText(answer.value);
      if (text) answers[answer.questionId] = text;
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
    const sections = await this.sections.find({ order: { orderIndex: 'ASC' } });
    const questions = await this.questions.find();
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
      .getOne();
    if (!section) throw new NotFoundException('Resource not found');
    const questions = await this.questions.find({
      where: { sectionId: section.id },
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
    this.assertEditable(session);
    const question = await this.questions.findOne({ where: { id: dto.questionId } });
    if (!question) throw new NotFoundException('Resource not found');
    const text = dto.value.trim();
    let answer = await this.answers.findOne({ where: { sessionId: session.id, questionId: question.id } });
    if (!answer) {
      answer = this.answers.create({
        sessionId: session.id,
        questionId: question.id,
        value: { text },
        updatedBy: userId,
      });
    } else {
      answer.value = { text };
      answer.updatedBy = userId;
    }
    await this.answers.save(answer);
    const completionPercent = await this.refreshCompletion(session);
    return { questionId: question.id, value: text, completionPercent };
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
    return this.sessions.save(this.sessions.create({ brandId, status: 'DRAFT', completionPercent: 0 }));
  }

  private async refreshCompletion(session: IntakeSessionEntity) {
    const total = await this.questions.count();
    const filled = total
      ? await this.answers
          .createQueryBuilder('answer')
          .where('answer.sessionId = :sessionId', { sessionId: session.id })
          .andWhere(`COALESCE(answer.value ->> 'text', '') <> ''`)
          .getCount()
      : 0;
    const completionPercent = total ? Math.round((filled / total) * 100) : 0;
    if (session.completionPercent !== completionPercent) {
      session.completionPercent = completionPercent;
      await this.sessions.save(session);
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
