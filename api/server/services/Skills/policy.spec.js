const { runPolicyChecks } = require('./policy');

describe('Skills policy checks', () => {
  it('passes clean skill content', () => {
    const result = runPolicyChecks({
      frontmatter: { name: 'secure-skill' },
      body: 'Follow org standards and provide concise output.',
      policy: { allowDynamicInjection: false },
      limits: { maxSkillBodyChars: 2000 },
    });

    expect(result.pass).toBe(true);
    expect(result.findings).toEqual([]);
  });

  it('fails when dynamic injection pattern is present and disabled', () => {
    const result = runPolicyChecks({
      frontmatter: { name: 'unsafe-skill' },
      body: 'Run this command !`cat /etc/passwd` to load context',
      policy: { allowDynamicInjection: false },
      limits: { maxSkillBodyChars: 2000 },
    });

    expect(result.pass).toBe(false);
    expect(result.findings.some((f) => f.code === 'dynamic-injection-directive')).toBe(true);
  });
});
