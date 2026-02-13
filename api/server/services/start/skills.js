const { logger } = require('@librechat/data-schemas');
const { getAppConfig } = require('~/server/services/Config/app');
const { syncSkillsFromConfig } = require('~/server/services/Skills/sync');

let schedulerHandle = null;
let syncInProgress = false;

async function runScheduledSync() {
  if (syncInProgress) {
    logger.warn('[SkillsSyncScheduler] Previous run still in progress. Skipping this interval.');
    return;
  }

  syncInProgress = true;
  try {
    const appConfig = await getAppConfig();
    const summary = await syncSkillsFromConfig({
      appConfig,
      actorId: undefined,
      mode: 'scheduled',
    });
    logger.info('[SkillsSyncScheduler] Sync completed', summary);
  } catch (error) {
    logger.error('[SkillsSyncScheduler] Sync failed', error);
  } finally {
    syncInProgress = false;
  }
}

function startSkillsSyncScheduler(appConfig) {
  const skillsConfig = appConfig?.config?.skills;

  if (!skillsConfig?.enabled) {
    logger.info('[SkillsSyncScheduler] Skills disabled; scheduler not started.');
    return;
  }

  const intervalMinutes = skillsConfig?.sync?.intervalMinutes ?? 60;
  const intervalMs = Math.max(1, intervalMinutes) * 60 * 1000;

  if (schedulerHandle) {
    clearInterval(schedulerHandle);
  }

  schedulerHandle = setInterval(() => {
    runScheduledSync().catch((error) => {
      logger.error('[SkillsSyncScheduler] Unhandled sync error', error);
    });
  }, intervalMs);

  if (typeof schedulerHandle.unref === 'function') {
    schedulerHandle.unref();
  }

  runScheduledSync().catch((error) => {
    logger.error('[SkillsSyncScheduler] Initial sync failed', error);
  });

  logger.info(`[SkillsSyncScheduler] Started with ${intervalMinutes} minute interval.`);
}

function stopSkillsSyncScheduler() {
  if (schedulerHandle) {
    clearInterval(schedulerHandle);
    schedulerHandle = null;
  }
}

module.exports = {
  startSkillsSyncScheduler,
  stopSkillsSyncScheduler,
};
