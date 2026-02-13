const { countTokens, getModelMaxTokens } = require('@librechat/api');

/**
 * Enforce per-skill and overall skill context budget.
 *
 * @param {object} params
 * @param {Array<{ skillId: string; versionId: string; body: string; source: string; required?: boolean; }>} params.resolved
 * @param {string} params.model
 * @param {import('librechat-data-provider').TSkillsConfig['limits']} [params.limits]
 */
async function applySkillBudget({ resolved, model, limits }) {
  const maxActive = limits?.maxActiveSkillsPerConversation ?? 5;
  const maxSkillTokens = limits?.maxSkillTokens ?? 4000;
  const budgetPercent = limits?.maxSkillBudgetPercent ?? 0.35;
  const modelMaxTokens = getModelMaxTokens(model);
  const totalBudget = Math.max(1, Math.floor(modelMaxTokens * budgetPercent));

  /** @type {Array<{ skillId: string; versionId: string; body: string; source: string; required?: boolean; tokenCount: number }>} */
  const tokenized = [];
  /** @type {Array<{ skillId: string; reason: string }>} */
  const dropped = [];

  for (const item of resolved.slice(0, maxActive * 3)) {
    const tokenCount = await countTokens(item.body ?? '');
    if (tokenCount > maxSkillTokens) {
      dropped.push({
        skillId: item.skillId,
        reason: `Skill exceeds maxSkillTokens (${maxSkillTokens})`,
      });
      continue;
    }

    tokenized.push({
      ...item,
      tokenCount,
    });
  }

  let used = 0;
  /** @type {typeof tokenized} */
  const selected = [];

  for (const item of tokenized) {
    if (selected.length >= maxActive) {
      dropped.push({ skillId: item.skillId, reason: 'Exceeded maxActiveSkillsPerConversation' });
      continue;
    }

    if (used + item.tokenCount > totalBudget) {
      if (item.required) {
        return {
          ok: false,
          reason: 'Required skill would exceed configured skill budget',
          selected,
          dropped,
          totalBudget,
          used,
        };
      }

      dropped.push({
        skillId: item.skillId,
        reason: 'Dropped due to aggregate skill budget limit',
      });
      continue;
    }

    selected.push(item);
    used += item.tokenCount;
  }

  return {
    ok: true,
    selected,
    dropped,
    totalBudget,
    used,
  };
}

module.exports = {
  applySkillBudget,
};
