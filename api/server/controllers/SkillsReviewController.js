const { logger } = require('@librechat/data-schemas');
const { getAppConfig } = require('~/server/services/Config/app');
const {
  getSkills,
  getSkillByIdentifier,
  getSkillVersionById,
  getSkillVersions,
  updateSkill,
  updateSkillVersion,
} = require('~/models/Skill');
const { runRequiredEvaluators } = require('~/server/services/Skills/evaluators/runner');
const {
  recordEvaluationAudit,
  recordPublishAudit,
} = require('~/server/services/Skills/audit');

function getRepoPolicyForSkill({ appConfig, skill }) {
  const skillsConfig = appConfig?.config?.skills;
  const repositories = skillsConfig?.repositories ?? [];
  const repoId = typeof skill?.skillId === 'string' ? skill.skillId.split(':')[0] : undefined;

  const repoMatch = repositories.find(
    (repo) => repo.id === repoId || (repo.url && repo.url === skill?.source?.repoUrl),
  );

  return {
    requireApproval: repoMatch?.requireApproval !== false,
    failClosed: skillsConfig?.policy?.failClosed !== false,
    appPolicy: {
      policy: skillsConfig?.policy ?? {},
      limits: skillsConfig?.limits ?? {},
    },
  };
}

async function listReviewQueue(req, res) {
  try {
    const limit = Number.parseInt(`${req.query?.limit ?? ''}`, 10);
    const docs = await getSkills(
      {
        state: { $in: ['candidate', 'evaluating', 'approved', 'blocked'] },
      },
      '-__v',
    );

    const capped = docs.slice(0, Number.isFinite(limit) ? Math.max(1, Math.min(limit, 200)) : 100);
    return res.status(200).json({ skills: capped });
  } catch (error) {
    logger.error('[SkillsReviewController.listReviewQueue] Failed', error);
    return res.status(500).json({ error: 'Failed to list review queue' });
  }
}

async function evaluateSkill(req, res) {
  try {
    const skill = await getSkillByIdentifier(req.params.id);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    const appConfig = await getAppConfig({ role: req.user?.role });
    const repoPolicy = getRepoPolicyForSkill({ appConfig, skill });

    const versionId = req.body?.versionId ?? skill.latestVersionId;
    if (!versionId) {
      return res.status(400).json({ error: 'No skill version available for evaluation' });
    }

    const version = await getSkillVersionById({ versionId });
    if (!version) {
      return res.status(404).json({ error: 'Skill version not found' });
    }

    await updateSkill({
      filter: { _id: skill._id },
      update: {
        state: 'evaluating',
        updatedBy: req.user?.id,
      },
    });

    const evaluation = await runRequiredEvaluators({
      skillId: `${skill._id}`,
      versionId: `${version._id}`,
      frontmatter: version.frontmatter ?? {},
      body: version.body,
      appPolicy: repoPolicy.appPolicy,
    });

    const evaluationStatus = evaluation.status === 'pass' ? 'pass' : 'fail';

    const updatedVersion = await updateSkillVersion({
      filter: { _id: version._id },
      update: {
        evaluation: {
          status: evaluationStatus,
          score:
            evaluation.results.length > 0
              ? Number(
                  (
                    evaluation.results.reduce((acc, r) => acc + Number(r.score ?? 0), 0) /
                    evaluation.results.length
                  ).toFixed(2),
                )
              : 0,
          findings: evaluation.findings,
          evaluatorName: 'required-evaluators',
          evaluatorModel: evaluation.requiredEvaluators.join(','),
          runId: `review-${Date.now()}-${version._id}`,
          completedAt: new Date(),
          results: evaluation.results,
        },
      },
    });

    await updateSkill({
      filter: { _id: skill._id },
      update: {
        state: evaluation.status === 'pass' ? 'approved' : 'blocked',
        updatedBy: req.user?.id,
      },
    });

    recordEvaluationAudit({
      level: evaluation.status === 'pass' ? 'info' : 'warn',
      skillId: skill.skillId,
      versionId: `${version._id}`,
      status: evaluation.status,
      findings: evaluation.findings?.length ?? 0,
      reviewerId: req.user?.id,
    });

    return res.status(200).json({
      skillId: skill.skillId,
      versionId: version._id,
      evaluation: updatedVersion?.evaluation,
      status: evaluation.status,
      failClosed: repoPolicy.failClosed,
    });
  } catch (error) {
    logger.error('[SkillsReviewController.evaluateSkill] Failed', error);
    return res.status(500).json({ error: 'Failed to evaluate skill' });
  }
}

async function publishSkill(req, res) {
  try {
    const skill = await getSkillByIdentifier(req.params.id);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    const appConfig = await getAppConfig({ role: req.user?.role });
    const repoPolicy = getRepoPolicyForSkill({ appConfig, skill });

    const versionId = req.body?.versionId ?? skill.latestVersionId;
    if (!versionId) {
      return res.status(400).json({ error: 'No skill version available for publish' });
    }

    const version = await getSkillVersionById({ versionId });
    if (!version) {
      return res.status(404).json({ error: 'Skill version not found' });
    }

    const evaluationStatus = version?.evaluation?.status;
    const canPublish = evaluationStatus === 'pass';

    if (!canPublish && repoPolicy.failClosed) {
      await updateSkill({
        filter: { _id: skill._id },
        update: {
          state: 'blocked',
          updatedBy: req.user?.id,
        },
      });

      recordPublishAudit({
        level: 'warn',
        skillId: skill.skillId,
        versionId: `${version._id}`,
        status: 'blocked',
        reason: 'fail-closed-evaluation',
        reviewerId: req.user?.id,
      });

      return res.status(409).json({
        error: 'Cannot publish: required evaluations did not pass (fail-closed).',
        evaluationStatus: evaluationStatus ?? 'missing',
      });
    }

    const publishedAt = new Date();
    await updateSkillVersion({
      filter: { _id: version._id },
      update: {
        publishedAt,
      },
    });

    await updateSkill({
      filter: { _id: skill._id },
      update: {
        state: 'published',
        publishedVersionId: version._id,
        updatedBy: req.user?.id,
      },
    });

    recordPublishAudit({
      level: 'info',
      skillId: skill.skillId,
      versionId: `${version._id}`,
      status: 'published',
      reviewerId: req.user?.id,
      requireApproval: repoPolicy.requireApproval,
    });

    return res.status(200).json({
      skillId: skill.skillId,
      versionId: version._id,
      state: 'published',
      publishedAt,
      requireApproval: repoPolicy.requireApproval,
    });
  } catch (error) {
    logger.error('[SkillsReviewController.publishSkill] Failed', error);
    return res.status(500).json({ error: 'Failed to publish skill' });
  }
}

async function getSkillReviewEvidence(req, res) {
  try {
    const skill = await getSkillByIdentifier(req.params.id);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    const versions = await getSkillVersions({ skillId: skill._id }, 'version digest evaluation createdAt');
    return res.status(200).json({
      skillId: skill.skillId,
      versions,
    });
  } catch (error) {
    logger.error('[SkillsReviewController.getSkillReviewEvidence] Failed', error);
    return res.status(500).json({ error: 'Failed to fetch review evidence' });
  }
}

module.exports = {
  listReviewQueue,
  evaluateSkill,
  publishSkill,
  getSkillReviewEvidence,
};
