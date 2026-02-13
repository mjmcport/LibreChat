const { logger } = require('@librechat/data-schemas');
const appLogger = require('~/utils/logger');

/** @type {Array<Record<string, unknown>>} */
const syncAuditLog = [];
/** @type {Array<Record<string, unknown>>} */
const skillEventLog = [];
const MAX_AUDIT_ITEMS = 200;

function pushAuditEntry(store, entry) {
  store.unshift({
    ...entry,
    timestamp: new Date().toISOString(),
  });

  if (store.length > MAX_AUDIT_ITEMS) {
    store.length = MAX_AUDIT_ITEMS;
  }
}

function logSkillEvent(entry) {
  const level = entry.level === 'error' ? 'error' : entry.level === 'warn' ? 'warn' : 'info';
  const payload = { ...entry };
  delete payload.level;

  logger[level]('[Skills] Event', payload);

  if (typeof appLogger?.logSkillEvent === 'function') {
    appLogger.logSkillEvent(payload.event ?? 'skills-event', payload, level);
  }
}

/**
 * Record a sync run event in memory for operational visibility.
 * @param {Record<string, unknown>} entry
 */
function recordSyncAudit(entry) {
  pushAuditEntry(syncAuditLog, entry);
  pushAuditEntry(skillEventLog, {
    event: 'sync',
    ...entry,
  });
  logSkillEvent({ event: 'sync', ...entry });
}

/**
 * Get recent sync audit events.
 * @param {number} [limit=50]
 * @returns {Array<Record<string, unknown>>}
 */
function getSyncAudit(limit = 50) {
  return syncAuditLog.slice(0, Math.max(1, Math.min(limit, MAX_AUDIT_ITEMS)));
}

/**
 * Record evaluation events.
 * @param {Record<string, unknown>} entry
 */
function recordEvaluationAudit(entry) {
  pushAuditEntry(skillEventLog, {
    event: 'evaluation',
    ...entry,
  });
  logSkillEvent({ event: 'evaluation', ...entry });
}

/**
 * Record publish events.
 * @param {Record<string, unknown>} entry
 */
function recordPublishAudit(entry) {
  pushAuditEntry(skillEventLog, {
    event: 'publish',
    ...entry,
  });
  logSkillEvent({ event: 'publish', ...entry });
}

/**
 * Record runtime resolution/budget events.
 * @param {Record<string, unknown>} entry
 */
function recordRuntimeAudit(entry) {
  pushAuditEntry(skillEventLog, {
    event: 'runtime',
    ...entry,
  });
  logSkillEvent({ event: 'runtime', ...entry });
}

/**
 * Get recent skill events (sync/evaluation/publish/runtime).
 * @param {number} [limit=50]
 */
function getSkillAudit(limit = 50) {
  return skillEventLog.slice(0, Math.max(1, Math.min(limit, MAX_AUDIT_ITEMS)));
}

module.exports = {
  recordSyncAudit,
  getSyncAudit,
  recordEvaluationAudit,
  recordPublishAudit,
  recordRuntimeAudit,
  getSkillAudit,
};
