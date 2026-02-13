jest.mock('@librechat/data-schemas', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('~/utils/logger', () => ({
  logSkillEvent: jest.fn(),
}));

const {
  recordSyncAudit,
  getSyncAudit,
  recordEvaluationAudit,
  recordPublishAudit,
  recordRuntimeAudit,
  getSkillAudit,
} = require('./audit');

describe('Skills audit service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('records and returns sync audit entries', () => {
    recordSyncAudit({
      level: 'info',
      repoId: 'repo',
      status: 'completed',
    });

    const runs = getSyncAudit(10);
    expect(runs.length).toBeGreaterThan(0);
    expect(runs[0].repoId).toBe('repo');
    expect(runs[0].status).toBe('completed');
  });

  it('records evaluation/publish/runtime skill events', () => {
    recordEvaluationAudit({ level: 'warn', skillId: 'repo:s1', status: 'fail' });
    recordPublishAudit({ level: 'info', skillId: 'repo:s1', status: 'published' });
    recordRuntimeAudit({ level: 'warn', status: 'blocked', reason: 'budget' });

    const events = getSkillAudit(10);
    expect(events.some((event) => event.event === 'evaluation')).toBe(true);
    expect(events.some((event) => event.event === 'publish')).toBe(true);
    expect(events.some((event) => event.event === 'runtime')).toBe(true);
  });
});
