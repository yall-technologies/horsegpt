// The programs FarmFund lists, and how a member's answers sit beside them. The agency decides; this only says what may fit.
export const KINDS = { loan: "Loan", cost_share: "Grant or cost share", disaster: "Disaster help", scholarship: "Scholarship" } as const;
export type ProgramKind = keyof typeof KINDS;
export const KIND_KEYS = Object.keys(KINDS) as ProgramKind[];
export const WHO = { anyone: "Anyone", youth: "Youth" } as const;
export type Who = keyof typeof WHO;
export const WHO_KEYS = Object.keys(WHO) as Who[];
export type Answer = "yes" | "no";
export type Answers = Record<string, Answer>;
export type Question = { key: string; ask: string; want: Answer; why: string };
export type Paper = { key: string; label: string; part?: string };
export type Program = {
  id: string; key: string; name: string; agency: string; kind: ProgramKind; who: Who; states: string[]; summary: string; pays: string | null; maxCents: number | null; link: string; sourceUrl: string; checkedOn: string | null;
  questions: Question[]; papers: Paper[]; dueWords: string | null; dueOn: string | null; dueMonth: number | null; dueDay: number | null; afterLoss: boolean; lossKinds: string[]; sort: number; active: boolean;
};

export type Fit = { state: "open" | "may" | "not"; left: number; against: Question[] };
/** What the answers so far say: something against it, something still to answer, or nothing against it. */
export function fitOf(questions: readonly Question[], answers: Answers): Fit {
  const against = questions.filter((q) => answers[q.key] && answers[q.key] !== q.want);
  const left = questions.filter((q) => !answers[q.key]).length;
  return { state: against.length ? "not" : left ? "open" : "may", left, against };
}

const two = (n: number) => String(n).padStart(2, "0");
/** A month and day in one year; the last day of February when the day isn't in that month. */
function dayIn(year: number, month: number, day: number): string {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${two(month)}-${two(Math.min(day, last))}`;
}
const YEAR = 4;
const yearOf = (ymd: string) => Number(ymd.slice(0, YEAR));
/** The program's next date, or null when it has none ahead or its date hangs on a loss. */
export function nextDue(p: Pick<Program, "dueOn" | "dueMonth" | "dueDay" | "afterLoss">, today: string): string | null {
  if (p.afterLoss) return null;
  if (p.dueOn && p.dueOn >= today) return p.dueOn;
  if (!p.dueMonth || !p.dueDay) return null;
  const now = dayIn(yearOf(today), p.dueMonth, p.dueDay);
  return now >= today ? now : dayIn(yearOf(today) + 1, p.dueMonth, p.dueDay);
}
/** The last day to report a loss to a disaster program: its month and day in the year after the loss. */
export const lossDue = (p: Pick<Program, "dueMonth" | "dueDay" | "afterLoss">, happened: string): string | null =>
  (p.afterLoss && p.dueMonth && p.dueDay ? dayIn(yearOf(happened) + 1, p.dueMonth, p.dueDay) : null);

export const isPast = (p: Pick<Program, "dueOn" | "dueMonth">, today: string) => Boolean(p.dueOn && !p.dueMonth && p.dueOn < today);
export const inState = (p: Pick<Program, "states">, state: string | null) => !state || p.states.length === 0 || p.states.includes(state);
const DAY_MS = 86_400_000;
/** Nobody has read the official page for longer than Admin allows. */
export const isStale = (p: Pick<Program, "checkedOn">, today: string, days: number) => !p.checkedOn || (Date.parse(today) - Date.parse(p.checkedOn)) / DAY_MS > days;
