const { resolveConversationSkills } = require('./resolution');
const { getGatewaySettings, resolveExternalConversationSkills } = require('./gateway');

async function resolveSkillsForConversation(params) {
  const settings = getGatewaySettings(params?.req?.config);
  if (settings.enabled) {
    return resolveExternalConversationSkills(params);
  }

  return resolveConversationSkills(params);
}

module.exports = {
  resolveSkillsForConversation,
};
