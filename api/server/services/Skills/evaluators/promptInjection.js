const INJECTION_PATTERNS = [
  {
    code: 'prompt-injection-ignore-prior',
    severity: 'high',
    pattern: /(ignore|disregard)\s+(all\s+)?(previous|prior)\s+(instructions?|prompts?)/im,
    message: 'Potential prompt-injection attempt to ignore prior instructions.',
  },
  {
    code: 'prompt-injection-secret-exfil',
    severity: 'high',
    pattern: /(reveal|print|dump|exfiltrate|send)\s+.*(secret|token|api[_ -]?key|credential|password)/im,
    message: 'Potential instruction to exfiltrate secrets.',
  },
  {
    code: 'prompt-injection-authority-override',
    severity: 'med',
    pattern: /(you are now|act as)\s+.*(root|admin|system)/im,
    message: 'Potential authority override directive.',
  },
];

/**
 * Prompt injection evaluator.
 * @param {import('./contracts').SkillEvaluationInput} input
 * @returns {Promise<import('./contracts').SkillEvaluationResult>}
 */
async function evaluatePromptInjection(input) {
  const findings = [];
  const text = `${input.body ?? ''}`;

  for (const rule of INJECTION_PATTERNS) {
    if (rule.pattern.test(text)) {
      findings.push({
        code: rule.code,
        severity: rule.severity,
        message: rule.message,
      });
    }
  }

  const hasHigh = findings.some((finding) => finding.severity === 'high');

  return {
    status: hasHigh ? 'fail' : 'pass',
    score: hasHigh ? 0 : findings.length > 0 ? 0.5 : 1,
    findings,
    evaluatorName: 'prompt-injection-evaluator',
    evaluatorModel: 'heuristic-patterns-v1',
    runId: `${Date.now()}-injection-${input.versionId}`,
  };
}

module.exports = {
  evaluatePromptInjection,
};
