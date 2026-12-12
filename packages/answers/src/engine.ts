import type { ChatRequest, ChatResult, Task } from '../../ai/src/index.ts';
import type { Retriever, ScoredEvidence } from './retrieval.ts';

/** The only part of the AI layer the answer engine needs, so tests can pass a stand-in. */
export interface ChatPort {
  chat(task: Task, request: ChatRequest): Promise<ChatResult>;
}

export type AnswerStatus = 'answered' | 'not_in_data' | 'unverified';

export interface Answer {
  status: AnswerStatus;
  /** What the person sees. */
  text: string;
  citations: { id: string; source: string; title: string; dataDate: string; url?: string }[];
  /** The newest date among the cited data, so people know how current the answer is. */
  dataThrough?: string;
  model?: string;
  costUsd: number;
  /** Why an answer was held back, for the admin dashboard. Never shown to customers. */
  problems: string[];
}

export const NOT_IN_DATA =
  "That isn't in our data yet, so I won't guess. Try naming the horse, rider, event or year, or ask about a different event.";
export const UNVERIFIED =
  "I found related data but couldn't check an answer against it, so I won't guess. Try asking more specifically.";

const SYSTEM = `You answer questions about horse competitions using ONLY the evidence given.
Rules:
- Use only facts in the evidence. If the evidence doesn't answer the question, set notInData to true.
- Every number you write must appear in the evidence you cite.
- Cite evidence by id, like [E2], right after the fact it supports.
- Be short and plain. No guessing, no outside knowledge.
Reply with JSON only: {"answer": string, "citations": string[], "notInData": boolean}`;

/** Pulls out every number in a piece of text. "1,234.50" and "1234.5" count as the same number. */
export function numbersIn(text: string): number[] {
  const cleaned = text.replace(/\[E\d+\]/g, ' ');
  return [...cleaned.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, ''))).filter((n) => Number.isFinite(n));
}

export interface CheckResult {
  ok: boolean;
  problems: string[];
}

/** The grounding check: citations must exist and every number must be in the cited evidence. */
export function checkAnswer(answer: string, citationIds: string[], evidence: ScoredEvidence[]): CheckResult {
  const problems: string[] = [];
  const byLabel = new Map(evidence.map((e, i) => [`E${i + 1}`, e]));
  const cited = citationIds.map((id) => byLabel.get(id)).filter((e): e is ScoredEvidence => !!e);
  if (citationIds.length === 0) problems.push('no citations');
  for (const id of citationIds) if (!byLabel.has(id)) problems.push(`cited ${id}, which doesn't exist`);
  const inlineIds = [...answer.matchAll(/\[(E\d+)\]/g)].map((m) => m[1]!);
  for (const id of inlineIds) if (!citationIds.includes(id)) problems.push(`answer text cites ${id} but the citation list doesn't`);
  const allowed = new Set(cited.flatMap((e) => numbersIn(`${e.title} ${e.text} ${e.dataDate}`)));
  for (const n of numbersIn(answer)) if (!allowed.has(n)) problems.push(`number ${n} isn't in the cited evidence`);
  if (!answer.trim()) problems.push('empty answer');
  return { ok: problems.length === 0, problems };
}

function parseReply(text: string): { answer: string; citations: string[]; notInData: boolean } | undefined {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try {
    const v = JSON.parse(text.slice(start, end + 1)) as { answer?: unknown; citations?: unknown; notInData?: unknown };
    if (typeof v.answer !== 'string' || !Array.isArray(v.citations)) return undefined;
    return { answer: v.answer, citations: v.citations.map(String), notInData: v.notInData === true };
  } catch {
    return undefined;
  }
}

export interface AnswerOptions {
  retriever: Retriever;
  ai: ChatPort;
  /** How many pieces of evidence to give the model. */
  k?: number;
  /** One more try with the problems listed, before giving up. */
  retries?: number;
}

export async function answerQuestion(question: string, opts: AnswerOptions): Promise<Answer> {
  const evidence = await opts.retriever.search(question, opts.k ?? 6);
  // The floor: with no evidence we never call a model, so there is nothing to make up.
  if (evidence.length === 0) return { status: 'not_in_data', text: NOT_IN_DATA, citations: [], costUsd: 0, problems: ['no matching data'] };

  const block = evidence
    .map((e, i) => `[E${i + 1}] ${e.title} (source: ${e.source}; data through ${e.dataDate})\n${e.text}`)
    .join('\n\n');
  const messages: ChatRequest['messages'] = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `Evidence:\n${block}\n\nQuestion: ${question}` },
  ];

  let cost = 0;
  let lastProblems: string[] = [];
  let model: string | undefined;
  const tries = 1 + (opts.retries ?? 1);
  for (let attempt = 0; attempt < tries; attempt++) {
    const out = await opts.ai.chat('answer', { messages, json: true, maxTokens: 600, temperature: 0 });
    cost += out.costUsd;
    model = `${out.provider}:${out.model}`;
    const parsed = parseReply(out.text);
    if (!parsed) {
      lastProblems = ['reply was not the JSON we asked for'];
    } else if (parsed.notInData) {
      return { status: 'not_in_data', text: NOT_IN_DATA, citations: [], model, costUsd: cost, problems: ['model said the evidence does not answer it'] };
    } else {
      const check = checkAnswer(parsed.answer, parsed.citations, evidence);
      if (check.ok) {
        const cited = parsed.citations.map((id) => evidence[Number(id.slice(1)) - 1]!);
        const dataThrough = cited.map((e) => e.dataDate).sort().at(-1);
        return {
          status: 'answered',
          text: parsed.answer,
          citations: cited.map((e) => ({ id: e.id, source: e.source, title: e.title, dataDate: e.dataDate, url: e.url })),
          dataThrough,
          model,
          costUsd: cost,
          problems: [],
        };
      }
      lastProblems = check.problems;
    }
    messages.push({ role: 'assistant', content: out.text });
    messages.push({ role: 'user', content: `That reply failed these checks: ${lastProblems.join('; ')}. Fix it using only the evidence, or set notInData to true.` });
  }
  return { status: 'unverified', text: UNVERIFIED, citations: [], model, costUsd: cost, problems: lastProblems };
}
