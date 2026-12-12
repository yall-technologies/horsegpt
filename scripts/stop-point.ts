// A stop point: the pause after each step where the work gets checked before the next step starts.
//   node scripts/stop-point.ts "name of the step"
// 1. Runs every test. 2. Runs the answer test (dry, plus the real model if one is set).
// 3. Asks the council to review the change, if a council model is set.
// 4. Writes docs/stop-points/<date>-<name>.md with what passed, what didn't, and the lesson to keep.
// Exits with an error if anything failed, so the next step doesn't start on a broken base.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const name = process.argv.slice(2).join(' ').trim();
if (!name) {
  console.error('Usage: node scripts/stop-point.ts "name of the step"');
  process.exit(1);
}

function run(label: string, cmd: string, args: string[]): { label: string; ok: boolean; tail: string } {
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', env: process.env });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n');
  return { label, ok: r.status === 0, tail: out.slice(-15).join('\n') };
}

const steps = [
  run('Core tests', 'npm', ['run', '-s', 'test']),
  run('Database tests (throwaway local Postgres)', 'npm', ['run', '-s', 'test:db']),
  run('Answer test plumbing (dry run, no AI)', 'node', ['scripts/run-evals.ts', '--set', 'sample', '--dry']),
];
if (process.env.HGPT_MODEL_ANSWER) steps.push(run('Answer test with the real model (sample set)', 'node', ['scripts/run-evals.ts', '--set', 'sample']));

const diff = spawnSync('git', ['diff', '--stat', 'HEAD~1'], { cwd: root, encoding: 'utf8' }).stdout ?? '';
let council = 'Skipped: no council model is set (HGPT_MODEL_COUNCIL).';
if (process.env.HGPT_MODEL_COUNCIL) {
  const notes = join(root, 'var', `stop-point-material.md`);
  mkdirSync(join(root, 'var'), { recursive: true });
  writeFileSync(notes, `Step: ${name}\n\nFiles changed:\n${diff}\n\nCheck results:\n${steps.map((s) => `${s.label}: ${s.ok ? 'pass' : 'FAIL'}\n${s.tail}`).join('\n\n')}`);
  const c = run('Council review', 'node', ['scripts/council.ts', `Stop point: ${name}`, notes]);
  council = c.ok ? c.tail : `Council run failed:\n${c.tail}`;
}

const date = new Date().toISOString().slice(0, 10);
const allOk = steps.every((s) => s.ok);
const report = [
  `# Stop point: ${name}`,
  '',
  `Date: ${date}. Result: ${allOk ? 'all checks pass' : 'SOMETHING FAILED, fix before the next step'}.`,
  '',
  '## Checks',
  '',
  ...steps.flatMap((s) => [`### ${s.ok ? 'Pass' : 'FAIL'}: ${s.label}`, '', '```', s.tail, '```', '']),
  '## Files changed in the last commit',
  '',
  '```',
  diff.trim() || '(none)',
  '```',
  '',
  '## Council',
  '',
  council,
  '',
  '## Lesson to keep',
  '',
  'Write one line in docs/LESSONS.md: what went wrong or right, and the rule or test that stops it happening again.',
  'If a step in a how-to got skipped every time, delete it from the how-to. The how-to should get shorter each loop.',
  '',
].join('\n');

const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
mkdirSync(join(root, 'docs/stop-points'), { recursive: true });
const file = join(root, 'docs/stop-points', `${date}-${slug}.md`);
writeFileSync(file, report);
console.log(`${allOk ? 'All checks pass.' : 'Something failed.'} Report: ${file.replace(root, '')}`);
process.exit(allOk ? 0 : 1);
