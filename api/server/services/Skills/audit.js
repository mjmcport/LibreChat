const { logger } = require('@librechat/data-schemas');

/** @type {Array<Record<string, unknown>>} */
const syncAuditLog = [];
const MAX_AUDIT_ITEMS = 200;

/**
 * Record a sync run event in memory for operational visibility.
 * @param {Record<string, unknown>} entry
 */
function recordSyncAudit(entry) {
  syncAuditLog.unshift({
    ...entry,
    timestamp: new Date().toISOString(),
  });

  if (syncAuditLog.length > MAX_AUDIT_ITEMS) {
    syncAuditLog.length = MAX_AUDIT_ITEMS;
  }

  logger.debug('[SkillsSync] Audit entry', entry);
}

/**
 * Get recent sync audit events.
 * @param {number} [limit=50]
 * @returns {Array<Record<string, unknown>>}
 */
function getSyncAudit(limit = 50) {
  return syncAuditLog.slice(0, Math.max(1, Math.min(limit, MAX_AUDIT_ITEMS)));
}

module.exports = {
  recordSyncAudit,
  getSyncAudit,
};
