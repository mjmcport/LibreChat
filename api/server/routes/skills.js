const express = require('express');
const { Permissions, PermissionTypes } = require('librechat-data-provider');
const { generateCheckAccess } = require('@librechat/api');
const { requireJwtAuth, checkAdmin } = require('~/server/middleware');
const { getRoleByName } = require('~/models/Role');
const { listSkills, syncSkills, listSyncRuns } = require('~/server/controllers/SkillsController');

const router = express.Router();

const checkSkillsAccess = generateCheckAccess({
  permissionType: PermissionTypes.SKILLS,
  permissions: [Permissions.USE],
  getRoleByName,
});

router.use(requireJwtAuth);
router.use(checkSkillsAccess);

router.get('/', listSkills);

router.post('/sync', checkAdmin, syncSkills);
router.get('/sync/runs', checkAdmin, listSyncRuns);

module.exports = router;
