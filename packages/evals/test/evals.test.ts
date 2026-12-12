import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GATES, applyGrades, buildScorecard, newLocks, parseCsv, parseQuestions, runEvals, toGradingCsv } from '../src/index.ts';
import type { EvalResult } from '../src/index.ts';
import type { Answer } from '../../answers/src/index.ts';

const sample = parseQuestions(readFileSync(new URL('../../../evals/questions/sample.jsonl', import.meta.url), 'utf8'));

const good = (text: string): Answer => ({ status: 'answered', text, citations: [{ id: 'x', source: 's', title: 't', dataDate: '2025-01-01' }], costUsd: 0.001, problems: [] });
const none: Answer = { status: 'not_in_data', text: 'not in data', citations: [], costUsd: 0, problems: [] };

test('the sample question file parses and ids are unique', () => {
  assert.equal(sample.length, 8);
  assert.throws(() => parseQuestions('{"id":"a","question":"q","set":"sample","expect":{"status":"answered"}}\n{"id":"a","question":"q","set":"sample","expect":{"status":"answered"}}'), /twice/);
  assert.equal(parseQuestions(readFileSync(new URL('../../../evals/questions/real.jsonl', import.meta.url), 'utf8')).length, 0);
});

test('a wrong confident answer is flagged; holding back is not', async () => {
  const qs = parseQuestions(
    [
      '{"id":"a","set":"real","category":"lookup","question":"Q1","expect":{"status":"answered","mustInclude":["Alpha"]}}',
      '{"id":"b","set":"real","category":"lookup","question":"Q2","expect":{"status":"answered","mustInclude":["Bravo"]}}',
      '{"id":"c","set":"real","category":"trap","question":"Q3","expect":{"status":"not_in_data"}}',
    ].join('\n'),
  );
  const answers: Record<string, Answer> = { Q1: good('Alpha won'), Q2: good('Charlie won'), Q3: none };
  const r = await runEvals(qs, async (q) => answers[q]!);
  assert.deepEqual(r.map((x) => [x.autoPass, x.confidentlyWrong]), [[true, false], [false, true], [true, false]]);
});

test('a crash during a question becomes a failed result, not a stopped run', async () => {
  const r = await runEvals(sample.slice(0, 1), async () => {
    throw new Error('boom');
  });
  assert.equal(r[0]!.autoPass, false);
  assert.match(r[0]!.problems.join(), /crashed: boom/);
});

test('the grading sheet round-trips, and only grades with a grader name count', async () => {
  const r = await runEvals(sample.slice(0, 2), async () => good('Test Horse Alpha, "fast", 15.412'));
  const csv = toGradingCsv(r);
  const rows = parseCsv(csv);
  assert.equal(rows[1]![2], 'Test Horse Alpha, "fast", 15.412');
  rows[1]![5] = 'wrong';
  rows[1]![6] = 'Kinnon';
  rows[2]![5] = 'correct';
  const filled = rows.map((row) => row.map((c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
  const graded = applyGrades(r, filled);
  assert.equal(graded[0]!.humanGrade, 'wrong');
  assert.equal(graded[0]!.confidentlyWrong, true);
  assert.equal(graded[1]!.humanGrade, undefined, 'no grader name, so the grade is ignored');
});

function fake(id: string, ok: boolean, extra: Partial<EvalResult> = {}): EvalResult {
  return { id, question: id, set: 'real', status: 'answered', answer: '', sources: ['s'], autoPass: ok, confidentlyWrong: !ok, problems: [], costUsd: 0, ms: 10, ...extra };
}

test('launch gates need 100 real questions graded by a person', () => {
  const sampleOnly = buildScorecard([fake('a', true, { set: 'sample' })], 'answers', '2026-12-12');
  assert.equal(sampleOnly.launchReady, false);
  const hundred = Array.from({ length: 100 }, (_, i) => fake(`r${i}`, true, { humanGrade: 'correct', grader: 'Kinnon' }));
  const s = buildScorecard(hundred, 'answers', '2026-12-12');
  assert.equal(s.launchReady, true, JSON.stringify(s.gates));
  const threeWrong = hundred.map((r, i) => (i < 3 ? { ...r, humanGrade: 'wrong' as const, confidentlyWrong: true } : r));
  const s2 = buildScorecard(threeWrong, 'answers', '2026-12-12');
  assert.equal(s2.gates.find((g) => g.name === 'Confidently wrong')!.pass, false);
  assert.ok(GATES.maxConfidentlyWrongRate <= 0.02);
});

test('going backwards fails the run, and fixed questions become locks', () => {
  const before = [fake('a', false), fake('b', true), fake('c', true)];
  const after = [fake('a', true), fake('b', true), fake('c', true)];
  const locks = newLocks(before, after, []);
  assert.deepEqual(locks, ['a']);
  const best = buildScorecard(after, 'answers', 't1');
  const worse = buildScorecard([fake('a', false), fake('b', true), fake('c', false)], 'answers', 't2', { history: [best], lockedIds: locks });
  assert.ok(worse.regressions.some((r) => r.includes('accuracy fell')));
  assert.ok(worse.regressions.some((r) => r.includes('locked question a')));
  assert.equal(worse.gates.find((g) => g.name === 'No going backwards')!.pass, false);
});
