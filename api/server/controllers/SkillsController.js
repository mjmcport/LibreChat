const { v4 } = require('uuid');
const { logger } = require('@librechat/data-schemas');
const { Constants } = require('librechat-data-provider');
const { getAppConfig } = require('~/server/services/Config/app');
const {
  getSkills,
  createSkill,
  getSkillByIdentifier,
  getSkillVersionById,
  getSkillVersions,
  createSkillVersion,
  updateSkill,
  updateSkills,
  deleteSkill,
} = require('~/models/Skill');
const { getUserById, updateUser } = require('~/models');
const { getConvo, saveConvo } = require('~/models/Conversation');
const { syncSkillsFromConfig, getSyncCandidates } = require('~/server/services/Skills/sync');
const { getSyncAudit } = require('~/server/services/Skills/audit');
const { parseSkillContent, resolveSkillMetadata } = require('~/server/services/Skills/parser');
const { createSkillDigest } = require('~/server/services/Skills/hash');
const {
  applyRepoPolicyOverrides,
  setRepoForkingPolicy,
} = require('~/server/services/Skills/repoPolicy');
const { getGatewaySettings, gatewayRequest } = require('~/server/services/Skills/gateway');

function normalizeSkillScopes(userId) {
  return {
    $or: [{ scope: { $in: ['org', 'global'] } }, { scope: 'user', ownerId: userId }],
  };
}

function canManageSkill(skill, userId) {
  return skill?.scope === 'user' && `${skill?.ownerId ?? ''}` === `${userId ?? ''}`;
}

function buildParsedSkillPayload(body) {
  if (typeof body?.content === 'string' && body.content.trim().length > 0) {
    return parseSkillContent(body.content);
  }

  if (typeof body?.instructions === 'string' && body.instructions.trim().length > 0) {
    return {
      frontmatter: {
        name: body?.name,
        description: body?.description,
        version: body?.version,
        compatibility: body?.compatibility,
      },
      body: body.instructions.trim(),
    };
  }

  throw new Error('Skill content is required');
}

