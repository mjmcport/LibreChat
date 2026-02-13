jest.mock('./resolution', () => ({
  resolveConversationSkills: jest.fn(),
}));

jest.mock('./gateway', () => ({
  getGatewaySettings: jest.fn(),
  resolveExternalConversationSkills: jest.fn(),
}));

const { resolveConversationSkills } = require('./resolution');
const { getGatewaySettings, resolveExternalConversationSkills } = require('./gateway');
const { resolveSkillsForConversation } = require('./resolve');

describe('resolveSkillsForConversation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses internal resolver when gateway is disabled', async () => {
    getGatewaySettings.mockReturnValue({ enabled: false });
    resolveConversationSkills.mockResolvedValue({ instructions: 'internal' });

    const result = await resolveSkillsForConversation({
      req: { config: {} },
      conversationId: 'c1',
      model: 'gpt-test',
    });

    expect(resolveConversationSkills).toHaveBeenCalled();
    expect(resolveExternalConversationSkills).not.toHaveBeenCalled();
    expect(result.instructions).toBe('internal');
  });

  it('uses external resolver when gateway is enabled', async () => {
    getGatewaySettings.mockReturnValue({ enabled: true });
    resolveExternalConversationSkills.mockResolvedValue({ instructions: 'external' });

    const result = await resolveSkillsForConversation({
      req: { config: {} },
      conversationId: 'c2',
      model: 'gpt-test',
    });

    expect(resolveExternalConversationSkills).toHaveBeenCalled();
    expect(resolveConversationSkills).not.toHaveBeenCalled();
    expect(result.instructions).toBe('external');
  });
});
