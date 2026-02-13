const { runPolicyChecks } = require('~/server/services/Skills/policy');

/**
 * Static policy evaluator.
 * @param {import('./contracts').SkillEvaluationInput} input
 * @returns {Promise<import('./contracts').SkillEvaluationResult>}
 */
async function evaluateSafetyPolicy(input) {
  const result = runPolicyChecks({
    frontmatter: input.frontmatter,
    body: input.body,
    policy: input.appPolicy?.policy,
    limits: input.appPolicy?.limits,
  });

  return {
    status: result.pass ? 'pass' : 'fail',
    score: result.pass ? 1 : 0,
    findings: result.findings,
    evaluatorName: 'safety-policy-evaluator',
    evaluatorModel: 'static-rules-v1',
    runId: `${Date.now()}-safety-${input.versionId}`,
  };
}

module.exports = {
  evaluateSafetyPolicy,
};
