const { detectSkillConflicts } = require('./conflicts');

describe('detectSkillConflicts', () => {
  it('returns no conflict for unique slugs', () => {
    const result = detectSkillConflicts([
      { skillId: 'a', slug: 'skill-a', source: 'org' },
      { skillId: 'b', slug: 'skill-b', source: 'user' },
    ]);

    expect(result.hasBlockingConflict).toBe(false);
    expect(result.findings).toEqual([]);
  });

  it('returns blocking conflict when locked org duplicates slug', () => {
    const result = detectSkillConflicts([
      { skillId: 'org-1', slug: 'security', source: 'org', locked: true },
      { skillId: 'org-2', slug: 'security', source: 'org', locked: true },
    ]);

    expect(result.hasBlockingConflict).toBe(true);
    expect(result.findings[0].code).toBe('locked-org-skill-conflict');
  });
});
