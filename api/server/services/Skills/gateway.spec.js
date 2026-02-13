jest.mock('axios', () => ({
  request: jest.fn(),
}));

jest.mock('@librechat/data-schemas', () => ({
  logger: {
    error: jest.fn(),
  },
}));

const axios = require('axios');
const {
  getGatewaySettings,
  gatewayRequest,
  resolveExternalConversationSkills,
} = require('./gateway');

describe('Skills gateway service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns disabled settings by default', () => {
    const settings = getGatewaySettings({});
    expect(settings.enabled).toBe(false);
    expect(settings.mode).toBe('internal');
  });

  it('returns enabled settings for external mode with baseUrl', () => {
    const settings = getGatewaySettings({
      config: {
        skills: {
          provider: {
            mode: 'external',
            gateway: {
              baseUrl: 'https://skills-gateway.internal',
              timeoutMs: 1234,
              forwardUserAuth: true,
            },
          },
        },
      },
    });

    expect(settings.enabled).toBe(true);
    expect(settings.timeoutMs).toBe(1234);
    expect(settings.forwardUserAuth).toBe(true);
  });

  it('forwards auth header when configured', async () => {
    axios.request.mockResolvedValue({ data: { ok: true } });

    const req = {
      user: { id: 'u1', role: 'USER' },
      headers: { authorization: 'Bearer token' },
    };
    const settings = {
      enabled: true,
      baseUrl: 'https://skills-gateway.internal',
      timeoutMs: 5000,
      forwardUserAuth: true,
    };

    const payload = await gatewayRequest({
      req,
      settings,
      method: 'get',
      path: '/v1/skills',
    });

    expect(payload).toEqual({ ok: true });
    expect(axios.request).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({
          authorization: 'Bearer token',
          'x-librechat-user-id': 'u1',
          'x-librechat-role': 'USER',
        }),
      }),
    );
  });

  it('maps gateway response error payload', async () => {
    axios.request.mockRejectedValue({
      response: {
        status: 403,
        data: { error: 'forbidden' },
      },
      message: 'Request failed',
    });

    await expect(
      gatewayRequest({
        req: { user: { id: 'u1', role: 'USER' }, headers: {} },
        settings: {
          enabled: true,
          baseUrl: 'https://skills-gateway.internal',
          timeoutMs: 5000,
          forwardUserAuth: false,
        },
        method: 'post',
        path: '/v1/skills/invoke',
      }),
    ).rejects.toThrow('forbidden');
  });

  it('resolves conversation payload from gateway response', async () => {
    axios.request.mockResolvedValue({
      data: {
        instructions: 'abc',
        activeSkillVersionIds: ['v1'],
        activeSkillIds: ['s1'],
        resolutionMeta: { pinned: false },
      },
    });

    const result = await resolveExternalConversationSkills({
      req: {
        user: { id: 'u1', role: 'USER', orgId: 'org-1' },
        headers: {},
        config: {
          config: {
            skills: {
              provider: {
                mode: 'external',
                gateway: {
                  baseUrl: 'https://skills-gateway.internal',
                },
              },
            },
          },
        },
      },
      conversationId: 'c1',
      model: 'gpt-test',
      requestActiveSkillIds: ['s1'],
    });

    expect(result.instructions).toBe('abc');
    expect(result.activeSkillVersionIds).toEqual(['v1']);
    expect(result.activeSkillIds).toEqual(['s1']);
  });
});
