const fs = require('fs/promises');
const path = require('path');
const yaml = require('js-yaml');

const FRONTMATTER_BOUNDARY = '---';

/**
 * Parse SKILL.md content with YAML frontmatter and markdown body.
 * @param {string} content
 * @returns {{frontmatter: Record<string, unknown>, body: string}}
 */
function parseSkillContent(content) {
  const text = `${content ?? ''}`.trim();
  if (!text.startsWith(FRONTMATTER_BOUNDARY)) {
    throw new Error('SKILL.md must start with YAML frontmatter');
  }

  const parts = text.split(FRONTMATTER_BOUNDARY);
  if (parts.length < 3) {
    throw new Error('Invalid SKILL.md frontmatter block');
  }

  const frontmatterRaw = parts[1]?.trim() ?? '';
  const body = parts.slice(2).join(FRONTMATTER_BOUNDARY).trim();

  if (!body) {
    throw new Error('SKILL.md body is empty');
  }

  /** @type {Record<string, unknown>} */
  const frontmatter = (yaml.load(frontmatterRaw) ?? {});
  if (typeof frontmatter !== 'object' || Array.isArray(frontmatter)) {
    throw new Error('Invalid SKILL.md frontmatter');
  }

  return {
    frontmatter,
    body,
  };
}

/**
 * Parse SKILL.md from disk.
 * @param {string} filePath
 * @returns {Promise<{frontmatter: Record<string, unknown>, body: string}>}
 */
async function parseSkillFile(filePath) {
  const content = await fs.readFile(filePath, 'utf8');
  return parseSkillContent(content);
}

/**
 * Resolve skill metadata from parsed frontmatter and file path.
 * @param {object} params
 * @param {string} params.filePath
 * @param {Record<string, unknown>} params.frontmatter
 */
function resolveSkillMetadata({ filePath, frontmatter }) {
  const fileBase = path.basename(path.dirname(filePath)) || path.basename(filePath, '.md');
  const rawName = `${frontmatter.name ?? fileBase}`.trim();
  const name = rawName.length > 0 ? rawName : fileBase;
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  return {
    name,
    slug,
    description: typeof frontmatter.description === 'string' ? frontmatter.description : undefined,
  };
}

module.exports = {
  parseSkillContent,
  parseSkillFile,
  resolveSkillMetadata,
};
