const { parseSkillContent, resolveSkillMetadata } = require('./parser');

describe('Skills parser', () => {
  it('parses SKILL.md with frontmatter and body', () => {
    const parsed = parseSkillContent(`---\nname: test-skill\ndescription: test\n---\n# Instructions\nDo work.`);

    expect(parsed.frontmatter.name).toBe('test-skill');
    expect(parsed.frontmatter.description).toBe('test');
    expect(parsed.body).toContain('Instructions');
  });

  it('throws when frontmatter is missing', () => {
    expect(() => parseSkillContent('# Missing frontmatter')).toThrow(
      'SKILL.md must start with YAML frontmatter',
    );
  });

  it('throws when body is empty', () => {
    expect(() => parseSkillContent('---\nname: empty\n---\n')).toThrow('SKILL.md body is empty');
  });

  it('normalizes slug from frontmatter name', () => {
    const metadata = resolveSkillMetadata({
      filePath: '/tmp/security review/SKILL.md',
      frontmatter: { name: 'Security Reviewer V2!' },
    });

    expect(metadata.name).toBe('Security Reviewer V2!');
    expect(metadata.slug).toBe('security-reviewer-v2');
  });
});
