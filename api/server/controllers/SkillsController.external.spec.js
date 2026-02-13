jest.mock('@librechat/data-schemas', () => ({
  logger: {
    error: jest.fn(),
  },
}));

jest.mock('~/server/services/Config/app', () => ({
  getAppConfig: jest.fn(),
}));

jest.mock('~/server/services/Skills/gateway', () => ({
  getGatewaySettings: jest.fn(),
  gatewayRequest: jest.fn(),
}));

jest.mock('~/models/Skill', () => ({
  getSkills: jest.fn(),
  createSkill: jest.fn(),
  getSkillByIdentifier: jest.fn(),
  getSkillVersionById: jest.fn(),
  getSkillVersions: jest.fn(),
  createSkillVersion: jest.fn(),
  updateSkill: jest.fn(),
  updateSkills: jest.fn(),
  deleteSkill: jest.fn(),
}));

jest.mock('~/models', () => ({
  getUserById: jest.fn(),
  updateUser: jest.fn(),
}));

jest.mock('~/models/Conversation', () => ({
  getConvo: jest.fn(),
  saveConvo: jest.fn(),
}));

jest.mock('~/server/services/Skills/sync', () => ({
  syncSkillsFromConfig: jest.fn(),
  getSyncCandidates: jest.fn(),
}));

jest.mock('~/server/services/Skills/audit', () => ({
  getSyncAudit: jest.fn(),
}));

jest.mock('~/server/services/Skills/parser', () => ({
  parseSkillContent: jest.fn(),
  resolveSkillMetadata: jest.fn(),
}));

jest.mock('~/server/services/Skills/hash', () => ({
  createSkillDigest: jest.fn(),
}));

jest.mock('~/server/services/Skills/repoPolicy', () => ({
  applyRepoPolicyOverrides: jest.fn((config) => config),
  setRepoForkingPolicy: jest.fn(),
}));

const { getAppConfig } = require('~/server/services/Config/app');
const { getGatewaySettings, gatewayRequest } = require('~/server/services/Skills/gateway');
const { getSkills } = require('~/models/Skill');
const { syncSkillsFromConfig } = require('~/server/services/Skills/sync');
const { listSkills, invokeSkill, syncSkills } = require('./SkillsController');

describe('SkillsController external mode', () => {
  let req;
  let res;

  beforeEach(() => {
    jest.clearAllMocks();
    req = {
      user: { id: 'user-1', role: 'USER', orgId: 'org-1' },
      headers: { authorization: 'Bearer token' },
      body: {},
      query: {},
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    getAppConfig.mockResolvedValue({ config: { skills: {} } });
    getGatewaySettings.mockReturnValue({
      enabled: true,
      baseUrl: 'https://skills-gateway.internal',
      timeoutMs: 5000,
      forwardUserAuth: false,
    });
  });

  it('listSkills proxies to gateway in external mode', async () => {
    gatewayRequest.mockResolvedValue({ skills: [{ skillId: 'repo:s1' }] });

    await listSkills(req, res);

    expect(gatewayRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'get',
        path: '/v1/skills',
      }),
    );
    expect(getSkills).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ skills: [{ skillId: 'repo:s1' }] });
  });

  it('invokeSkill proxies to gateway in external mode', async () => {
    req.body = {
      conversationId: 'convo-1',
      operation: 'add',
      skillId: 'repo:s1',
    };
    gatewayRequest.mockResolvedValue({ activeSkillIds: ['repo:s1'] });

    await invokeSkill(req, res);

    expect(gatewayRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'post',
        path: '/v1/skills/invoke',
        data: expect.objectContaining({
          userId: 'user-1',
          conversationId: 'convo-1',
          skillId: 'repo:s1',
        }),
      }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ activeSkillIds: ['repo:s1'] });
  });

  it('syncSkills proxies to gateway in external mode', async () => {
    gatewayRequest.mockResolvedValue({ summary: { processed: 4 } });

    await syncSkills(req, res);

    expect(gatewayRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'post',
        path: '/v1/admin/skills/sync',
      }),
    );
    expect(syncSkillsFromConfig).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ summary: { processed: 4 } });
  });
});