function escapeRegex(input = '') {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function resolveSkillsMode(req) {
  const appConfig = await getAppConfig({ role: req.user?.role });
  const gateway = getGatewaySettings(appConfig);
  return { appConfig, gateway };
}

function externalModeMutationResponse(res) {
  return res.status(403).json({
    error: 'This operation is disabled in external skills mode',
  });
}

async function listSkills(req, res) {
  try {
    const { gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      const payload = await gatewayRequest({
        req,
        settings: gateway,
        method: 'get',
        path: '/v1/skills',
        params: {
          orgId: req.user?.orgId ?? req.user?.organizationId ?? 'default',
          role: req.user?.role,
        },
      });
      return res.status(200).json(payload);
    }

    const skills = await getSkills(normalizeSkillScopes(req.user.id), '-__v');
    return res.status(200).json({ skills });
  } catch (error) {
    logger.error('[SkillsController.listSkills] Failed to list skills', error);
    return res.status(500).json({ error: 'Failed to list skills' });
  }
}

async function getSkill(req, res) {
  try {
    const skill = await getSkillByIdentifier(req.params.id, '-__v');
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    const inScope =
      skill.scope === 'org' || skill.scope === 'global' || `${skill.ownerId ?? ''}` === req.user.id;
    if (!inScope) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const versions = await getSkillVersions({ skillId: skill._id }, '-__v');
    return res.status(200).json({ skill, versions });
  } catch (error) {
    logger.error('[SkillsController.getSkill] Failed to fetch skill', error);
    return res.status(500).json({ error: 'Failed to fetch skill' });
  }
}

async function createUserSkill(req, res) {
  try {
    const { gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      return externalModeMutationResponse(res);
    }

    const parsed = buildParsedSkillPayload(req.body);
    const metadata = resolveSkillMetadata({
      filePath: '/upload/SKILL.md',
      frontmatter: parsed.frontmatter,
    });

    const nowIso = new Date().toISOString();
    const skillId = `user:${req.user.id}:${metadata.slug}:${v4().slice(0, 8)}`;

    const skill = await createSkill({
      skillId,
      scope: 'user',
      ownerId: req.user.id,
      name: metadata.name,
      slug: metadata.slug,
      description: metadata.description,
      source: {
        type: 'upload',
      },
      state: 'published',
      forkingAllowed: true,
      createdBy: req.user.id,
      updatedBy: req.user.id,
    });

    const version = await createSkillVersion({
      skillId: skill._id,
      version:
        typeof parsed.frontmatter.version === 'string' && parsed.frontmatter.version.trim().length
          ? parsed.frontmatter.version.trim()
          : `v-${nowIso}`,
      digest: createSkillDigest(parsed),
      frontmatter: parsed.frontmatter,
      body: parsed.body,
      compatibility:
        typeof parsed.frontmatter.compatibility === 'object' && parsed.frontmatter.compatibility !== null
          ? parsed.frontmatter.compatibility
          : {},
      invocation: {
        userInvocable: parsed.frontmatter.userInvocable !== false,
        modelInvocable: parsed.frontmatter.modelInvocable !== false,
      },
      evaluation: {
        status: 'pass',
        score: 1,
        findings: [],
        evaluatorName: 'user-upload-default',
        completedAt: new Date(),
      },
      publishedAt: new Date(),
    });

    const updated = await updateSkill({
      filter: { _id: skill._id },
      update: {
        latestVersionId: version._id,
        publishedVersionId: version._id,
      },
    });

    return res.status(201).json({ skill: updated, version });
  } catch (error) {
    logger.error('[SkillsController.createUserSkill] Failed to create skill', error);
    return res.status(400).json({ error: error.message || 'Failed to create skill' });
  }
}

async function updateUserSkill(req, res) {
  try {
    const { gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      return externalModeMutationResponse(res);
    }

    const skill = await getSkillByIdentifier(req.params.id);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    if (!canManageSkill(skill, req.user.id)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const parsed = buildParsedSkillPayload(req.body);
    const metadata = resolveSkillMetadata({
      filePath: '/upload/SKILL.md',
      frontmatter: parsed.frontmatter,
    });

    const version = await createSkillVersion({
      skillId: skill._id,
      version:
        typeof parsed.frontmatter.version === 'string' && parsed.frontmatter.version.trim().length
          ? parsed.frontmatter.version.trim()
          : `v-${new Date().toISOString()}`,
      digest: createSkillDigest(parsed),
      frontmatter: parsed.frontmatter,
      body: parsed.body,
      compatibility:
        typeof parsed.frontmatter.compatibility === 'object' && parsed.frontmatter.compatibility !== null
          ? parsed.frontmatter.compatibility
          : {},
      invocation: {
        userInvocable: parsed.frontmatter.userInvocable !== false,
        modelInvocable: parsed.frontmatter.modelInvocable !== false,
      },
      evaluation: {
        status: 'pass',
        score: 1,
        findings: [],
        evaluatorName: 'user-upload-default',
        completedAt: new Date(),
      },
      publishedAt: new Date(),
    });

    const updated = await updateSkill({
      filter: { _id: skill._id },
      update: {
        name: metadata.name,
        slug: metadata.slug,
        description: metadata.description,
        latestVersionId: version._id,
        publishedVersionId: version._id,
        state: 'published',
        updatedBy: req.user.id,
      },
    });

    return res.status(200).json({ skill: updated, version });
  } catch (error) {
    logger.error('[SkillsController.updateUserSkill] Failed to update skill', error);
    return res.status(400).json({ error: error.message || 'Failed to update skill' });
  }
}

async function deleteUserSkill(req, res) {
  try {
    const { gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      return externalModeMutationResponse(res);
    }

    const skill = await getSkillByIdentifier(req.params.id);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    if (!canManageSkill(skill, req.user.id)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const result = await deleteSkill({ filter: { _id: skill._id } });
    return res.status(200).json({ deleted: result.deleted, skillId: skill.skillId });
  } catch (error) {
    logger.error('[SkillsController.deleteUserSkill] Failed to delete skill', error);
    return res.status(500).json({ error: 'Failed to delete skill' });
  }
}

async function syncSkills(req, res) {
  try {
    const { appConfig, gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      const payload = await gatewayRequest({
        req,
        settings: gateway,
        method: 'post',
        path: '/v1/admin/skills/sync',
      });
      return res.status(200).json({ summary: payload?.summary ?? payload });
    }

    const summary = await syncSkillsFromConfig({
      appConfig,
      actorId: req.user?.id,
    });

    return res.status(200).json({ summary });
  } catch (error) {
    logger.error('[SkillsController.syncSkills] Failed to sync skills', error);
    return res.status(500).json({ error: 'Failed to sync skills' });
  }
}

async function listSyncRuns(req, res) {
  try {
    const { gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      const payload = await gatewayRequest({
        req,
        settings: gateway,
        method: 'get',
        path: '/v1/admin/skills/sync-runs',
        params: {
          runLimit: req.query?.runLimit,
          candidateLimit: req.query?.candidateLimit,
        },
      });
      return res.status(200).json(payload);
    }

    const runLimit = Number.parseInt(`${req.query?.runLimit ?? ''}`, 10);
    const candidateLimit = Number.parseInt(`${req.query?.candidateLimit ?? ''}`, 10);
    const runs = getSyncAudit(Number.isFinite(runLimit) ? runLimit : 50);
    const candidates = await getSyncCandidates({
      limit: Number.isFinite(candidateLimit) ? candidateLimit : 100,
    });
    return res.status(200).json({ runs, candidates });
  } catch (error) {
    logger.error('[SkillsController.listSyncRuns] Failed to fetch sync runs', error);
    return res.status(500).json({ error: 'Failed to fetch sync runs' });
  }
}

async function forkSkill(req, res) {
  try {
    const { gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      return externalModeMutationResponse(res);
    }

    const sourceSkill = await getSkillByIdentifier(req.params.id);
    if (!sourceSkill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    if (!['org', 'global'].includes(sourceSkill.scope)) {
      return res.status(400).json({ error: 'Only org/global skills can be forked' });
    }

    if (sourceSkill.forkingAllowed === false) {
      return res.status(403).json({ error: 'Forking is disabled by administrator policy' });
    }

    const baseVersionId = sourceSkill.publishedVersionId ?? sourceSkill.latestVersionId;
    if (!baseVersionId) {
      return res.status(409).json({ error: 'Source skill has no published/latest version' });
    }

    const baseVersion = await getSkillVersionById({ versionId: baseVersionId });
    if (!baseVersion) {
      return res.status(404).json({ error: 'Source skill version not found' });
    }

    const forkSkillId = `user:${req.user.id}:${sourceSkill.slug}:${v4().slice(0, 8)}`;
    const fork = await createSkill({
      skillId: forkSkillId,
      scope: 'user',
      ownerId: req.user.id,
      name: sourceSkill.name,
      slug: sourceSkill.slug,
      description: sourceSkill.description,
      source: {
        type: 'upload',
      },
      state: 'published',
      forkingAllowed: true,
      forkedFromSkillId: sourceSkill.skillId,
      createdBy: req.user.id,
      updatedBy: req.user.id,
    });

    const forkVersion = await createSkillVersion({
      skillId: fork._id,
      version: `${baseVersion.version}-fork`,
      digest: baseVersion.digest,
      frontmatter: baseVersion.frontmatter,
      body: baseVersion.body,
      compatibility: baseVersion.compatibility,
      invocation: baseVersion.invocation,
      evaluation: {
        status: 'pass',
        score: 1,
        findings: [],
        evaluatorName: 'fork-inherit',
        completedAt: new Date(),
      },
      publishedAt: new Date(),
    });

    const updated = await updateSkill({
      filter: { _id: fork._id },
      update: {
        latestVersionId: forkVersion._id,
        publishedVersionId: forkVersion._id,
      },
    });

    return res.status(201).json({
      skill: updated,
      version: forkVersion,
      forkedFrom: sourceSkill.skillId,
    });
  } catch (error) {
    logger.error('[SkillsController.forkSkill] Failed', error);
    return res.status(500).json({ error: 'Failed to fork skill' });
  }
}

async function getSkillPreferences(req, res) {
  try {
    const user = await getUserById(req.user.id, 'skillPreferences');
    return res.status(200).json({
      skillPreferences: user?.skillPreferences ?? { activeSkillIds: [] },
    });
  } catch (error) {
    logger.error('[SkillsController.getSkillPreferences] Failed', error);
    return res.status(500).json({ error: 'Failed to fetch skill preferences' });
  }
}

async function updateSkillPreferences(req, res) {
  try {
    const activeSkillIds = Array.isArray(req.body?.activeSkillIds)
      ? req.body.activeSkillIds.filter(Boolean)
      : [];

    await updateUser(req.user.id, {
      skillPreferences: {
        activeSkillIds,
      },
    });

    return res.status(200).json({
      skillPreferences: {
        activeSkillIds,
      },
    });
  } catch (error) {
    logger.error('[SkillsController.updateSkillPreferences] Failed', error);
    return res.status(500).json({ error: 'Failed to update skill preferences' });
  }
}

async function invokeSkill(req, res) {
  try {
    const { gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      const payload = await gatewayRequest({
        req,
        settings: gateway,
        method: 'post',
        path: '/v1/skills/invoke',
        data: {
          userId: req.user?.id,
          orgId: req.user?.orgId ?? req.user?.organizationId ?? 'default',
          conversationId: req.body?.conversationId,
          operation: req.body?.operation ?? 'add',
          skillId: req.body?.skillId,
          activeSkillIds: req.body?.activeSkillIds,
        },
      });
      return res.status(200).json(payload);
    }

    const { skillId, conversationId, operation = 'add', persist = false } = req.body ?? {};
    if (!skillId || typeof skillId !== 'string') {
      return res.status(400).json({ error: 'skillId is required' });
    }

    const skill = await getSkillByIdentifier(skillId);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    const inScope =
      skill.scope === 'org' || skill.scope === 'global' || `${skill.ownerId ?? ''}` === req.user.id;
    if (!inScope) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const user = await getUserById(req.user.id, 'skillPreferences');
    const existing = Array.isArray(user?.skillPreferences?.activeSkillIds)
      ? [...user.skillPreferences.activeSkillIds]
      : [];

    let next = existing;
    if (operation === 'remove') {
      next = existing.filter((id) => id !== skill.skillId);
    } else if (operation === 'set' && Array.isArray(req.body?.activeSkillIds)) {
      next = req.body.activeSkillIds.filter(Boolean);
    } else if (!existing.includes(skill.skillId)) {
      next = [...existing, skill.skillId];
    }

    if (persist) {
      await updateUser(req.user.id, {
        skillPreferences: {
          activeSkillIds: next,
        },
      });
    }

    if (
      conversationId &&
      typeof conversationId === 'string' &&
      conversationId !== Constants.NEW_CONVO
    ) {
      const convo = await getConvo(req.user.id, conversationId);
      const convoSkillIds = Array.isArray(convo?.activeSkillIds) ? convo.activeSkillIds : [];
      let nextConvo = convoSkillIds;

      if (operation === 'remove') {
        nextConvo = convoSkillIds.filter((id) => id !== skill.skillId);
      } else if (operation === 'set' && Array.isArray(req.body?.activeSkillIds)) {
        nextConvo = req.body.activeSkillIds.filter(Boolean);
      } else if (!convoSkillIds.includes(skill.skillId)) {
        nextConvo = [...convoSkillIds, skill.skillId];
      }

      await saveConvo(
        req,
        {
          conversationId,
          activeSkillIds: nextConvo,
        },
        { context: 'api/server/controllers/SkillsController.js #invokeSkill' },
      );
    }

    return res.status(200).json({
      skillId: skill.skillId,
      activeSkillIds: next,
      persisted: persist,
    });
  } catch (error) {
    logger.error('[SkillsController.invokeSkill] Failed', error);
    return res.status(500).json({ error: 'Failed to invoke skill' });
  }
}

async function listSkillRepositories(req, res) {
  try {
    const { appConfig, gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      const payload = await gatewayRequest({
        req,
        settings: gateway,
        method: 'get',
        path: '/v1/admin/repos',
      });
      return res.status(200).json(payload);
    }

    const effectiveSkillsConfig = applyRepoPolicyOverrides(appConfig?.config?.skills, true);
    return res.status(200).json({
      repositories: effectiveSkillsConfig?.repositories ?? [],
    });
  } catch (error) {
    logger.error('[SkillsController.listSkillRepositories] Failed', error);
    return res.status(500).json({ error: 'Failed to fetch skill repositories' });
  }
}

async function updateSkillRepositoryForkPolicy(req, res) {
  try {
    const { appConfig, gateway } = await resolveSkillsMode(req);
    if (gateway.enabled) {
      const payload = await gatewayRequest({
        req,
        settings: gateway,
        method: 'put',
        path: `/v1/admin/repos/${encodeURIComponent(req.params?.repoId ?? '')}/fork-policy`,
        data: {
          forkingAllowed: req.body?.forkingAllowed,
        },
      });
      return res.status(200).json(payload);
    }

    const repoId = `${req.params?.repoId ?? ''}`.trim();
    const forkingAllowed = req.body?.forkingAllowed;
    if (!repoId) {
      return res.status(400).json({ error: 'repoId is required' });
    }

    if (typeof forkingAllowed !== 'boolean') {
      return res.status(400).json({ error: 'forkingAllowed must be a boolean' });
    }

    const repos = appConfig?.config?.skills?.repositories ?? [];
    const repoExists = repos.some((repo) => repo.id === repoId);
    if (!repoExists) {
      return res.status(404).json({ error: 'Repository not found in skills config' });
    }

    setRepoForkingPolicy({
      repoId,
      forkingAllowed,
      actorId: req.user?.id,
    });

    const updateResult = await updateSkills({
      filter: {
        scope: { $in: ['org', 'global'] },
        skillId: { $regex: `^${escapeRegex(repoId)}:` },
      },
      update: {
        forkingAllowed,
        updatedBy: req.user?.id,
      },
    });

    return res.status(200).json({
      repoId,
      forkingAllowed,
      modifiedSkills: updateResult?.modifiedCount ?? 0,
    });
  } catch (error) {
    logger.error('[SkillsController.updateSkillRepositoryForkPolicy] Failed', error);
    return res.status(500).json({ error: 'Failed to update fork policy' });
  }
}

module.exports = {
  listSkills,
  getSkill,
  createUserSkill,
  updateUserSkill,
  deleteUserSkill,
  syncSkills,
  listSyncRuns,
  forkSkill,
  getSkillPreferences,
  updateSkillPreferences,
  invokeSkill,
  listSkillRepositories,
  updateSkillRepositoryForkPolicy,
};
