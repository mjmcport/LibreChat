jest.mock('@librechat/data-schemas', () => ({
  logger: {
    error: jest.fn(),
  },
}));

jest.mock('~/server/services/Config/app', () => ({
  getAppConfig: jest.fn(),
}));

jest.mock('~/models/Skill', () => ({
  getSkills: jest.fn(),
}));

jest.mock('~/server/services/Skills/sync', () => ({
  syncSkillsFromConfig: jest.fn(),
  getSyncCandidates: jest.fn(),
}));

jest.mock('~/server/services/Skills/audit', () => ({
  getSyncAudit: jest.fn(),
}));

const { getAppConfig } = require('~/server/services/Config/app');
const { getSkills } = require('~/models/Skill');
const { syncSkillsFromConfig, getSyncCandidates } = require('~/server/services/Skills/sync');
const { getSyncAudit } = require('~/server/services/Skills/audit');
const { listSkills, syncSkills, listSyncRuns } = require('./SkillsController');

describe('SkillsController', () => {
  let req;
  let res;

  beforeEach(() => {
    jest.clearAllMocks();
    req = {
      user: {
        id: 'user-123',
        role: 'USER',
      },
      query: {},
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
  });

  it('lists skills', async () => {
    getSkills.mockResolvedValue([{ skillId: 'org:my-skill' }]);

    await listSkills(req, res);

    expect(getSkills).toHaveBeenCalledWith(
      {
        $or: [{ scope: { $in: ['org', 'global'] } }, { scope: 'user', ownerId: 'user-123' }],
      },
      '-__v',
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      skills: [{ skillId: 'org:my-skill' }],
    });
  });

  it('triggers manual sync', async () => {
    getAppConfig.mockResolvedValue({ config: { skills: { enabled: true } } });
    syncSkillsFromConfig.mockResolvedValue({ processed: 1 });

    await syncSkills(req, res);

    expect(getAppConfig).toHaveBeenCalledWith({ role: 'USER' });
    expect(syncSkillsFromConfig).toHaveBeenCalledWith({
      appConfig: { config: { skills: { enabled: true } } },
      actorId: 'user-123',
    });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ summary: { processed: 1 } });
  });

  it('lists sync runs and candidates with query limits', async () => {
    req.query = {
      runLimit: '25',
      candidateLimit: '12',
    };
    getSyncAudit.mockReturnValue([{ status: 'completed' }]);
    getSyncCandidates.mockResolvedValue([{ skillId: 'org:security-review' }]);

    await listSyncRuns(req, res);

    expect(getSyncAudit).toHaveBeenCalledWith(25);
    expect(getSyncCandidates).toHaveBeenCalledWith({ limit: 12 });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      runs: [{ status: 'completed' }],
      candidates: [{ skillId: 'org:security-review' }],
    });
  });
});
