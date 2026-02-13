/** @type {Map<string, { forkingAllowed: boolean; updatedAt: string; updatedBy?: string }>} */
const repoPolicyOverrides = new Map();

function sanitizeRepoPolicy(repo = {}) {
  return {
    id: repo.id,
    scope: repo.scope,
    autoSync: repo.autoSync,
    requireApproval: repo.requireApproval,
    forkingAllowed: repo.forkingAllowed !== false,
  };
}

function applyRepoPolicyOverrides(skillsConfig, includeMetadata = false) {
  if (!skillsConfig || !Array.isArray(skillsConfig.repositories)) {
    return skillsConfig;
  }

  const repositories = skillsConfig.repositories.map((repo) => {
    const override = repoPolicyOverrides.get(repo.id);
    const forkingAllowed =
      typeof override?.forkingAllowed === 'boolean' ? override.forkingAllowed : repo.forkingAllowed !== false;
    const merged = {
      ...repo,
      forkingAllowed,
    };

    if (!includeMetadata) {
      return sanitizeRepoPolicy(merged);
    }

    return {
      ...sanitizeRepoPolicy(merged),
      override: override
        ? {
            updatedAt: override.updatedAt,
            updatedBy: override.updatedBy,
          }
        : undefined,
    };
  });

  return {
    ...skillsConfig,
    repositories,
  };
}

function setRepoForkingPolicy({ repoId, forkingAllowed, actorId }) {
  repoPolicyOverrides.set(repoId, {
    forkingAllowed,
    updatedAt: new Date().toISOString(),
    updatedBy: actorId,
  });
}

module.exports = {
  applyRepoPolicyOverrides,
  setRepoForkingPolicy,
};
