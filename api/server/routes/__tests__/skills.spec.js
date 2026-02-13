const express = require('express');
const request = require('supertest');

jest.mock('@librechat/api', () => ({
  generateCheckAccess: jest.fn(() => (_req, _res, next) => next()),
}));

jest.mock('~/server/middleware', () => ({
  requireJwtAuth: (_req, _res, next) => next(),
  checkAdmin: (_req, _res, next) => next(),
}));

jest.mock('~/models/Role', () => ({
  getRoleByName: jest.fn(),
}));

jest.mock('~/server/services/Config/app', () => ({
  getAppConfig: jest.fn(),
}));

jest.mock('~/server/services/Skills/sync', () => ({
  syncSkillsFromConfig: jest.fn(),
  getSyncCandidates: jest.fn(),
}));

jest.mock('~/server/services/Skills/audit', () => ({
  getSyncAudit: jest.fn(),
  recordEvaluationAudit: jest.fn(),
  recordPublishAudit: jest.fn(),
}));

jest.mock('~/models/Skill', () => ({
  getSkills: jest.fn(),
  getSkillByIdentifier: jest.fn(),
  getSkillVersionById: jest.fn(),
  getSkillVersions: jest.fn(),
  updateSkill: jest.fn(),
  updateSkillVersion: jest.fn(),
}));

jest.mock('~/server/services/Skills/evaluators/runner', () => ({
  runRequiredEvaluators: jest.fn(),
}));

const { getAppConfig } = require('~/server/services/Config/app');
const { syncSkillsFromConfig } = require('~/server/services/Skills/sync');
const { getSkillByIdentifier, getSkillVersionById, updateSkill, updateSkillVersion } = require('~/models/Skill');

describe('Skills routes integration', () => {
  let app;

  beforeAll(() => {
    const skillsRouter = require('../skills');
    app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: 'admin-user', role: 'ADMIN' };
      next();
    });
    app.use('/api/skills', skillsRouter);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('POST /api/skills/sync triggers sync and returns summary', async () => {
    getAppConfig.mockResolvedValue({ config: { skills: { enabled: true } } });
    syncSkillsFromConfig.mockResolvedValue({ processed: 2, createdVersions: 1, errors: 0 });

    const res = await request(app).post('/api/skills/sync').send({});

    expect(res.status).toBe(200);
    expect(syncSkillsFromConfig).toHaveBeenCalledWith({
      appConfig: { config: { skills: { enabled: true } } },
      actorId: 'admin-user',
    });
    expect(res.body.summary.processed).toBe(2);
  });

  it('POST /api/skills/:id/publish blocks publish in fail-closed mode without passing evaluation', async () => {
    getSkillByIdentifier.mockResolvedValue({
      _id: 'db-skill-1',
      skillId: 'repo:security-skill',
      latestVersionId: 'ver-1',
      source: { repoUrl: 'https://example.com/repo.git' },
    });
    getAppConfig.mockResolvedValue({
      config: {
        skills: {
          enabled: true,
          policy: { failClosed: true },
          repositories: [{ id: 'repo', url: 'https://example.com/repo.git', requireApproval: true }],
        },
      },
    });
    getSkillVersionById.mockResolvedValue({
      _id: 'ver-1',
      evaluation: { status: 'fail' },
    });

    const res = await request(app).post('/api/skills/repo%3Asecurity-skill/publish').send({});

    expect(res.status).toBe(409);
    expect(res.body.error).toContain('Cannot publish');
    expect(updateSkill).toHaveBeenCalledWith({
      filter: { _id: 'db-skill-1' },
      update: {
        state: 'blocked',
        updatedBy: 'admin-user',
      },
    });
    expect(updateSkillVersion).not.toHaveBeenCalled();
  });

  it('enforces role-gated rollout in middleware', async () => {
    getAppConfig.mockResolvedValue({
      config: {
        skills: {
          enabled: true,
          rollout: {
            enabled: true,
            roles: ['OWNER_ONLY'],
          },
        },
      },
    });

    const res = await request(app).get('/api/skills');
    expect(res.status).toBe(403);
    expect(res.body.error).toContain('not enabled for this role');
  });
});
