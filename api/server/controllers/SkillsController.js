const { logger } = require('@librechat/data-schemas');
const { getAppConfig } = require('~/server/services/Config/app');
const { getSkills } = require('~/models/Skill');
const { syncSkillsFromConfig, getSyncCandidates } = require('~/server/services/Skills/sync');
const { getSyncAudit } = require('~/server/services/Skills/audit');

async function listSkills(req, res) {
  try {
    const skills = await getSkills({}, '-__v');
    return res.status(200).json({ skills });
  } catch (error) {
    logger.error('[SkillsController.listSkills] Failed to list skills', error);
    return res.status(500).json({ error: 'Failed to list skills' });
  }
}

async function syncSkills(req, res) {
  try {
    const appConfig = await getAppConfig({ role: req.user?.role });
    const summary = await syncSkillsFromConfig({
      appConfig,
      actorId: req.user?.id,
    });

    return res.status(200).json({ summary });
  } catch (error) {
    logger.error('[SkillsController.syncSkills] Failed to sync skills', error);
    return res.status(500).json({ error: 'Failed to sync skills' });
  }
}

async function listSyncRuns(req, res) {
  try {
    const runLimit = Number.parseInt(`${req.query?.runLimit ?? ''}`, 10);
    const candidateLimit = Number.parseInt(`${req.query?.candidateLimit ?? ''}`, 10);
    const runs = getSyncAudit(Number.isFinite(runLimit) ? runLimit : 50);
    const candidates = await getSyncCandidates({
      limit: Number.isFinite(candidateLimit) ? candidateLimit : 100,
    });
    return res.status(200).json({ runs, candidates });
  } catch (error) {
    logger.error('[SkillsController.listSyncRuns] Failed to fetch sync runs', error);
    return res.status(500).json({ error: 'Failed to fetch sync runs' });
  }
}

async function forkSkill(req, res) {
  return res.status(501).json({
    error: 'Skill forking endpoint is not implemented yet.',
    skill: req.params?.id,
  });
}

module.exports = {
  listSkills,
  syncSkills,
  listSyncRuns,
  forkSkill,
};
