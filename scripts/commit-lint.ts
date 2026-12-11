// Checks that every commit in a PR follows Conventional Commits, because
// release-please builds the version bump and CHANGELOG from these subjects.
// Usage: node scripts/commit-lint.ts <base-sha> <head-sha>
import { execFileSync } from 'node:child_process';

export const COMMIT_TYPES = [
  'feat', 'fix', 'perf', 'revert', 'deps',
  'docs', 'chore', 'refactor', 'test', 'ci', 'build', 'style',
] as const;

// Scopes such as "feat(options):" are not used in this project.
const PATTERN = new RegExp(`^(${COMMIT_TYPES.join('|')})!?: \\S.*$`);

/** Returns null when the subject is valid, otherwise a reason. */
export function checkSubject(subject: string): string | null {
  if (PATTERN.test(subject)) return null;
  return `expected "<type>: <description>" (no scope) with type one of ${COMMIT_TYPES.join(', ')}`;
}

export function getCommitSubjects(base: string, head: string, cwd = process.cwd()): string[] {
  return execFileSync(
    'git',
    ['log', '--no-merges', '--diff-filter=ACDMRTUXB', '--format=%s', `${base}..${head}`],
    { cwd, encoding: 'utf8' },
  )
    .split('\n')
    .filter(Boolean);
}

function main(): void {
  const [base, head] = process.argv.slice(2);
  if (!base || !head) {
    console.error('usage: node scripts/commit-lint.ts <base-sha> <head-sha>');
    process.exit(2);
  }
  const subjects = getCommitSubjects(base, head);

  const failures = subjects.flatMap((s) => {
    const reason = checkSubject(s);
    return reason ? [`  ✗ ${s}\n    ${reason}`] : [];
  });

  if (failures.length) {
    console.error(`${failures.length} of ${subjects.length} commit(s) do not follow Conventional Commits:\n${failures.join('\n')}`);
    console.error('\nRewrite them with `git rebase -i` before merging (rebase merge keeps every commit on main).');
    process.exit(1);
  }
  console.log(`All ${subjects.length} commit(s) follow Conventional Commits.`);
}

if (import.meta.main) main();
