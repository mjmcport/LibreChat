const axios = require('axios');
const { logger } = require('@librechat/data-schemas');

function getGatewaySettings(appConfig) {
  const skillsConfig = appConfig?.config?.skills;
  const provider = skillsConfig?.provider;
  const mode = provider?.mode ?? 'internal';
  const gateway = provider?.gateway ?? {};

  return {
    enabled: mode === 'external' && typeof gateway.baseUrl === 'string' && gateway.baseUrl.length > 0,
    mode,
    baseUrl: gateway.baseUrl,
    timeoutMs: gateway.timeoutMs ?? 15000,
    forwardUserAuth: gateway.forwardUserAuth === true,
  };
}

function buildHeaders({ req, settings }) {
  /** @type {Record<string, string>} */
  const headers = {
    'x-librechat-user-id': `${req.user?.id ?? ''}`,
    'x-librechat-role': `${req.user?.role ?? ''}`,
  };

  if (settings.forwardUserAuth && typeof req.headers?.authorization === 'string') {
    headers.authorization = req.headers.authorization;
  }

  return headers;
}

async function gatewayRequest({ req, settings, method, path, data, params }) {
  if (!settings.enabled) {
    throw new Error('Skills gateway is not configured');
  }

  const url = `${settings.baseUrl.replace(/\/+$/, '')}${path}`;
  try {
    const response = await axios.request({
      method,
      url,
      data,
      params,
      timeout: settings.timeoutMs,
      headers: buildHeaders({ req, settings }),
    });
    return response.data;
  } catch (error) {
    logger.error('[SkillsGateway] Request failed', {
      method,
      path,
      status: error?.response?.status,
      message: error?.message,
    });

    if (error?.response?.data) {
      const message = error.response.data.error || error.response.data.message;
      throw new Error(message || 'Skills gateway request failed');
    }
    throw error;
  }
}

async function resolveExternalConversationSkills({ req, conversationId, model, requestActiveSkillIds }) {
  const settings = getGatewaySettings(req.config);
  if (!settings.enabled) {
    throw new Error('External skills mode not enabled');
  }

  const payload = await gatewayRequest({
    req,
    settings,
    method: 'post',
    path: '/v1/skills/resolve',
    data: {
      userId: req.user?.id,
      orgId: req.user?.orgId ?? req.user?.organizationId ?? 'default',
      conversationId,
      model,
      activeSkillIds: Array.isArray(requestActiveSkillIds) ? requestActiveSkillIds : [],
    },
  });

  return {
    instructions: payload?.instructions ?? '',
    activeSkillVersionIds: Array.isArray(payload?.activeSkillVersionIds)
      ? payload.activeSkillVersionIds
      : [],
    activeSkillIds: Array.isArray(payload?.activeSkillIds) ? payload.activeSkillIds : [],
    resolutionMeta: payload?.resolutionMeta ?? { enabled: true, mode: 'external' },
  };
}

module.exports = {
  getGatewaySettings,
  gatewayRequest,
  resolveExternalConversationSkills,
};
