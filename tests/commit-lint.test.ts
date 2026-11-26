import { describe, expect, it } from 'vitest';
import { checkSubject } from '../scripts/commit-lint.ts';

describe('checkSubject', () => {
  it.each([
    'feat: support the search results page',
    'fix: keep the key field focused',
    'feat!: switch to a new settings format',
    'docs: update README',
    'chore: release 1.1.0',
    'ci: add release workflow',
  ])('accepts %s', (subject) => {
    expect(checkSubject(subject)).toBeNull();
  });

  it.each([
    'update README',
    'Feat: capitalised type',
    'feat:missing space',
    'feature: unknown type',
    'wip',
    'fix(options): scoped commit',
    'feat(api)!: scoped breaking change',
  ])('rejects %s', (subject) => {
    expect(checkSubject(subject)).not.toBeNull();
  });
});
