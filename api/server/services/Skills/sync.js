const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { logger } = require('@librechat/data-schemas');
const { parseSkillFile, resolveSkillMetadata } = require('./parser');
const { createSkillDigest } = require('./hash');
const { recordSyncAudit } = require('./audit');
const { runPolicyChecks } = require('./policy');
const { applyRepoPolicyOverrides } = require('./repoPolicy');
const {
  getSkills,
  upsertSkill,
  updateSkill,
  createSkillVersion,
  getSkillVersionByDigest,
} = require('~/models/Skill');

const execFileAsync = promisify(execFile);
const DYNAMIC_INJECTION_PATTERNS = [/(^|\n)\s*!`[^`]+`/m, /{{\s*(exec|shell|command|bash|powershell|curl)\b[^}]*}}/im];

async function runGit(args, { cwd, timeoutMs }) {
  try {
    const { stdout } = await execFileAsync('git', args, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024,
    });
    return stdout?.trim() ?? '';
  } catch (error) {
    const stderr = error?.stderr ? `${error.stderr}`.trim() : '';
    throw new Error(`git ${args.join(' ')} failed${stderr ? `: ${stderr}` : ''}`);
  }
}

async function findSkillFiles(repoPath) {
  /** @type {string[]} */
  const files = [];

  async function walk(currentPath) {
    const entries = await fs.readdir(currentPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentPath, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '.git' || entry.name === 'node_modules') {
          continue;
        }
        await walk(fullPath);
        continue;
      }
      if (entry.isFile() && entry.name.toLowerCase() === 'skill.md') {
        files.push(fullPath);
      }
    }
  }

  await walk(repoPath);
  return files;
}

async function getDirectorySizeBytes(directoryPath) {
  let total = 0;

  async function walk(currentPath) {
    const entries = await fs.readdir(currentPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === '.git') {
        continue;
      }

      const fullPath = path.join(currentPath, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const stat = await fs.stat(fullPath);
        total += stat.size;
      }
    }
  }

  await walk(directoryPath);
  return total;
}

function isLocalPath(repoUrl) {
  return typeof repoUrl === 'string' && (repoUrl.startsWith('/') || repoUrl.startsWith('.'));
}

function buildSkillId({ repositoryId, slug }) {
  return `${repositoryId}:${slug}`;
}

function getRepoCachePath({ repoId, repoUrl, branch }) {
  const safeRepoId = `${repoId ?? 'skills-repo'}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const key = crypto.createHash('sha1').update(`${repoUrl}:${branch}`).digest('hex').slice(0, 12);
  return path.join(os.tmpdir(), 'librechat-skill-sync', `${safeRepoId}-${key}`);
}

function assertNoDynamicInjection({ body, policy }) {
  if (policy?.allowDynamicInjection !== false) {
    return;
  }

  for (const pattern of DYNAMIC_INJECTION_PATTERNS) {
    if (pattern.test(body)) {
      throw new Error('Dynamic content injection directives are not allowed by policy');
    }
  }
}

function assertSkillLimits({ parsed, limits }) {
  const bodyLength = parsed.body?.length ?? 0;
  const maxChars = limits?.maxSkillBodyChars;

  if (typeof maxChars === 'number' && bodyLength > maxChars) {
    throw new Error(`Skill body exceeds maxSkillBodyChars (${maxChars})`);
  }
}

async function resolveLocalRepoPath({ repoUrl, timeoutMs }) {
  const repoPath = path.resolve(repoUrl);
  const stat = await fs.stat(repoPath);

  if (!stat.isDirectory()) {
    throw new Error('Repository path is not a directory');
  }

  let commit;
  try {
    commit = await runGit(['rev-parse', 'HEAD'], { cwd: repoPath, timeoutMs });
  } catch (error) {
    commit = undefined;
  }

  return { repoPath, commit, sourceType: 'local' };
}

