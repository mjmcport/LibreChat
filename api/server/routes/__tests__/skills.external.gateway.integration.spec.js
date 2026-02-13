const http = require('http');
const express = require('express');
const request = require('supertest');

jest.mock(
  'librechat-data-provider',
  () => ({
    Permissions: {
      USE: 'USE',
      FORK: 'FORK',
      CREATE: 'CREATE',
      REVIEW: 'REVIEW',
      PUBLISH: 'PUBLISH',
    },
    PermissionTypes: {
      SKILLS: 'SKILLS',
    },
    Constants: {
      SKILLS: {
        INVOKE_OPS: {
          add: 'add',
          remove: 'remove',
          set: 'set',
        },
      },
    },
  }),
  { virtual: true },
);

jest.mock(
  '@librechat/data-schemas',
  () => ({
    logger: {
      error: jest.fn(),
      warn: jest.fn(),
      info: jest.fn(),
    },
  }),
  { virtual: true },
);

jest.mock(
  '@librechat/api',
  () => ({
    generateCheckAccess: jest.fn(() => (_req, _res, next) => next()),
  }),
  { virtual: true },
);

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
  recordEvaluationAudit: jest.fn(),
  recordPublishAudit: jest.fn(),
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

jest.mock('~/server/services/Skills/evaluators/runner', () => ({
  runRequiredEvaluators: jest.fn(),
}));

const { getAppConfig } = require('~/server/services/Config/app');
const { getSkills } = require('~/models/Skill');
const { syncSkillsFromConfig } = require('~/server/services/Skills/sync');

describe('Skills routes external gateway integration', () => {
  let app;
  let gatewayServer;
  let gatewayPort;
  /** @type {Array<{ method: string; path: string; headers: Record<string, string | string[]>; body: any }>} */
  let gatewayRequests = [];

  beforeAll(async () => {
    gatewayServer = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const rawBody = Buffer.concat(chunks).toString('utf8');
        let body = {};
        if (rawBody) {
          try {
            body = JSON.parse(rawBody);
          } catch (_error) {
            body = { rawBody };
          }
        }

        gatewayRequests.push({
          method: req.method ?? 'GET',
          path: req.url ?? '',
          headers: req.headers,
          body,
        });

        res.setHeader('content-type', 'application/json');
        if (req.method === 'GET' && req.url?.startsWith('/v1/skills')) {
          res.end(JSON.stringify({ skills: [{ skillId: 'acme-core:security-review' }] }));
          return;
        }

        if (req.method === 'POST' && req.url === '/v1/skills/invoke') {
          res.end(JSON.stringify({ activeSkillIds: ['acme-core:security-review'] }));
          return;
        }

        if (req.method === 'POST' && req.url === '/v1/admin/skills/sync') {
          res.end(JSON.stringify({ summary: { processed: 2, createdVersions: 0, errors: 0 } }));
          return;
        }

        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'not found' }));
      });
    });

    await new Promise((resolve) => gatewayServer.listen(0, '127.0.0.1', resolve));
    gatewayPort = gatewayServer.address().port;

    const skillsRouter = require('../skills');
    app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: 'user-1', role: 'ADMIN', orgId: 'org-1' };
      next();
    });
    app.use('/api/skills', skillsRouter);
  });

  afterAll(async () => {
    await new Promise((resolve) => gatewayServer.close(() => resolve()));
  });

  beforeEach(() => {
    jest.clearAllMocks();
    gatewayRequests = [];
    getAppConfig.mockResolvedValue({
      config: {
        skills: {
          enabled: true,
          provider: {
            mode: 'external',
            gateway: {
              baseUrl: `http://127.0.0.1:${gatewayPort}`,
              timeoutMs: 5000,
              forwardUserAuth: false,
            },
          },
          rollout: {
            enabled: true,
          },
        },
      },
    });
  });

  it('GET /api/skills proxies to gateway and bypasses internal data layer', async () => {
    const res = await request(app).get('/api/skills');

    expect(res.status).toBe(200);
    expect(res.body.skills).toEqual([{ skillId: 'acme-core:security-review' }]);
    expect(getSkills).not.toHaveBeenCalled();
    expect(gatewayRequests).toHaveLength(1);
    expect(gatewayRequests[0].method).toBe('GET');
    expect(gatewayRequests[0].path).toContain('/v1/skills');
    expect(gatewayRequests[0].headers['x-librechat-user-id']).toBe('user-1');
    expect(gatewayRequests[0].headers['x-librechat-role']).toBe('ADMIN');
  });

  it('POST /api/skills/invoke proxies payload to gateway', async () => {
    const res = await request(app).post('/api/skills/invoke').send({
      conversationId: 'convo-1',
      operation: 'add',
      skillId: 'acme-core:security-review',
    });

    expect(res.status).toBe(200);
    expect(res.body.activeSkillIds).toEqual(['acme-core:security-review']);
    expect(gatewayRequests).toHaveLength(1);
    expect(gatewayRequests[0].method).toBe('POST');
    expect(gatewayRequests[0].path).toBe('/v1/skills/invoke');
    expect(gatewayRequests[0].body).toMatchObject({
      userId: 'user-1',
      orgId: 'org-1',
      conversationId: 'convo-1',
      operation: 'add',
      skillId: 'acme-core:security-review',
    });
  });

  it('POST /api/skills/sync proxies to gateway and bypasses internal sync service', async () => {
    const res = await request(app).post('/api/skills/sync').send({});

    expect(res.status).toBe(200);
    expect(res.body.summary).toMatchObject({ processed: 2, createdVersions: 0, errors: 0 });
    expect(syncSkillsFromConfig).not.toHaveBeenCalled();
    expect(gatewayRequests).toHaveLength(1);
    expect(gatewayRequests[0].method).toBe('POST');
    expect(gatewayRequests[0].path).toBe('/v1/admin/skills/sync');
  });
});
