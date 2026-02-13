jest.mock('@librechat/api', () => ({
  countTokens: jest.fn(async (text) => `${text ?? ''}`.trim().split(/\s+/).filter(Boolean).length),
  getModelMaxTokens: jest.fn(() => 1000),
}));

const { applySkillBudget } = require('./budget');

describe('applySkillBudget', () => {
  it('selects skills within configured budget', async () => {
    const result = await applySkillBudget({
      model: 'gpt-test',
      limits: {
        maxActiveSkillsPerConversation: 3,
        maxSkillTokens: 200,
        maxSkillBudgetPercent: 0.2,
      },
      resolved: [
        { skillId: 'a', versionId: '1', body: 'one two', source: 'org', required: true },
        { skillId: 'b', versionId: '2', body: 'three four', source: 'user' },
      ],
    });

    expect(result.ok).toBe(true);
    expect(result.selected).toHaveLength(2);
  });

  it('fails when required skill exceeds aggregate budget', async () => {
    const result = await applySkillBudget({
      model: 'gpt-test',
      limits: {
        maxActiveSkillsPerConversation: 2,
        maxSkillTokens: 1000,
        maxSkillBudgetPercent: 0.001,
      },
      resolved: [{ skillId: 'required', versionId: '1', body: 'a b c', source: 'org', required: true }],
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('Required skill');
  });
});