async function resolveGitRepoPath({ repo, syncConfig }) {
  const timeoutMs = (syncConfig?.timeoutSeconds ?? 30) * 1000;
  if (isLocalPath(repo.url)) {
    return resolveLocalRepoPath({ repoUrl: repo.url, timeoutMs });
  }

  const branch = repo.branch ?? 'main';
  const checkoutPath = getRepoCachePath({
    repoId: repo.id,
    repoUrl: repo.url,
    branch,
  });

  await fs.mkdir(path.dirname(checkoutPath), { recursive: true });

  try {
    await fs.access(path.join(checkoutPath, '.git'));
    await runGit(['fetch', '--depth', '1', 'origin', branch], { cwd: checkoutPath, timeoutMs });
    await runGit(['checkout', '--force', 'FETCH_HEAD'], { cwd: checkoutPath, timeoutMs });
  } catch (error) {
    await fs.rm(checkoutPath, { recursive: true, force: true });
    await runGit(['clone', '--depth', '1', '--branch', branch, repo.url, checkoutPath], {
      timeoutMs,
    });
  }

  const commit = await runGit(['rev-parse', 'HEAD'], { cwd: checkoutPath, timeoutMs });
  return { repoPath: checkoutPath, commit, sourceType: 'git' };
}

/**
 * Sync skills from configured repositories.
 * @param {object} params
 * @param {import('@librechat/data-schemas').AppConfig} params.appConfig
 * @param {string} [params.actorId]
 * @param {'manual' | 'scheduled'} [params.mode='manual']
 */
