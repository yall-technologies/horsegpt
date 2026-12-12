/**
 * The council: several reviewers, each with one job, look at a piece of work until a round brings
 * nothing new. The chair then picks the fixes and one thing to delete or simplify.
 * Every seat can run on a different model. This is review, not legal or financial advice.
 */

export interface Seat {
  id: string;
  name: string;
  /** What this seat looks for. */
  lens: string;
}

export const SEATS: Seat[] = [
  { id: 'ceo', name: 'CEO', lens: 'Does this move HorseGPT toward paying customers? Is it the most important thing to build now?' },
  { id: 'coo', name: 'COO', lens: 'Can a small team run this every day? What breaks at 10x the users? What step is manual that should not be?' },
  { id: 'cfo', name: 'CFO', lens: 'What does it cost per user and per month? Where can money leak (AI spend, refunds, payouts)?' },
  { id: 'cto', name: 'CTO', lens: 'Is it correct, tested, secure and simple? Secrets, access rules, data loss, single points of failure.' },
  { id: 'counsel', name: 'Counsel view', lens: 'What needs a real lawyer? Referral pay, income claims, money transmission, privacy, data licenses. Flag only; never give legal advice.' },
  { id: 'customer', name: 'Customer (barrel racer)', lens: 'Would a busy barrel racer trust this answer and pay $30 a month for it? What would confuse or annoy them?' },
  { id: 'offer', name: 'Offer lens', lens: 'Is the value obvious in one sentence? Is the offer so good people feel silly saying no?' },
  { id: 'ops', name: 'Operations lens', lens: 'Who owns each step? Is there a simple written way to do it that anyone can follow and that gets shorter each loop?' },
  { id: 'first-principles', name: 'First-principles lens', lens: 'Question every requirement. Delete any part or step you can. Simplify, then speed up, then automate, in that order.' },
];

export const CHAIR: Seat = { id: 'chair', name: 'Chair', lens: 'Merge the findings. Keep only what changes the outcome. Pick fixes in order and name one thing to delete or simplify.' };

export type Severity = 'blocker' | 'major' | 'minor';

export interface Finding {
  seat: string;
  severity: Severity;
  title: string;
  detail: string;
  fix: string;
}

export interface ChairSummary {
  decision: 'go' | 'fix-first' | 'stop';
  fixes: string[];
  deleteOrSimplify: string;
  summary: string;
}

/** Sends one prompt to one seat's model and returns its raw text. */
export type AskSeat = (seat: Seat, system: string, user: string) => Promise<string>;

export interface CouncilResult {
  topic: string;
  rounds: number;
  findings: Finding[];
  chair: ChairSummary;
  failedSeats: string[];
}

function key(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function json<T>(text: string): T | undefined {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s < 0 || e <= s) return undefined;
  try {
    return JSON.parse(text.slice(s, e + 1)) as T;
  } catch {
    return undefined;
  }
}

const SEAT_RULES = `You are one seat on a review council for HorseGPT, an app that answers questions about horse competitions from real data.
Look only through your lens. Be concrete. Only report something that would change what gets built or shipped.
Do not repeat findings already listed. If you have nothing new, return an empty list.
Reply with JSON only: {"findings":[{"severity":"blocker|major|minor","title":"short","detail":"why it matters","fix":"what to do"}]}`;

const CHAIR_RULES = `You chair a review council. Read all findings and decide.
"go" means ship as is, "fix-first" means ship after the listed fixes, "stop" means do not build this.
List fixes in the order to do them. Name exactly one thing to delete or simplify.
Reply with JSON only: {"decision":"go|fix-first|stop","fixes":["..."],"deleteOrSimplify":"...","summary":"two plain sentences"}`;

