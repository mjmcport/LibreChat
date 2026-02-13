const crypto = require('crypto');

/**
 * Creates a stable SHA-256 digest for normalized skill content.
 * @param {object} params
 * @param {object} [params.frontmatter]
 * @param {string} params.body
 * @returns {string}
 */
function createSkillDigest({ frontmatter = {}, body }) {
  const normalized = JSON.stringify({
    frontmatter,
    body: typeof body === 'string' ? body.trim() : '',
  });

  return crypto.createHash('sha256').update(normalized).digest('hex');
}

module.exports = {
  createSkillDigest,
};
