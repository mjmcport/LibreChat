jest.mock('@librechat/data-schemas', () => ({
  logger: {
    error: jest.fn(),
  },
}));

jest.mock('./safetyPolicy', () => ({
  evaluateSafetyPolicy: jest.fn(),
}));

jest.mock('./promptInjection', () => ({
  evaluatePromptInjection: jest.fn(),
}));

const { evaluateSafetyPolicy } = require('./safetyPolicy');
const { evaluatePromptInjection } = require('./promptInjection');
const { runRequiredEvaluators, REQUIRED_EVALUATORS } = require('./runner');

describe('Skills evaluator runner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('runs required evaluators and returns pass when all pass', async () => {
    evaluateSafetyPolicy.mockResolvedValue({
      status: 'pass',
      score: 1,
      findings: [],
      evaluatorName: 'safety-policy-evaluator',
    });
    evaluatePromptInjection.mockResolvedValue({
      status: 'pass',
      score: 1,
      findings: [],
      evaluatorName: 'prompt-injection-evaluator',
    });

    const result = await runRequiredEvaluators({
      skillId: 's1',
      versionId: 'v1',
      frontmatter: {},
      body: 'safe content',
      appPolicy: {},
    });

    expect(REQUIRED_EVALUATORS).toEqual([
      'safety-policy-evaluator',
      'prompt-injection-evaluator',
    ]);
    expect(evaluateSafetyPolicy).toHaveBeenCalled();
    expect(evaluatePromptInjection).toHaveBeenCalled();
    expect(result.status).toBe('pass');
    expect(result.failClosed).toBe(false);
    expect(result.findings).toEqual([]);
  });

  it('fails closed when evaluator throws', async () => {
    evaluateSafetyPolicy.mockImplementation(async () => {
      throw new Error('timeout');
    });
    evaluatePromptInjection.mockResolvedValue({
      status: 'pass',
      score: 1,
      findings: [],
      evaluatorName: 'prompt-injection-evaluator',
    });

    const result = await runRequiredEvaluators({
      skillId: 's1',
      versionId: 'v1',
      frontmatter: {},
      body: 'safe content',
      appPolicy: {},
    });

    expect(result.status).toBe('fail');
    expect(result.failClosed).toBe(true);
    expect(result.results.some((r) => r.status === 'error')).toBe(true);
    expect(result.findings.some((f) => f.code === 'evaluator-error')).toBe(true);
  });
});