export async function runCouncil(opts: { topic: string; material: string; ask: AskSeat; seats?: Seat[]; maxRounds?: number }): Promise<CouncilResult> {
  const seats = opts.seats ?? SEATS;
  const maxRounds = opts.maxRounds ?? 3;
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const failedSeats = new Set<string>();
  let rounds = 0;

  for (let round = 1; round <= maxRounds; round++) {
    rounds = round;
    const already = findings.length ? findings.map((f) => `- [${f.seat}] ${f.title}`).join('\n') : '(none yet)';
    const user = `Topic: ${opts.topic}\n\nMaterial:\n${opts.material}\n\nFindings so far:\n${already}`;
    const replies = await Promise.all(
      seats.map(async (seat) => {
        try {
          return { seat, text: await opts.ask(seat, `${SEAT_RULES}\nYour seat: ${seat.name}. Your lens: ${seat.lens}`, user) };
        } catch {
          failedSeats.add(seat.id);
          return { seat, text: '' };
        }
      }),
    );
    let added = 0;
    for (const { seat, text } of replies) {
      const parsed = json<{ findings?: Omit<Finding, 'seat'>[] }>(text);
      if (!parsed) {
        if (text) failedSeats.add(seat.id);
        continue;
      }
      for (const f of parsed.findings ?? []) {
        if (!f?.title) continue;
        const k = key(f.title);
        if (seen.has(k)) continue;
        seen.add(k);
        const severity: Severity = f.severity === 'blocker' || f.severity === 'major' ? f.severity : 'minor';
        findings.push({ seat: seat.id, severity, title: f.title, detail: f.detail ?? '', fix: f.fix ?? '' });
        added++;
      }
    }
    // Stop as soon as a round brings nothing new.
    if (added === 0) break;
  }

  const order: Record<Severity, number> = { blocker: 0, major: 1, minor: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);

  const chairText = await opts.ask(CHAIR, CHAIR_RULES, `Topic: ${opts.topic}\n\nFindings:\n${findings.map((f) => `- (${f.severity}) [${f.seat}] ${f.title}: ${f.detail} Fix: ${f.fix}`).join('\n') || '(none)'}`).catch(() => '');
  const parsed = json<ChairSummary>(chairText);
  const blockers = findings.filter((f) => f.severity === 'blocker');
  const chair: ChairSummary =
    parsed && ['go', 'fix-first', 'stop'].includes(parsed.decision)
      ? { decision: parsed.decision, fixes: parsed.fixes ?? [], deleteOrSimplify: parsed.deleteOrSimplify ?? '', summary: parsed.summary ?? '' }
      : {
          // If the chair's model fails, fall back to a safe rule: any blocker means fix first.
          decision: blockers.length ? 'fix-first' : 'go',
          fixes: findings.filter((f) => f.severity !== 'minor').map((f) => f.fix),
          deleteOrSimplify: '',
          summary: 'The chair could not be reached, so the decision follows the blocker rule.',
        };
  // A blocker can never be waved through, whatever the chair says.
  if (blockers.length && chair.decision === 'go') chair.decision = 'fix-first';

  return { topic: opts.topic, rounds, findings, chair, failedSeats: [...failedSeats] };
}

/** Writes the result as a decision record for docs/decisions. */
export function decisionRecord(r: CouncilResult, number: number, date: string): string {
  const pad = String(number).padStart(4, '0');
  return [
    `# ${pad}. ${r.topic}`,
    '',
    `Date: ${date}. Decided by: council review (${r.rounds} round${r.rounds === 1 ? '' : 's'}), pending Kinnon's sign-off.`,
    '',
    `## Decision: ${r.chair.decision}`,
    '',
    r.chair.summary,
    '',
    '## Fixes, in order',
    '',
    ...(r.chair.fixes.length ? r.chair.fixes.map((f, i) => `${i + 1}. ${f}`) : ['None.']),
    '',
    '## Delete or simplify',
    '',
    r.chair.deleteOrSimplify || 'Nothing named.',
    '',
    '## Findings',
    '',
    ...(r.findings.length ? r.findings.map((f) => `- **${f.severity}** (${f.seat}) ${f.title}: ${f.detail} Fix: ${f.fix}`) : ['None.']),
    ...(r.failedSeats.length ? ['', `Seats that did not answer: ${r.failedSeats.join(', ')}.`] : []),
    '',
  ].join('\n');
}
