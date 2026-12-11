import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkSubject, getCommitSubjects } from '../scripts/commit-lint.ts';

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

describe('getCommitSubjects', () => {
  it('ignores empty commits but includes commits with file changes', () => {
    const repository = mkdtempSync(join(tmpdir(), 'commit-lint-'));
    const git = (args: string[]) => execFileSync('git', args, { cwd: repository, stdio: 'ignore' });

    try {
      git(['init']);
      git(['config', 'user.name', 'Test']);
      git(['config', 'user.email', 'test@example.com']);
      writeFileSync(join(repository, 'file.txt'), 'base\n');
      git(['add', 'file.txt']);
      git(['commit', '-m', 'chore: base']);
      const base = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' }).trim();

      writeFileSync(join(repository, 'file.txt'), 'changed\n');
      git(['commit', '-am', 'fix: update file']);
      git(['commit', '--allow-empty', '-m', 'Initial plan']);
      const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' }).trim();

      expect(getCommitSubjects(base, head, repository)).toEqual(['fix: update file']);
    } finally {
      rmSync(repository, { recursive: true, force: true });
    }
  });
});
