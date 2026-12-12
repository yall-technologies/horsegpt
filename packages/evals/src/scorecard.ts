import type { EvalResult } from './evals.ts';

/**
 * Launch gates from the Dec 12, 2026 improved plan. Numbers live here, in one place,
 * so a council stop point can tighten them over time. They only ever get stricter.
 */
export const GATES = {
  minRealQuestions: 100,
  minHumanGraded: 100,
  minCitedRate: 0.9,
  maxConfidentlyWrongRate: 0.02,
  minAccuracy: 0.85,
  /** A drop bigger than this against the best past run counts as going backwards. */
  maxAccuracyDrop: 0.02,
};

export interface Scorecard {
  at: string;
  label: string;
  total: number;
  realQuestions: number;
  humanGraded: number;
  answered: number;
  heldBack: number;
  accuracy: number;
  citedRate: number;
  confidentlyWrongRate: number;
  avgCostUsd: number;
  p95Ms: number;
  gates: { name: string; pass: boolean; detail: string }[];
  launchReady: boolean;
  regressions: string[];
}

function passed(r: EvalResult): boolean {
  if (r.humanGrade) return r.humanGrade === 'correct';
  return r.autoPass;
}

function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

export function buildScorecard(results: EvalResult[], label: string, at: string, opts: { history?: Scorecard[]; lockedIds?: string[] } = {}): Scorecard {
  const total = results.length;
  const answered = results.filter((r) => r.status === 'answered');
  const cited = answered.filter((r) => r.sources.length > 0);
  const accuracy = total ? results.filter(passed).length / total : 0;
  const citedRate = answered.length ? cited.length / answered.length : 1;
  const cw = total ? results.filter((r) => r.confidentlyWrong).length / total : 0;
  const ms = results.map((r) => r.ms).sort((a, b) => a - b);
  const p95Ms = ms.length ? ms[Math.min(ms.length - 1, Math.ceil(ms.length * 0.95) - 1)]! : 0;
  const realQuestions = results.filter((r) => r.set === 'real').length;
  const humanGraded = results.filter((r) => r.set === 'real' && r.humanGrade && r.grader).length;

  const regressions: string[] = [];
  const best = (opts.history ?? []).filter((h) => h.label === label).reduce<Scorecard | undefined>((b, h) => (!b || h.accuracy > b.accuracy ? h : b), undefined);
  if (best && accuracy < best.accuracy - GATES.maxAccuracyDrop) regressions.push(`accuracy fell from ${pct(best.accuracy)} to ${pct(accuracy)}`);
  if (best && cw > best.confidentlyWrongRate) regressions.push(`confidently-wrong rose from ${pct(best.confidentlyWrongRate)} to ${pct(cw)}`);
  // Locked questions once failed and were fixed. They must keep passing.
  for (const id of opts.lockedIds ?? []) {
    const r = results.find((x) => x.id === id);
    if (r && !passed(r)) regressions.push(`locked question ${id} fails again`);
  }

  const gates = [
    { name: 'Real questions', pass: realQuestions >= GATES.minRealQuestions, detail: `${realQuestions} of ${GATES.minRealQuestions}` },
    { name: 'Graded by a named person', pass: humanGraded >= GATES.minHumanGraded, detail: `${humanGraded} of ${GATES.minHumanGraded}` },
    { name: 'Answers with sources', pass: citedRate >= GATES.minCitedRate, detail: `${pct(citedRate)} (need ${pct(GATES.minCitedRate)})` },
    { name: 'Confidently wrong', pass: cw <= GATES.maxConfidentlyWrongRate, detail: `${pct(cw)} (max ${pct(GATES.maxConfidentlyWrongRate)})` },
    { name: 'Accuracy', pass: accuracy >= GATES.minAccuracy, detail: `${pct(accuracy)} (need ${pct(GATES.minAccuracy)})` },
    { name: 'No going backwards', pass: regressions.length === 0, detail: regressions.length ? regressions.join('; ') : 'none' },
  ];

  return {
    at,
    label,
    total,
    realQuestions,
    humanGraded,
    answered: answered.length,
    heldBack: total - answered.length,
    accuracy,
    citedRate,
    confidentlyWrongRate: cw,
    avgCostUsd: total ? results.reduce((s, r) => s + r.costUsd, 0) / total : 0,
    p95Ms,
    gates,
    launchReady: gates.every((g) => g.pass),
    regressions,
  };
}

export function scorecardMarkdown(s: Scorecard): string {
  const lines = [
    `# Scorecard: ${s.label}`,
    '',
    `Run at ${s.at}. ${s.launchReady ? '**Launch ready.**' : '**Not launch ready yet.**'}`,
    '',
    '| Check | Result | Pass |',
    '|---|---|---|',
    ...s.gates.map((g) => `| ${g.name} | ${g.detail} | ${g.pass ? 'yes' : 'no'} |`),
    '',
    `Questions: ${s.total}. Answered: ${s.answered}. Held back: ${s.heldBack}. Average AI cost per question: $${s.avgCostUsd.toFixed(4)}. Slowest 5%: ${s.p95Ms} ms.`,
    '',
  ];
  return lines.join('\n');
}

/** Questions that failed in an earlier run and pass now become locks, so the fix can't quietly break. */
export function newLocks(previous: EvalResult[] | undefined, current: EvalResult[], existing: string[]): string[] {
  if (!previous) return existing;
  const failedBefore = new Set(previous.filter((r) => !passed(r)).map((r) => r.id));
  const fixed = current.filter((r) => failedBefore.has(r.id) && passed(r)).map((r) => r.id);
  return [...new Set([...existing, ...fixed])].sort();
}
