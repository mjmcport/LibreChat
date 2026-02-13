const path = require('path');
const { logger } = require('@librechat/data-schemas');

require('module-alias')({ base: path.resolve(__dirname, '..', 'api') });
const connect = require('./connect');
const { Skill } = require('~/db/models');

async function migrateSkillsDefaults({ dryRun = true } = {}) {
  await connect();

  logger.info('Starting Skills defaults migration', { dryRun });

  const filter = {
    scope: { $in: ['org', 'global'] },
    $or: [{ forkingAllowed: { $exists: false } }, { forkingAllowed: null }],
  };

  const candidates = await Skill.find(filter, '_id skillId scope forkingAllowed').lean();

  if (dryRun) {
    return {
      dryRun: true,
      candidates: candidates.length,
      sample: candidates.slice(0, 20).map((skill) => ({
        _id: skill._id,
        skillId: skill.skillId,
        scope: skill.scope,
      })),
    };
  }

  const result = await Skill.updateMany(filter, {
    $set: {
      forkingAllowed: true,
      updatedAt: new Date(),
    },
  });

  return {
    dryRun: false,
    matched: result.matchedCount ?? 0,
    modified: result.modifiedCount ?? 0,
  };
}

if (require.main === module) {
  const dryRun = process.argv.includes('--dry-run');
  migrateSkillsDefaults({ dryRun })
    .then((result) => {
      logger.info('Skills defaults migration completed', result);
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Skills defaults migration failed', error);
      process.exit(1);
    });
}

module.exports = {
  migrateSkillsDefaults,
};
