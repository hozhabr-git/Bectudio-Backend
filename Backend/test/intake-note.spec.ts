import { IntakeService } from '../src/components/intake/intake.service';

describe('Append owner considerations', () => {
  function fixture(status = 'DRAFT', role = 'brand_owner') {
    const session = { id: 'session', brandId: 'brand', status, completionPercent: 0 };
    const manager = {
      findOneOrFail: jest.fn().mockResolvedValue(session),
      find: jest.fn().mockResolvedValue([{ id: 'question' }]),
      query: jest.fn().mockResolvedValue([{ value: { text: 'existing\n\nnew' } }]),
    };
    const sessions = {
      findOne: jest.fn().mockResolvedValue(session),
      manager: { transaction: jest.fn(async work => work(manager)) },
    };
    const service = new IntakeService(sessions as never, {} as never, {} as never,
      { count: jest.fn().mockResolvedValue(0) } as never,
      { findOne: jest.fn().mockResolvedValue({ role }) } as never);
    return { service, manager };
  }

  it('uses an atomic append with the scoped session and actor', async () => {
    const { service, manager } = fixture();
    await service.appendNote('brand', 'owner', { note: 'new', questionIds: ['question'] });
    expect(manager.query).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT'), ['session', 'question', 'new', 'owner']);
    expect(manager.query.mock.calls[0][0]).toContain("intake_answers.value->>'text'");
  });
  it('allows owners to update submitted questionnaires', async () => {
    const { service, manager } = fixture('SUBMITTED');
    await expect(service.appendNote('brand', 'owner', { note: 'new', questionIds: ['question'] })).resolves.toMatchObject({ questionIds: ['question'] });
    expect(manager.query).toHaveBeenCalled();
  });
  it('rejects readers before writing', async () => {
    const { service, manager } = fixture('DRAFT', 'MEMBER');
    await expect(service.appendNote('brand', 'reader', { note: 'new', questionIds: ['question'] })).rejects.toThrow('Only the brand owner');
    expect(manager.query).not.toHaveBeenCalled();
  });
  it('rejects unknown question IDs before writing any answer', async () => {
    const { service, manager } = fixture();
    manager.find.mockResolvedValue([]);
    await expect(service.appendNote('brand', 'owner', { note: 'new', questionIds: ['missing'] })).rejects.toThrow('Question not found');
    expect(manager.query).not.toHaveBeenCalled();
  });
});
