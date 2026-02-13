const express = require('express');
const { Permissions, PermissionTypes } = require('librechat-data-provider');
const { generateCheckAccess } = require('@librechat/api');
const { requireJwtAuth, checkAdmin } = require('~/server/middleware');
const { getRoleByName } = require('~/models/Role');
const { getAppConfig } = require('~/server/services/Config/app');
const {
  listSkills,
  getSkill,
  createUserSkill,
  updateUserSkill,
  deleteUserSkill,
  syncSkills,
  listSyncRuns,
  forkSkill,
  getSkillPreferences,
  updateSkillPreferences,
  invokeSkill,
  listSkillRepositories,
  updateSkillRepositoryForkPolicy,
} = require('~/server/controllers/SkillsController');
const {
  listReviewQueue,
  evaluateSkill,
  publishSkill,
  getSkillReviewEvidence,
} = require('~/server/controllers/SkillsReviewController');

const router = express.Router();

const checkSkillsAccess = generateCheckAccess({
  permissionType: PermissionTypes.SKILLS,
  permissions: [Permissions.USE],
  getRoleByName,
});
const checkSkillsFork = generateCheckAccess({
  permissionType: PermissionTypes.SKILLS,
  permissions: [Permissions.USE, Permissions.FORK],
  getRoleByName,
});
const checkSkillsCreate = generateCheckAccess({
  permissionType: PermissionTypes.SKILLS,
  permissions: [Permissions.USE, Permissions.CREATE],
  getRoleByName,
});
const checkSkillsReview = generateCheckAccess({
  permissionType: PermissionTypes.SKILLS,
  permissions: [Permissions.USE, Permissions.REVIEW],
  getRoleByName,
});
const checkSkillsPublish = generateCheckAccess({
  permissionType: PermissionTypes.SKILLS,
  permissions: [Permissions.USE, Permissions.PUBLISH],
  getRoleByName,
});

async function checkSkillsRollout(req, res, next) {
  try {
    const appConfig = await getAppConfig({ role: req.user?.role });
    const skillsConfig = appConfig?.config?.skills;
    if (!skillsConfig?.enabled) {
      return res.status(403).json({ error: 'Skills are disabled by configuration' });
    }

    const rollout = skillsConfig?.rollout;
    if (rollout?.enabled === false) {
      return res.status(403).json({ error: 'Skills rollout is disabled' });
    }

    if (Array.isArray(rollout?.roles) && rollout.roles.length > 0) {
      const allowed = rollout.roles.includes(req.user?.role);
      if (!allowed) {
        return res.status(403).json({ error: 'Skills not enabled for this role' });
      }
    }

    return next();
  } catch (error) {
    return res.status(500).json({ error: 'Failed to resolve skills rollout policy' });
  }
}

router.use(requireJwtAuth);
router.use(checkSkillsRollout);
router.use(checkSkillsAccess);

router.get('/', listSkills);
router.post('/', checkSkillsCreate, createUserSkill);
router.get('/preferences', getSkillPreferences);
router.put('/preferences', updateSkillPreferences);
router.post('/invoke', invokeSkill);
router.get('/repositories', checkAdmin, listSkillRepositories);
router.put('/repositories/:repoId/fork-policy', checkAdmin, updateSkillRepositoryForkPolicy);

router.post('/sync', checkAdmin, syncSkills);
router.get('/sync/runs', checkAdmin, listSyncRuns);
router.get('/review/queue', checkSkillsReview, listReviewQueue);

router.get('/:id', getSkill);
router.put('/:id', checkSkillsCreate, updateUserSkill);
router.delete('/:id', checkSkillsCreate, deleteUserSkill);
router.post('/:id/fork', checkSkillsFork, forkSkill);

router.get('/:id/review', checkSkillsReview, getSkillReviewEvidence);
router.post('/:id/evaluate', checkSkillsReview, evaluateSkill);
router.post('/:id/publish', checkSkillsPublish, publishSkill);

module.exports = router;
