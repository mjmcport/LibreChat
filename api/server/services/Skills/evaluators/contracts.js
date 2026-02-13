/**
 * @typedef {object} SkillEvaluationInput
 * @property {string} skillId
 * @property {string} versionId
 * @property {Record<string, unknown>} frontmatter
 * @property {string} body
 * @property {Record<string, unknown>} appPolicy
 */

/**
 * @typedef {object} SkillEvaluationResult
 * @property {'pass' | 'fail' | 'error'} status
 * @property {number} [score]
 * @property {Array<{code: string, severity: 'low'|'med'|'high', message: string}>} findings
 * @property {string} evaluatorName
 * @property {string} [evaluatorModel]
 * @property {string} [runId]
 */

module.exports = {};
