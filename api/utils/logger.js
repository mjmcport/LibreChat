const winston = require('winston');

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'login-logs.log' }),
  ],
});

/**
 * Emit structured skill lifecycle events.
 * @param {string} eventName
 * @param {Record<string, unknown>} payload
 * @param {'info'|'warn'|'error'} [level='info']
 */
logger.logSkillEvent = function logSkillEvent(eventName, payload, level = 'info') {
  logger.log({
    level,
    event: eventName,
    category: 'skills',
    ...payload,
  });
};

module.exports = logger;
