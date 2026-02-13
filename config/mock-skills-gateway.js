const http = require('http');
const { URL } = require('url');

const PORT = Number.parseInt(process.env.SKILLS_GATEWAY_PORT || '8099', 10);

/** @type {Record<string, string[]>} */
const activeByConversation = {};

const skills = [
  {
    skillId: 'acme-core:security-review',
    name: 'Security Review',
    description: 'Finds likely security risks in proposed changes.',
    state: 'published',
    invocable: true,
  },
  {
    skillId: 'acme-core:api-contract-checker',
    name: 'API Contract Checker',
    description: 'Validates request/response contract consistency.',
    state: 'published',
    invocable: true,
  },
];

function json(res, statusCode, payload) {
  res.writeHead(statusCode, { 'content-type': 'application/json' });
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
    });
    req.on('end', () => {
      if (!data) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function resolveInstructions(skillIds = []) {
  const known = new Map(skills.map((skill) => [skill.skillId, skill]));
  const selected = skillIds.filter((id) => known.has(id));
  if (selected.length === 0) {
    return '';
  }

  const sections = selected.map((id) => {
    const skill = known.get(id);
    return `## Skill: ${skill.name}\n- Purpose: ${skill.description}\n- Behavior: Apply this skill rigorously when relevant.`;
  });

  return ['# Active Skills', ...sections].join('\n\n');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const method = req.method || 'GET';

  try {
    if (method === 'GET' && url.pathname === '/v1/health') {
      return json(res, 200, { ok: true, service: 'mock-skills-gateway' });
    }

    if (method === 'GET' && url.pathname === '/v1/skills') {
      return json(res, 200, { skills });
    }

    if (method === 'POST' && url.pathname === '/v1/skills/invoke') {
      const body = await readBody(req);
      const conversationId = `${body.conversationId ?? ''}`.trim();
      if (!conversationId) {
        return json(res, 400, { error: 'conversationId is required' });
      }

      const operation = body.operation ?? 'add';
      const current = Array.isArray(activeByConversation[conversationId])
        ? [...activeByConversation[conversationId]]
        : [];

      let next = current;
      if (operation === 'set' && Array.isArray(body.activeSkillIds)) {
        next = body.activeSkillIds.filter(Boolean);
      } else if (operation === 'remove') {
        next = current.filter((id) => id !== body.skillId);
      } else if (body.skillId && !current.includes(body.skillId)) {
        next = [...current, body.skillId];
      }

      activeByConversation[conversationId] = next;
      return json(res, 200, { activeSkillIds: next });
    }

    if (method === 'POST' && url.pathname === '/v1/skills/resolve') {
      const body = await readBody(req);
      const conversationId = `${body.conversationId ?? ''}`.trim();
      const incoming = Array.isArray(body.activeSkillIds) ? body.activeSkillIds : [];
      const persisted =
        conversationId && Array.isArray(activeByConversation[conversationId])
          ? activeByConversation[conversationId]
          : [];

      const activeSkillIds = incoming.length > 0 ? incoming : persisted;
      const instructions = resolveInstructions(activeSkillIds);

      return json(res, 200, {
        instructions,
        activeSkillIds,
        activeSkillVersionIds: activeSkillIds.map((id) => `${id}:v1`),
        resolutionMeta: {
          pinned: false,
          dropped: [],
          usedTokens: Math.min(800, instructions.length),
          totalBudget: 4000,
          source: 'mock-gateway',
        },
      });
    }

    if (method === 'POST' && url.pathname === '/v1/admin/skills/sync') {
      return json(res, 200, { summary: { processed: skills.length, createdVersions: 0, errors: 0 } });
    }

    if (method === 'GET' && url.pathname === '/v1/admin/skills/sync-runs') {
      return json(res, 200, {
        runs: [{ status: 'completed', repoId: 'acme-core', timestamp: new Date().toISOString() }],
        candidates: [],
      });
    }

    if (method === 'GET' && url.pathname === '/v1/admin/repos') {
      return json(res, 200, {
        repositories: [
          {
            id: 'acme-core',
            scope: 'org',
            autoSync: true,
            requireApproval: true,
            forkingAllowed: true,
          },
        ],
      });
    }

    if (
      method === 'PUT' &&
      url.pathname.startsWith('/v1/admin/repos/') &&
      url.pathname.endsWith('/fork-policy')
    ) {
      const repoId = decodeURIComponent(url.pathname.split('/')[4] || '');
      const body = await readBody(req);
      return json(res, 200, {
        repoId,
        forkingAllowed: body.forkingAllowed !== false,
        modifiedSkills: 2,
      });
    }

    return json(res, 404, { error: 'Not found' });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Internal error' });
  }
});

server.listen(PORT, () => {
  console.log(`[mock-skills-gateway] listening on http://localhost:${PORT}`);
});
