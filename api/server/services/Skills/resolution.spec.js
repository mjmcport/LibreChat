jest.mock('~/models/Conversation', () => ({
  getConvo: jest.fn(),
}));

jest.mock('~/models', () => ({
  getUserById: jest.fn(),
}));

jest.mock('~/models/Skill', () => ({
  getSkills: jest.fn(),
  getPublishedSkills: jest.fn(),
  getSkillVersionsByIds: jest.fn(),
  getSkillVersionById: jest.fn(),
}));

jest.mock('./conflicts', () => ({
  detectSkillConflicts: jest.fn(),
}));

jest.mock('./budget', () => ({
  applySkillBudget: jest.fn(),
}));

jest.mock('./audit', () => ({
  recordRuntimeAudit: jest.fn(),
}));

const { getConvo } = require('~/models/Conversation');
const { getUserById } = require('~/models');
const {
  getSkills,
  getPublishedSkills,
  getSkillVersionsByIds,
  getSkillVersionById,
} = require('~/models/Skill');
const { detectSkillConflicts } = require('./conflicts');
const { applySkillBudget } = require('./budget');
const { resolveConversationSkills } = require('./resolution');

describe('resolveConversationSkills', () => {
  const req = {
    user: { id: 'user-1' },
    config: {
      config: {
        skills: {
          enabled: true,
          limits: {
            maxActiveSkillsPerConversation: 5,
            maxSkillBudgetPercent: 0.35,
          },
        },
      },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    getConvo.mockResolvedValue(null);
    getUserById.mockResolvedValue({ skillPreferences: { activeSkillIds: [] } });
    getPublishedSkills.mockResolvedValue([]);
    getSkills.mockResolvedValue([]);
    detectSkillConflicts.mockReturnValue({ hasBlockingConflict: false, findings: [] });
    applySkillBudget.mockResolvedValue({
      ok: true,
      selected: [],
      dropped: [],
      totalBudget: 1000,
      used: 0,
    });
  });

  it('returns pinned instructions when conversation has pinned versions', async () => {
    getConvo.mockResolvedValue({
      activeSkillVersionIds: ['v1'],
    });
    getSkillVersionsByIds.mockResolvedValue([
      {
        _id: 'v1',
        skillId: 'repo:safe',
        body: 'Pinned instructions',
        frontmatter: { name: 'Safe Skill' },
      },
    ]);

    const result = await resolveConversationSkills({
      req,
      conversationId: 'convo-1',
      model: 'gpt-test',
    });

    expect(result.resolutionMeta.pinned).toBe(true);
    expect(result.activeSkillVersionIds).toEqual(['v1']);
    expect(result.instructions).toContain('# Active Skills');
    expect(result.instructions).toContain('Pinned instructions');
  });

  it('returns blocked result when conflict detector reports locked org conflict', async () => {
    getPublishedSkills.mockResolvedValue([
      {
        skillId: 'repo:policy',
        slug: 'policy',
        latestVersionId: 'v2',
      },
    ]);
    detectSkillConflicts.mockReturnValue({
      hasBlockingConflict: true,
      findings: [{ code: 'locked-org-skill-conflict' }],
    });

    const result = await resolveConversationSkills({
      req,
      conversationId: 'convo-2',
      model: 'gpt-test',
    });

    expect(result.resolutionMeta.blocked).toBe(true);
    expect(result.error).toContain('Skill conflict detected');
  });

  it('returns blocked result when budget manager fails', async () => {
    getPublishedSkills.mockResolvedValue([
      {
        skillId: 'repo:policy',
        slug: 'policy',
        latestVersionId: 'v2',
      },
    ]);
    getSkillVersionById.mockResolvedValue({
      _id: 'v2',
      body: 'Long required instructions',
      frontmatter: { name: 'Policy' },
    });
    applySkillBudget.mockResolvedValue({
      ok: false,
      reason: 'Required skill would exceed configured skill budget',
      selected: [],
      dropped: [],
      totalBudget: 10,
      used: 0,
    });

    const result = await resolveConversationSkills({
      req,
      conversationId: 'convo-3',
      model: 'gpt-test',
    });

    expect(result.resolutionMeta.blocked).toBe(true);
    expect(result.error).toContain('Required skill would exceed configured skill budget');
  });
});
