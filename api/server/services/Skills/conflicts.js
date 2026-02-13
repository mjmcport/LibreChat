/**
 * Detects skill conflicts after precedence resolution.
 * Conflicts are informational by default; locked org conflicts are fatal.
 *
 * @param {Array<{ skillId: string; versionId: string; slug: string; source: string; locked?: boolean; }>} resolved
 */
function detectSkillConflicts(resolved) {
  /** @type {Array<{code: string; severity: 'low'|'med'|'high'; message: string; skillIds: string[]}>} */
  const findings = [];
  /** @type {Map<string, Array<{ skillId: string; source: string; locked?: boolean }>>} */
  const bySlug = new Map();

  for (const item of resolved) {
    const slug = `${item.slug ?? ''}`.trim().toLowerCase();
    if (!slug) {
      continue;
    }
    if (!bySlug.has(slug)) {
      bySlug.set(slug, []);
    }
    bySlug.get(slug).push({
      skillId: item.skillId,
      source: item.source,
      locked: item.locked === true,
    });
  }

  for (const [slug, items] of bySlug.entries()) {
    if (items.length <= 1) {
      continue;
    }

    const hasLockedOrg = items.some((item) => item.locked && item.source === 'org');

    findings.push({
      code: hasLockedOrg ? 'locked-org-skill-conflict' : 'skill-slug-conflict',
      severity: hasLockedOrg ? 'high' : 'med',
      message: hasLockedOrg
        ? `Locked organization skill conflict detected for slug \"${slug}\".`
        : `Multiple active skills resolve to slug \"${slug}\".`,
      skillIds: items.map((item) => item.skillId),
    });
  }

  return {
    findings,
    hasBlockingConflict: findings.some((f) => f.severity === 'high'),
  };
}

module.exports = {
  detectSkillConflicts,
};
