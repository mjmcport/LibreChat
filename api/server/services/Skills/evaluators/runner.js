const { logger } = require('@librechat/data-schemas');
const { evaluateSafetyPolicy } = require('./safetyPolicy');
const { evaluatePromptInjection } = require('./promptInjection');

const REGISTRY = {
  'safety-policy-evaluator': evaluateSafetyPolicy,
  'prompt-injection-evaluator': evaluatePromptInjection,
};

const REQUIRED_EVALUATORS = ['safety-policy-evaluator', 'prompt-injection-evaluator'];

/**
 * Executes required skill evaluators.
 * @param {import('./contracts').SkillEvaluationInput} input
 */
async function runRequiredEvaluators(input) {
  /** @type {import('./contracts').SkillEvaluationResult[]} */
  const results = [];

  for (const evaluatorName of REQUIRED_EVALUATORS) {
    const evaluator = REGISTRY[evaluatorName];
    if (!evaluator) {
      results.push({
        status: 'error',
        findings: [
          {
            code: 'evaluator-missing',
            severity: 'high',
            message: `Required evaluator \"${evaluatorName}\" is not registered.`,
          },
        ],
        evaluatorName,
      });
      continue;
    }

    try {
      const result = await evaluator(input);
      results.push(result);
    } catch (error) {
      logger.error('[SkillsEvaluatorRunner] Evaluator failed', {
        evaluatorName,
        error,
      });
      results.push({
        status: 'error',
        findings: [
          {
            code: 'evaluator-error',
            severity: 'high',
            message: `Evaluator \"${evaluatorName}\" errored: ${error.message}`,
          },
        ],
        evaluatorName,
      });
    }
  }

  const failed = results.filter((r) => r.status !== 'pass');
  const status = failed.length > 0 ? 'fail' : 'pass';

  return {
    status,
    requiredEvaluators: REQUIRED_EVALUATORS,
    results,
    findings: results.flatMap((r) => r.findings ?? []),
    failClosed: failed.length > 0,
  };
}

module.exports = {
  runRequiredEvaluators,
  REQUIRED_EVALUATORS,
};
