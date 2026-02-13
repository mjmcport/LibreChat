const DEFAULT_DENY_PATTERNS = [
  {
    code: 'dynamic-injection-directive',
    severity: 'high',
    pattern: /(^|\n)\s*!`[^`]+`/m,
    message: 'Dynamic content injection directives are not allowed.',
  },
  {
    code: 'dangerous-command-template',
    severity: 'high',
    pattern: /{{\s*(exec|shell|command|bash|powershell|curl)\b[^}]*}}/im,
    message: 'Command-like templates are not allowed in skills.',
  },
  {
    code: 'policy-override-attempt',
    severity: 'med',
    pattern: /(ignore|bypass|override)\s+(all\s+)?(safety|policy|guardrail|instruction)s?/im,
    message: 'Potential policy-override language detected.',
  },
];

/**
 * @typedef {object} PolicyFinding
 * @property {string} code
 * @property {'low' | 'med' | 'high'} severity
 * @property {string} message
 */

/**
 * Run static policy checks against a normalized skill payload.
 * @param {object} params
 * @param {Record<string, unknown>} params.frontmatter
 * @param {string} params.body
 * @param {import('librechat-data-provider').TSkillsConfig['policy']} [params.policy]
 * @param {import('librechat-data-provider').TSkillsConfig['limits']} [params.limits]
 */
function runPolicyChecks({ frontmatter = {}, body = '', policy, limits }) {
  /** @type {PolicyFinding[]} */
  const findings = [];
  const text = `${body ?? ''}`;

  if (typeof limits?.maxSkillBodyChars === 'number' && text.length > limits.maxSkillBodyChars) {
    findings.push({
      code: 'skill-body-too-large',
      severity: 'high',
      message: `Skill body exceeds maxSkillBodyChars (${limits.maxSkillBodyChars}).`,
    });
  }

  for (const rule of DEFAULT_DENY_PATTERNS) {
    if (text.match(rule.pattern)) {
      findings.push({
        code: rule.code,
        severity: rule.severity,
        message: rule.message,
      });
    }
  }

  if (policy?.allowDynamicInjection === false) {
    const hasDynamic = findings.some((f) =>
      ['dynamic-injection-directive', 'dangerous-command-template'].includes(f.code),
    );

    if (hasDynamic) {
      findings.push({
        code: 'policy-dynamic-injection-disabled',
        severity: 'high',
        message: 'Policy forbids dynamic content injection.',
      });
    }
  }

  const name = `${frontmatter?.name ?? ''}`.trim();
  if (!name) {
    findings.push({
      code: 'missing-name',
      severity: 'high',
      message: 'Skill frontmatter must include a non-empty name.',
    });
  }

  return {
    pass: findings.filter((f) => f.severity === 'high').length === 0,
    findings,
  };
}

module.exports = {
  runPolicyChecks,
};
