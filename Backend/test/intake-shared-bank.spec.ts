import { IntakeService } from '../src/components/intake/intake.service';

describe('Shared admin question bank sessions', () => {
  it('reloads database-assigned keys for a newly created session before reading its questions', async () => {
    const saved = { id: 'new', brandId: 'brand', status: 'DRAFT' };
    const loaded = { ...saved, questionKeys: ['SHARED_BRAND95_001'], completionPercent: 0 };
    const sessions = { findOne: jest.fn().mockResolvedValue(null), create: jest.fn(x => x),
      save: jest.fn().mockResolvedValue(saved), findOneOrFail: jest.fn().mockResolvedValue(loaded) };
    const questions = { find: jest.fn().mockResolvedValue([]) };
    const service = new IntakeService(sessions as never, { find: jest.fn().mockResolvedValue([]) } as never,
      { find: jest.fn().mockResolvedValue([]) } as never, questions as never, {} as never);
    await service.page('brand');
    expect(sessions.findOneOrFail).toHaveBeenCalledWith({ where: { id: 'new' } });
    expect(questions.find.mock.calls[0][0].where.key.value).toEqual(['SHARED_BRAND95_001']);
  });

  it('keeps an existing Nazari session and its pinned keys unchanged', async () => {
    const existing = { id: 'nazari-session', status: 'DRAFT', questionKeys: ['NAZARI_BRAIN_202612_001'] };
    const sessions = { findOne: jest.fn().mockResolvedValue(existing), save: jest.fn() };
    const questions = { find: jest.fn().mockResolvedValue([]) };
    const service = new IntakeService(sessions as never, { find: jest.fn().mockResolvedValue([]) } as never,
      { find: jest.fn().mockResolvedValue([]) } as never, questions as never, {} as never);
    await service.page('nazari');
    expect(sessions.save).not.toHaveBeenCalled();
    expect(questions.find.mock.calls[0][0].where.key.value).toEqual(existing.questionKeys);
  });
});
