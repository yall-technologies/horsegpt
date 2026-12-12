// Runs the answer test.
//   node scripts/run-evals.ts --set sample --dry     machinery check, no AI, no cost
//   node scripts/run-evals.ts --set sample           sample questions with the model in your settings
//   node scripts/run-evals.ts --set real             the launch test; needs the data search settings
//   node scripts/run-evals.ts --grades <sheet.csv>   re-scores the latest run with a person's grades
import { mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { gatewayFromEnv } from '../packages/ai/src/index.ts';
import { answerQuestion, memoryRetriever, postgrestRetriever } from '../packages/answers/src/index.ts';
import type { ChatPort, Retriever } from '../packages/answers/src/index.ts';
import { applyGrades, buildScorecard, newLocks, parseQuestions, runEvals, scorecardMarkdown, toGradingCsv } from '../packages/evals/src/index.ts';
import type { EvalResult, Scorecard } from '../packages/evals/src/index.ts';
import { FIXTURE } from '../packages/answers/test/fixtures.ts';

const root = new URL('..', import.meta.url).pathname;
const resultsDir = join(root, 'evals/results');
const historyFile = join(resultsDir, 'history.jsonl');
const locksFile = join(root, 'evals/locks.json');

const { values } = parseArgs({ options: { set: { type: 'string', default: 'sample' }, dry: { type: 'boolean', default: false }, grades: { type: 'string' } } });

function readHistory(): Scorecard[] {
  if (!existsSync(historyFile)) return [];
  return readFileSync(historyFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Scorecard);
}
function readLocks(): string[] {
  return existsSync(locksFile) ? (JSON.parse(readFileSync(locksFile, 'utf8')) as string[]) : [];
}
function latestRun(label: string): string | undefined {
  if (!existsSync(resultsDir)) return undefined;
  return readdirSync(resultsDir).filter((d) => d.startsWith(`${label}-`)).sort().at(-1);
}

/** For --dry: a stand-in model that quotes the best piece of evidence. Checks the plumbing only. */
const dryAi: ChatPort = {
  async chat(_task, req) {
    const user = req.messages.at(-1)!.content;
    const m = user.match(/\[E1\][^\n]*\n([^\n]+)/);
    const text = m ? JSON.stringify({ answer: `${m[1]} [E1]`, citations: ['E1'], notInData: false }) : JSON.stringify({ answer: '', citations: [], notInData: true });
    return { text, inputTokens: 0, outputTokens: 0, provider: 'dry-run', model: 'quote-top-evidence', costUsd: 0, latencyMs: 0, fallbacks: 0 };
  },
};

function retrieverFor(set: string): Retriever {
  if (set === 'sample') return memoryRetriever(FIXTURE);
  const env = process.env;
  if (!env.HGPT_DATA_REST_URL || !env.HGPT_DATA_READ_KEY || !env.HGPT_DATA_VIEW) {
    throw new Error('The real test needs HGPT_DATA_REST_URL, HGPT_DATA_READ_KEY (a read-only key) and HGPT_DATA_VIEW in .env.local.');
  }
  return postgrestRetriever({ baseUrl: env.HGPT_DATA_REST_URL, apiKey: env.HGPT_DATA_READ_KEY, view: env.HGPT_DATA_VIEW, searchColumn: env.HGPT_DATA_FTS_COLUMN ?? 'fts' });
}

function save(label: string, stamp: string, results: EvalResult[], previous: EvalResult[] | undefined): Scorecard {
  const dir = join(resultsDir, `${label}-${stamp}`);
  mkdirSync(dir, { recursive: true });
  const locks = newLocks(previous, results, readLocks());
  const card = buildScorecard(results, label, new Date().toISOString(), { history: readHistory(), lockedIds: readLocks() });
  writeFileSync(join(dir, 'results.json'), JSON.stringify(results, null, 2));
  writeFileSync(join(dir, 'grading.csv'), toGradingCsv(results));
  writeFileSync(join(dir, 'scorecard.md'), scorecardMarkdown(card));
  appendFileSync(historyFile, JSON.stringify(card) + '\n');
  if (!label.endsWith('-dry')) writeFileSync(locksFile, JSON.stringify(locks, null, 2) + '\n');
  console.log(scorecardMarkdown(card));
  console.log(`Saved to evals/results/${label}-${stamp}/ (grading sheet: grading.csv)`);
  return card;
}

async function main(): Promise<number> {
  mkdirSync(resultsDir, { recursive: true });
  const set = values.set!;
  const label = `${set}${values.dry ? '-dry' : ''}`;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');

  if (values.grades) {
    const last = latestRun(label);
    if (!last) throw new Error(`No earlier ${label} run to grade`);
    const results = JSON.parse(readFileSync(join(resultsDir, last, 'results.json'), 'utf8')) as EvalResult[];
    const graded = applyGrades(results, readFileSync(values.grades, 'utf8'));
    return save(`${label}`, `${stamp}-graded`, graded, results).regressions.length ? 1 : 0;
  }

  const files = set === 'all' ? ['sample.jsonl', 'real.jsonl'] : [`${set}.jsonl`];
  const questions = files.flatMap((f) => parseQuestions(readFileSync(join(root, 'evals/questions', f), 'utf8')));
  if (questions.length === 0) {
    console.log(`No ${set} questions yet. Add them to evals/questions/${set}.jsonl.`);
    return 0;
  }
  const ai: ChatPort = values.dry ? dryAi : gatewayFromEnv();
  const retriever = retrieverFor(set === 'all' ? 'real' : set);
  const last = latestRun(label);
  const previous = last ? (JSON.parse(readFileSync(join(resultsDir, last, 'results.json'), 'utf8')) as EvalResult[]) : undefined;
  const results = await runEvals(questions, (q) => answerQuestion(q, { retriever, ai }));
  const card = save(label, stamp, results, previous);
  return card.regressions.length ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