async function syncSkillsFromConfig({ appConfig, actorId, mode = 'manual' }) {
  const startedAt = Date.now();
  const skillsConfig = applyRepoPolicyOverrides(appConfig?.config?.skills);
  if (!skillsConfig?.enabled) {
    return {
      processed: 0,
      createdVersions: 0,
      skipped: 0,
      errors: 0,
      repos: 0,
      reason: 'skills disabled',
    };
  }

  const repositories = skillsConfig.repositories ?? [];
  const reposToSync =
    mode === 'scheduled' ? repositories.filter((repo) => repo.autoSync !== false) : repositories;

  /** @type {{processed: number, createdVersions: number, skipped: number, errors: number, repos: number}} */
  const summary = {
    processed: 0,
    createdVersions: 0,
    skipped: 0,
    errors: 0,
    repos: reposToSync.length,
  };

  for (const repo of reposToSync) {
    const repoId = repo.id;

    let resolvedRepo;
    try {
      resolvedRepo = await resolveGitRepoPath({ repo, syncConfig: skillsConfig?.sync });
    } catch (error) {
      summary.errors += 1;
      recordSyncAudit({
        level: 'error',
        repoId,
        status: 'error',
        reason: `Failed to fetch repository: ${error.message}`,
      });
      continue;
    }

    const maxRepoSizeMB = skillsConfig?.sync?.maxRepoSizeMB;
    if (typeof maxRepoSizeMB === 'number') {
      try {
        const repoSizeBytes = await getDirectorySizeBytes(resolvedRepo.repoPath);
        if (repoSizeBytes > maxRepoSizeMB * 1024 * 1024) {
          summary.errors += 1;
          recordSyncAudit({
            level: 'error',
            repoId,
            status: 'error',
            reason: `Repository exceeded max size of ${maxRepoSizeMB} MB`,
          });
          continue;
        }
      } catch (error) {
        summary.errors += 1;
        recordSyncAudit({
          level: 'error',
          repoId,
          status: 'error',
          reason: `Failed to evaluate repository size: ${error.message}`,
        });
        continue;
      }
    }

    let skillFiles = [];
    try {
      skillFiles = await findSkillFiles(resolvedRepo.repoPath);
      if (skillFiles.length === 0) {
        recordSyncAudit({
          level: 'warn',
          repoId,
          status: 'skipped',
          reason: 'No SKILL.md files discovered',
        });
      }
    } catch (error) {
      summary.errors += 1;
      recordSyncAudit({
        level: 'error',
        repoId,
        status: 'error',
        reason: 'Failed to scan repository for SKILL.md files',
      });
      continue;
    }

    for (const filePath of skillFiles) {
      try {
        const parsed = await parseSkillFile(filePath);
        const metadata = resolveSkillMetadata({ filePath, frontmatter: parsed.frontmatter });
        const digest = createSkillDigest(parsed);
        const skillId = buildSkillId({ repositoryId: repoId, slug: metadata.slug });
        const relativePath = path.relative(resolvedRepo.repoPath, filePath);

        const skillDoc = await upsertSkill({
          skillId,
          update: {
            scope: repo.scope === 'global' ? 'global' : 'org',
            name: metadata.name,
            slug: metadata.slug,
            description: metadata.description,
            source: {
              type: 'git',
              repoUrl: repo.url,
              repoPath: relativePath,
              branch: repo.branch ?? 'main',
              commit: resolvedRepo.commit,
            },
            forkingAllowed: repo.forkingAllowed !== false,
            updatedBy: actorId,
          },
          setOnInsert: {
            state: 'candidate',
            createdBy: actorId,
          },
        });

        try {
          assertSkillLimits({ parsed, limits: skillsConfig?.limits });
          assertNoDynamicInjection({ body: parsed.body, policy: skillsConfig?.policy });

          const policyResult = runPolicyChecks({
            frontmatter: parsed.frontmatter,
            body: parsed.body,
            policy: skillsConfig?.policy,
            limits: skillsConfig?.limits,
          });

          if (!policyResult.pass) {
            const firstHighFinding = policyResult.findings.find((f) => f.severity === 'high');
            throw new Error(firstHighFinding?.message ?? 'Policy checks failed');
          }
        } catch (validationError) {
          await updateSkill({
            filter: { _id: skillDoc._id },
            update: {
              state: 'blocked',
              updatedBy: actorId,
            },
          });

          summary.errors += 1;
          recordSyncAudit({
            level: 'warn',
            repoId,
            status: 'blocked',
            skillId,
            reason: validationError.message,
          });
          continue;
        }

        const existingVersion = await getSkillVersionByDigest({
          skillId: skillDoc._id,
          digest,
        });

        if (!existingVersion) {
          const versionDoc = await createSkillVersion({
            skillId: skillDoc._id,
            version:
              typeof parsed.frontmatter.version === 'string' && parsed.frontmatter.version.trim().length > 0
                ? parsed.frontmatter.version.trim()
                : `sync-${new Date().toISOString()}`,
            digest,
            frontmatter: parsed.frontmatter,
            body: parsed.body,
            compatibility:
              typeof parsed.frontmatter.compatibility === 'object' && parsed.frontmatter.compatibility !== null
                ? parsed.frontmatter.compatibility
                : {},
            invocation: {
              userInvocable: parsed.frontmatter.userInvocable !== false,
              modelInvocable: parsed.frontmatter.modelInvocable !== false,
            },
            evaluation: {
              status: 'pending',
            },
          });

          await updateSkill({
            filter: { _id: skillDoc._id },
            update: {
              latestVersionId: versionDoc._id,
              state: 'evaluating',
              updatedBy: actorId,
            },
          });

          summary.createdVersions += 1;
          recordSyncAudit({
            level: 'info',
            repoId,
            status: 'created',
            skillId,
            digest,
          });
        } else {
          summary.skipped += 1;
          recordSyncAudit({
            level: 'info',
            repoId,
            status: 'noop',
            skillId,
            reason: 'No content changes',
          });
        }

        summary.processed += 1;
      } catch (error) {
        summary.errors += 1;
        logger.error('[SkillsSync] Failed processing skill file', { filePath, error });
        recordSyncAudit({
          level: 'error',
          repoId,
          status: 'error',
          reason: `Failed processing ${filePath}: ${error.message}`,
        });
      }
    }
  }

  recordSyncAudit({
    level: summary.errors > 0 ? 'warn' : 'info',
    status: 'completed',
    mode,
    summary,
    durationMs: Date.now() - startedAt,
  });

  return summary;
}

async function getSyncCandidates({ limit = 50 } = {}) {
  const docs = await getSkills({ state: { $in: ['candidate', 'evaluating', 'blocked'] } });
  return docs.slice(0, Math.max(1, limit));
}

module.exports = {
  syncSkillsFromConfig,
  getSyncCandidates,
};
