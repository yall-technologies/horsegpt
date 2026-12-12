import type { Answer } from '../../answers/src/index.ts';

/** One test question. Kept one per line in evals/questions/*.jsonl. */
export interface EvalQuestion {
  id: string;
  question: string;
  category: 'lookup' | 'stats' | 'pedigree' | 'earnings' | 'not_in_data' | 'trap';
  expect: {
    status: 'answered' | 'not_in_data';
    /** Words or numbers a right answer must contain. */
    mustInclude?: string[];
    /** Words or numbers that mean the answer is wrong. */
    mustNotInclude?: string[];
  };
  /** "sample" questions test the machinery. Only "real" questions, written from real data, count for launch. */
  set: 'sample' | 'real';
  /** Who wrote the question and from what source. */
  author?: string;
}

export type Grade = 'correct' | 'partial' | 'wrong';

export interface EvalResult {
  id: string;
  question: string;
  set: EvalQuestion['set'];
  status: Answer['status'];
  answer: string;
  sources: string[];
  autoPass: boolean;
  /** Answered with confidence but wrong. The worst kind of miss. */
  confidentlyWrong: boolean;
  problems: string[];
  costUsd: number;
  ms: number;
  /** Filled in from the human grading sheet. A person's grade beats the automatic check. */
  humanGrade?: Grade;
  grader?: string;
}

export function parseQuestions(jsonl: string): EvalQuestion[] {
  const out: EvalQuestion[] = [];
  const seen = new Set<string>();
  jsonl.split('\n').forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith('//')) return;
    let q: EvalQuestion;
    try {
      q = JSON.parse(line) as EvalQuestion;
    } catch {
      throw new Error(`Line ${i + 1} is not valid JSON`);
    }
    if (!q.id || !q.question || !q.expect?.status || !q.set) throw new Error(`Line ${i + 1} needs id, question, expect.status and set`);
    if (seen.has(q.id)) throw new Error(`Question id ${q.id} is used twice`);
    seen.add(q.id);
    out.push(q);
  });
  return out;
}

export function autoCheck(q: EvalQuestion, a: Answer): { pass: boolean; confidentlyWrong: boolean; problems: string[] } {
  const problems: string[] = [];
  const text = a.text.toLowerCase();
  if (a.status !== q.expect.status) problems.push(`expected ${q.expect.status}, got ${a.status}`);
  if (a.status === 'answered') {
    if (a.citations.length === 0) problems.push('answered without a source');
    for (const w of q.expect.mustInclude ?? []) if (!text.includes(w.toLowerCase())) problems.push(`missing "${w}"`);
    for (const w of q.expect.mustNotInclude ?? []) if (text.includes(w.toLowerCase())) problems.push(`contains "${w}"`);
  }
  // Holding back ("not in data" or "unverified") is a miss but never confidently wrong.
  const confidentlyWrong = a.status === 'answered' && problems.length > 0;
  return { pass: problems.length === 0, confidentlyWrong, problems };
}

export async function runEvals(questions: EvalQuestion[], ask: (q: string) => Promise<Answer>): Promise<EvalResult[]> {
  const results: EvalResult[] = [];
  for (const q of questions) {
    const started = Date.now();
    let a: Answer;
    try {
      a = await ask(q.question);
    } catch (err) {
      a = { status: 'unverified', text: '', citations: [], costUsd: 0, problems: [`crashed: ${(err as Error).message}`] };
    }
    const c = autoCheck(q, a);
    results.push({
      id: q.id,
      question: q.question,
      set: q.set,
      status: a.status,
      answer: a.text,
      sources: a.citations.map((s) => `${s.source}: ${s.title} (${s.dataDate})`),
      autoPass: c.pass,
      confidentlyWrong: c.confidentlyWrong,
      problems: [...c.problems, ...a.problems],
      costUsd: a.costUsd,
      ms: Date.now() - started,
    });
  }
  return results;
}

// ---------- Human grading sheet (opens in Numbers, Excel or Google Sheets) ----------

const CSV_HEADER = ['id', 'question', 'answer', 'sources', 'auto_pass', 'grade', 'grader', 'notes'];

function csvCell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toGradingCsv(results: EvalResult[]): string {
  const rows = results.map((r) => [r.id, r.question, r.answer, r.sources.join(' | '), r.autoPass ? 'yes' : 'no', '', '', ''].map(csvCell).join(','));
  return [CSV_HEADER.join(','), ...rows].join('\n') + '\n';
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** Reads the filled-in sheet. A grade only counts when the grader's name is filled in. */
export function applyGrades(results: EvalResult[], csv: string): EvalResult[] {
  const [header, ...rows] = parseCsv(csv);
  if (!header) return results;
  const col = (name: string) => header.indexOf(name);
  const grades = new Map<string, { grade: Grade; grader: string }>();
  for (const r of rows) {
    const grade = r[col('grade')]?.trim().toLowerCase();
    const grader = r[col('grader')]?.trim();
    if (grader && (grade === 'correct' || grade === 'partial' || grade === 'wrong')) grades.set(r[col('id')]!, { grade, grader });
  }
  return results.map((r) => {
    const g = grades.get(r.id);
    if (!g) return r;
    return { ...r, humanGrade: g.grade, grader: g.grader, confidentlyWrong: r.status === 'answered' && g.grade === 'wrong' };
  });
}
