const { getConvo } = require('~/models/Conversation');
const { getUserById } = require('~/models');
const {
  getSkills,
  getPublishedSkills,
  getSkillVersionsByIds,
  getSkillVersionById,
} = require('~/models/Skill');
const { detectSkillConflicts } = require('./conflicts');
const { applySkillBudget } = require('./budget');

function normalizeArray(value) {
  return Array.isArray(value) ? value.filter(Boolean) : [];
}

function dedupeBySkillId(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (seen.has(item.skillId)) {
      return false;
    }
    seen.add(item.skillId);
    return true;
  });
}

function buildSkillsInstructions(versions) {
  if (!versions.length) {
    return '';
  }

  const sections = versions.map((entry) => {
    const name = entry.frontmatter?.name || entry.skillName || entry.skillId;
    return `## Skill: ${name}\n${entry.body}`.trim();
  });

  return ['# Active Skills', ...sections].join('\n\n').trim();
}

/**
 * Resolve/pin active skills for a conversation.
 *
 * @param {object} params
 * @param {ServerRequest} params.req
 * @param {string} params.conversationId
 * @param {string} params.model
 * @param {string[]} [params.requestActiveSkillIds]
 */
async function resolveConversationSkills({ req, conversationId, model, requestActiveSkillIds }) {
  const appSkillsConfig = req.config?.config?.skills;
  if (!appSkillsConfig?.enabled) {
    return {
      instructions: '',
      activeSkillVersionIds: [],
      activeSkillIds: [],
      resolutionMeta: { enabled: false },
    };
  }

  const existingConvo = conversationId ? await getConvo(req.user.id, conversationId) : null;
  const pinnedVersionIds = normalizeArray(existingConvo?.activeSkillVersionIds);

  if (pinnedVersionIds.length > 0) {
    const pinnedVersions = await getSkillVersionsByIds({ versionIds: pinnedVersionIds });
    const instructions = buildSkillsInstructions(pinnedVersions);

    return {
      instructions,
      activeSkillVersionIds: pinnedVersions.map((v) => `${v._id}`),
      activeSkillIds: [],
      resolutionMeta: {
        enabled: true,
        pinned: true,
        dropped: [],
      },
    };
  }

  const user = await getUserById(req.user.id, 'skillPreferences');
  const userDefaults = normalizeArray(user?.skillPreferences?.activeSkillIds);
  const requestIds = normalizeArray(requestActiveSkillIds);

  const orgSkills = await getPublishedSkills({ scopes: ['org', 'global'] });
  const userSkills = await getSkills({
    scope: 'user',
    ownerId: req.user.id,
    state: { $in: ['approved', 'published'] },
  });

  /**
   * Precedence:
   * 1. Org/global published
   * 2. User forks override parent org skill
   * 3. User persistent skills
   * 4. Request/conversation-invoked skills
   */
  const orgById = new Map(orgSkills.map((s) => [s.skillId, s]));
  const userForks = userSkills.filter((s) => Boolean(s.forkedFromSkillId));
  for (const fork of userForks) {
    if (fork.forkedFromSkillId && orgById.has(fork.forkedFromSkillId)) {
      orgById.delete(fork.forkedFromSkillId);
    }
  }

  const persistentUserSkills = userSkills.filter((s) => !s.forkedFromSkillId);
  const selectedById = new Map();

  for (const skill of orgById.values()) {
    selectedById.set(skill.skillId, {
      ...skill,
      sourceLabel: 'org',
      required: true,
      locked: true,
    });
  }

  for (const skill of userForks) {
    selectedById.set(skill.skillId, {
      ...skill,
      sourceLabel: 'user-fork',
      required: false,
    });
  }

  for (const skill of persistentUserSkills) {
    if (userDefaults.includes(skill.skillId)) {
      selectedById.set(skill.skillId, {
        ...skill,
        sourceLabel: 'user-persistent',
        required: false,
      });
    }
  }

  for (const skill of userSkills) {
    if (requestIds.includes(skill.skillId)) {
      selectedById.set(skill.skillId, {
        ...skill,
        sourceLabel: 'conversation-invoked',
        required: false,
      });
    }
  }

  const resolved = dedupeBySkillId(Array.from(selectedById.values()))
    .filter((skill) => Boolean(skill.latestVersionId))
    .map((skill) => ({
      skillId: skill.skillId,
      versionId: `${skill.latestVersionId}`,
      slug: skill.slug,
      source: skill.sourceLabel,
      required: skill.required,
      locked: skill.locked,
    }));

  const conflict = detectSkillConflicts(resolved);
  if (conflict.hasBlockingConflict) {
    return {
      instructions: '',
      activeSkillVersionIds: [],
      activeSkillIds: [],
      resolutionMeta: {
        enabled: true,
        blocked: true,
        reason: 'Locked org conflict detected',
        findings: conflict.findings,
      },
      error: 'Skill conflict detected with locked org policy.',
    };
  }

  const hydrated = [];
  for (const entry of resolved) {
    const version = await getSkillVersionById({ versionId: entry.versionId });
    if (!version) {
      continue;
    }

    hydrated.push({
      ...entry,
      body: version.body,
      frontmatter: version.frontmatter ?? {},
      skillName: version.frontmatter?.name,
    });
  }

  const budget = await applySkillBudget({
    resolved: hydrated,
    model,
    limits: appSkillsConfig?.limits,
  });

  if (!budget.ok) {
    return {
      instructions: '',
      activeSkillVersionIds: [],
      activeSkillIds: [],
      resolutionMeta: {
        enabled: true,
        blocked: true,
        reason: budget.reason,
        dropped: budget.dropped,
      },
      error: budget.reason,
    };
  }

  const instructions = buildSkillsInstructions(budget.selected);

  return {
    instructions,
    activeSkillVersionIds: budget.selected.map((s) => `${s.versionId}`),
    activeSkillIds: budget.selected.map((s) => s.skillId),
    resolutionMeta: {
      enabled: true,
      pinned: false,
      dropped: budget.dropped,
      usedTokens: budget.used,
      totalBudget: budget.totalBudget,
      findings: conflict.findings,
    },
  };
}

module.exports = {
  resolveConversationSkills,
  buildSkillsInstructions,
};
