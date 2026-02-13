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
const {
  getSkills,
  getSkillByIdentifier,
  getSkillVersionById,
  getSkillVersions,
  updateSkill,
  updateSkillVersion,
} = require('~/models/Skill');
const { runRequiredEvaluators } = require('~/server/services/Skills/evaluators/runner');
const {
  listReviewQueue,
  evaluateSkill,
  publishSkill,
  getSkillReviewEvidence,
} = require('./SkillsReviewController');

describe('SkillsReviewController', () => {
  let req;
  let res;

  beforeEach(() => {
    jest.clearAllMocks();
    req = {
      params: { id: 'repo:skill' },
      query: {},
      body: {},
      user: { id: 'admin-1', role: 'ADMIN' },
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
  });

  it('lists review queue', async () => {
    getSkills.mockResolvedValue([{ skillId: 'repo:skill', state: 'candidate' }]);

    await listReviewQueue(req, res);

    expect(getSkills).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      skills: [{ skillId: 'repo:skill', state: 'candidate' }],
    });
  });

  it('evaluates and approves skill when evaluators pass', async () => {
    getSkillByIdentifier.mockResolvedValue({
      _id: 'skill-db-id',
      skillId: 'repo:skill',
      latestVersionId: 'version-1',
      source: { repoUrl: 'https://example.com/repo.git' },
    });
    getAppConfig.mockResolvedValue({
      config: {
        skills: {
          policy: { failClosed: true },
          limits: {},
          repositories: [{ id: 'repo', url: 'https://example.com/repo.git', requireApproval: true }],
        },
      },
    });
    getSkillVersionById.mockResolvedValue({
      _id: 'version-1',
      frontmatter: { name: 'repo-skill' },
      body: 'Safe instructions',
    });
    runRequiredEvaluators.mockResolvedValue({
      status: 'pass',
      requiredEvaluators: ['safety-policy-evaluator', 'prompt-injection-evaluator'],
      results: [{ score: 1, findings: [] }],
      findings: [],
    });
    updateSkillVersion.mockResolvedValue({
      evaluation: { status: 'pass' },
    });

    await evaluateSkill(req, res);

    expect(runRequiredEvaluators).toHaveBeenCalled();
    expect(updateSkill).toHaveBeenCalledTimes(2);
    expect(res.status).toHaveBeenCalledWith(200);
    const payload = res.json.mock.calls[0][0];
    expect(payload.status).toBe('pass');
  });

  it('blocks publish when evaluation is missing/failing in fail-closed mode', async () => {
    getSkillByIdentifier.mockResolvedValue({
      _id: 'skill-db-id',
      skillId: 'repo:skill',
      latestVersionId: 'version-1',
      source: { repoUrl: 'https://example.com/repo.git' },
    });
    getAppConfig.mockResolvedValue({
      config: {
        skills: {
          policy: { failClosed: true },
          repositories: [{ id: 'repo', url: 'https://example.com/repo.git', requireApproval: true }],
        },
      },
    });
    getSkillVersionById.mockResolvedValue({
      _id: 'version-1',
      evaluation: { status: 'fail' },
    });

    await publishSkill(req, res);

    expect(updateSkill).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('returns review evidence by version', async () => {
    getSkillByIdentifier.mockResolvedValue({
      _id: 'skill-db-id',
      skillId: 'repo:skill',
    });
    getSkillVersions.mockResolvedValue([{ version: '1.0.0', evaluation: { status: 'pass' } }]);

    await getSkillReviewEvidence(req, res);

    expect(getSkillVersions).toHaveBeenCalledWith(
      { skillId: 'skill-db-id' },
      'version digest evaluation createdAt',
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
