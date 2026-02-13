const { logger } = require('@librechat/data-schemas');
const { Skill, SkillVersion } = require('~/db/models');

const getSkills = async (filter = {}, projection = null) => {
  try {
    return await Skill.find(filter, projection).sort({ updatedAt: -1 }).lean();
  } catch (error) {
    logger.error('[getSkills] Error fetching skills', error);
    throw error;
  }
};

const getSkillById = async (filter = {}, projection = null) => {
  try {
    return await Skill.findOne(filter, projection).lean();
  } catch (error) {
    logger.error('[getSkillById] Error fetching skill', error);
    throw error;
  }
};

const upsertSkill = async ({ skillId, update = {}, setOnInsert = {} }) => {
  try {
    return await Skill.findOneAndUpdate(
      { skillId },
      {
        ...(Object.keys(update).length > 0 ? { $set: update } : {}),
        ...(Object.keys(setOnInsert).length > 0 ? { $setOnInsert: setOnInsert } : {}),
      },
      { new: true, upsert: true },
    );
  } catch (error) {
    logger.error('[upsertSkill] Error upserting skill', error);
    throw error;
  }
};

const updateSkill = async ({ filter, update }) => {
  try {
    return await Skill.findOneAndUpdate(filter, { $set: update }, { new: true });
  } catch (error) {
    logger.error('[updateSkill] Error updating skill', error);
    throw error;
  }
};

const createSkillVersion = async (payload) => {
  try {
    return await SkillVersion.create(payload);
  } catch (error) {
    logger.error('[createSkillVersion] Error creating skill version', error);
    throw error;
  }
};

const getSkillVersionByDigest = async ({ skillId, digest }) => {
  try {
    return await SkillVersion.findOne({ skillId, digest }).lean();
  } catch (error) {
    logger.error('[getSkillVersionByDigest] Error fetching version by digest', error);
    throw error;
  }
};

module.exports = {
  getSkills,
  getSkillById,
  upsertSkill,
  updateSkill,
  createSkillVersion,
  getSkillVersionByDigest,
};
