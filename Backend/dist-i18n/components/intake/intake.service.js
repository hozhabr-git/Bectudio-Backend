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
exports.IntakeService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const brand_entity_1 = require("../../database/brand.entity");
const catalog_entity_1 = require("../../database/catalog.entity");
const intake_entity_1 = require("../../database/intake.entity");
const access_1 = require("../../helper/access");
function answerText(value) {
    return value?.text?.trim() ?? '';
}
let IntakeService = class IntakeService {
    sessions;
    answers;
    sections;
    questions;
    memberships;
    constructor(sessions, answers, sections, questions, memberships) {
        this.sessions = sessions;
        this.answers = answers;
        this.sections = sections;
        this.questions = questions;
        this.memberships = memberships;
    }
    async page(brandId) {
        const session = await this.ensureSession(brandId);
        const sections = await this.sections.find({ order: { orderIndex: 'ASC' } });
        const questions = await this.questions.find({ order: { orderIndex: 'ASC' } });
        const saved = await this.answers.find({ where: { sessionId: session.id } });
        const answers = {};
        for (const answer of saved) {
            const text = answerText(answer.value);
            if (text)
                answers[answer.questionId] = text;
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
    async workspace(brandId) {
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
    async section(brandId, sectionKey) {
        const session = await this.ensureSession(brandId);
        const section = await this.sections
            .createQueryBuilder('section')
            .where('LOWER(section.key) = LOWER(:key)', { key: sectionKey })
            .getOne();
        if (!section)
            throw new common_1.NotFoundException('Resource not found');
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
    async save(brandId, userId, dto) {
        await this.assertCanEdit(brandId, userId);
        const session = await this.ensureSession(brandId);
        this.assertEditable(session);
        const question = await this.questions.findOne({ where: { id: dto.questionId } });
        if (!question)
            throw new common_1.NotFoundException('Resource not found');
        const text = dto.value.trim();
        let answer = await this.answers.findOne({ where: { sessionId: session.id, questionId: question.id } });
        if (!answer) {
            answer = this.answers.create({
                sessionId: session.id,
                questionId: question.id,
                value: { text },
                updatedBy: userId,
            });
        }
        else {
            answer.value = { text };
            answer.updatedBy = userId;
        }
        await this.answers.save(answer);
        const completionPercent = await this.refreshCompletion(session);
        return { questionId: question.id, value: text, completionPercent };
    }
    async submit(brandId, userId) {
        await this.assertCanEdit(brandId, userId);
        const session = await this.ensureSession(brandId);
        this.assertEditable(session);
        const completionPercent = await this.refreshCompletion(session);
        if (completionPercent < 100)
            throw new common_1.ConflictException('Answer every question before submitting');
        session.status = 'SUBMITTED';
        session.lockedAt = new Date();
        session.lockedBy = userId;
        session.completionPercent = 100;
        await this.sessions.save(session);
        return this.publicSession(session);
    }
    async assertCanEdit(brandId, userId) {
        const membership = await this.memberships.findOne({ where: { brandId, userId, status: 'ACTIVE' } });
        if (membership && !(0, access_1.isBrandOwnerRole)(membership.role))
            throw new common_1.ForbiddenException('Only the brand owner can edit the questionnaire.');
    }
    assertEditable(session) {
        if (session.status !== 'DRAFT')
            throw new common_1.ConflictException('This questionnaire is already submitted');
    }
    async ensureSession(brandId) {
        const existing = await this.sessions.findOne({ where: { brandId }, order: { createdAt: 'DESC' } });
        if (existing)
            return existing;
        return this.sessions.save(this.sessions.create({ brandId, status: 'DRAFT', completionPercent: 0 }));
    }
    async refreshCompletion(session) {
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
    publicSession(session) {
        return {
            id: session.id,
            brandId: session.brandId,
            status: session.status,
            completionPercent: session.completionPercent,
            lockedAt: session.lockedAt?.toISOString() ?? null,
        };
    }
};
exports.IntakeService = IntakeService;
exports.IntakeService = IntakeService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(intake_entity_1.IntakeSessionEntity)),
    __param(1, (0, typeorm_1.InjectRepository)(intake_entity_1.IntakeAnswerEntity)),
    __param(2, (0, typeorm_1.InjectRepository)(catalog_entity_1.QuestionSectionEntity)),
    __param(3, (0, typeorm_1.InjectRepository)(catalog_entity_1.QuestionEntity)),
    __param(4, (0, typeorm_1.InjectRepository)(brand_entity_1.BrandMembershipEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository])
], IntakeService);
//# sourceMappingURL=intake.service.js.map