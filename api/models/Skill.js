const { logger } = require('@librechat/data-schemas');
const { Skill, SkillVersion } = require('~/db/models');
const mongoose = require('mongoose');

const getSkills = async (filter = {}, projection = null) => {
  try {
    return await Skill.find(filter, projection).sort({ updatedAt: -1 }).lean();
  } catch (error) {
    logger.error('[getSkills] Error fetching skills', error);
    throw error;
  }
};

const getPublishedSkills = async ({
  scopes = ['org', 'global'],
  ownerId,
  includeArchived = false,
} = {}) => {
  try {
    /** @type {Record<string, unknown>} */
    const filter = {
      scope: { $in: scopes },
    };

    if (!includeArchived) {
      filter.state = { $in: ['published', 'approved'] };
    }

    if (ownerId) {
      filter.ownerId = ownerId;
    }

    return await Skill.find(filter).sort({ updatedAt: -1 }).lean();
  } catch (error) {
    logger.error('[getPublishedSkills] Error fetching published skills', error);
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

const getSkillByIdentifier = async (identifier, projection = null) => {
  try {
    const query = mongoose.Types.ObjectId.isValid(identifier)
      ? { $or: [{ _id: identifier }, { skillId: identifier }] }
      : { skillId: identifier };
    return await Skill.findOne(query, projection).lean();
  } catch (error) {
    logger.error('[getSkillByIdentifier] Error fetching skill', error);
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

const updateSkills = async ({ filter, update }) => {
  try {
    return await Skill.updateMany(filter, { $set: update });
  } catch (error) {
    logger.error('[updateSkills] Error updating skills', error);
    throw error;
  }
};

const createSkill = async (payload) => {
  try {
    return await Skill.create(payload);
  } catch (error) {
    logger.error('[createSkill] Error creating skill', error);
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

const getSkillVersionById = async ({ versionId }, projection = null) => {
  try {
    return await SkillVersion.findById(versionId, projection).lean();
  } catch (error) {
    logger.error('[getSkillVersionById] Error fetching version by ID', error);
    throw error;
  }
};

const getSkillVersions = async ({ skillId }, projection = null) => {
  try {
    return await SkillVersion.find({ skillId }, projection).sort({ createdAt: -1 }).lean();
  } catch (error) {
    logger.error('[getSkillVersions] Error fetching versions', error);
    throw error;
  }
};

const getSkillVersionsByIds = async ({ versionIds }, projection = null) => {
  try {
    return await SkillVersion.find({ _id: { $in: versionIds } }, projection).lean();
  } catch (error) {
    logger.error('[getSkillVersionsByIds] Error fetching versions by IDs', error);
    throw error;
  }
};

const updateSkillVersion = async ({ filter, update }) => {
  try {
    return await SkillVersion.findOneAndUpdate(filter, { $set: update }, { new: true }).lean();
  } catch (error) {
    logger.error('[updateSkillVersion] Error updating version', error);
    throw error;
  }
};

const deleteSkill = async ({ filter }) => {
  try {
    const skill = await Skill.findOne(filter).lean();
    if (!skill) {
      return { deleted: false, skill: null };
    }

    await SkillVersion.deleteMany({ skillId: skill._id });
    await Skill.deleteOne({ _id: skill._id });
    return { deleted: true, skill };
  } catch (error) {
    logger.error('[deleteSkill] Error deleting skill', error);
    throw error;
  }
};

module.exports = {
  getSkills,
  getPublishedSkills,
  getSkillById,
  getSkillByIdentifier,
  createSkill,
  upsertSkill,
  updateSkill,
  updateSkills,
  createSkillVersion,
  getSkillVersionByDigest,
  getSkillVersionById,
  getSkillVersions,
  getSkillVersionsByIds,
  updateSkillVersion,
  deleteSkill,
};
