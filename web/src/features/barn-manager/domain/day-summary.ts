import { hm } from "../../../../lib/barn-hours.ts";
import { addDays, isYmd } from "../../../../lib/care-dates.ts";
import { TIME_LABEL } from "../../../../lib/barn-shared.ts";
import { amount } from "./say.ts";

export type Tone = "ok" | "warn" | "plain";
export type DayLine = { key: string; title: string; words: string; tone: Tone; href: string };
export type DayReads = {
  feeds: { name: string; time: string; ticked: boolean }[];
  lists: { name: string; total: number; left: string[] }[];
  chores: { title: string; done: boolean; who: string[] }[];
  jobs: { horse: string; job: string; done: boolean }[];
  /** What somebody marked as wrong, on a checklist or a horse. */
  problems: { about: string; note: string; href: string }[];
  /** Null when the reader may not see the team's clock. */
  clock: { name: string; hours: number; open: boolean; away: boolean }[] | null;
  repairs: { reported: string[]; fixed: string[] };
  moves: { item: string; unit: string | null; change: number; why: string }[];
};

/** The reads behind chores and ticks reach back two weeks, so a day further back would look empty. */
const DAYS_BACK = 13;
export const dayLimits = (today: string) => ({ first: addDays(today, -DAYS_BACK), last: addDays(today, -1) });
/** The past day an address asks for. Anything odd or out of reach is yesterday. */
export function pickDay(asked: string | undefined, today: string) {
  const { first, last } = dayLimits(today);
  return isYmd(asked) && asked >= first && asked <= last ? asked : last;
}

const RECEIVED: ReadonlySet<string> = new Set(["bought", "harvest"]);
const all = (list: readonly string[]) => list.join(", ");
const once = (list: readonly string[]) => [...new Set(list)];
const line = (key: string, title: string, words: string, tone: Tone, href: string): DayLine => ({ key, title, words, tone, href });

function work({ feeds, lists, chores, jobs, problems }: DayReads): DayLine[] {
  const out: DayLine[] = [];
  if (feeds.length) {
    const missed = feeds.filter((f) => !f.ticked);
    const said = `${feeds.length - missed.length} of ${feeds.length} fed`;
    out.push(line("feed", "Feedings", missed.length ? `${said}. Not ticked: ${all(missed.map((f) => `${f.name} (${TIME_LABEL[f.time] ?? f.time})`))}` : said, missed.length ? "warn" : "ok", "/barn/feed"));
  }
  const unfinished = lists.filter((l) => l.left.length);
  const finished = lists.filter((l) => !l.left.length);
  if (unfinished.length) out.push(line("lists-left", "Checklists not finished", unfinished.map((l) => `${l.name}: ${l.left.length} of ${l.total} left (${all(l.left)})`).join(". "), "warn", "/barn/checklists"));
  if (finished.length) out.push(line("lists-done", "Checklists finished", all(finished.map((l) => l.name)), "ok", "/barn/checklists"));
  const open = chores.filter((c) => !c.done);
  const done = chores.filter((c) => c.done);
  if (open.length) out.push(line("chores-left", "Chores not done", all(open.map((c) => c.title)), "warn", "/barn/team?tab=chores"));
  if (done.length) out.push(line("chores-done", "Chores done", all(done.map((c) => (c.who.length ? `${c.title} (${all(once(c.who))})` : c.title))), "ok", "/barn/team?tab=chores"));
  if (jobs.length) {
    const missed = jobs.filter((j) => !j.done);
    out.push(missed.length ? line("jobs", "Horse jobs missed", all(missed.map((j) => `${j.horse}: ${j.job}`)), "warn", "/barn/horses") : line("jobs", "Horse jobs", `${jobs.length} of ${jobs.length} done`, "ok", "/barn/horses"));
  }
  if (problems.length) out.push(line("problems", "Something's wrong", problems.map((p) => (p.note ? `${p.about}: ${p.note}` : p.about)).join(". "), "warn", problems[0]!.href));
  return out;
}

function team(clock: DayReads["clock"]): DayLine[] {
  if (!clock) return [];
  const out: DayLine[] = [];
  const names = (list: typeof clock) => all(once(list.map((c) => c.name)));
  const open = clock.filter((c) => c.open);
  const away = clock.filter((c) => c.away);
  const closed = clock.filter((c) => !c.open);
  if (open.length) out.push(line("open", "Never clocked out", names(open), "warn", "/barn/team?tab=hours"));
  if (away.length) out.push(line("away", "Clocked in away or with no location", names(away), "warn", "/barn/team?tab=hours"));
  if (closed.length) {
    const each = new Map<string, number>();
    for (const c of closed) each.set(c.name, (each.get(c.name) ?? 0) + c.hours);
    out.push(line("hours", "Hours worked", `${hm(closed.reduce((n, c) => n + c.hours, 0))} in all. ${all([...each].map(([name, n]) => `${name} ${hm(n)}`))}`, "plain", "/barn/team?tab=hours"));
  }
  return out;
}

function things({ repairs, moves }: DayReads): DayLine[] {
  const out: DayLine[] = [];
  if (repairs.reported.length) out.push(line("broke", "Repairs reported", all(repairs.reported), "warn", "/barn/repairs"));
  if (repairs.fixed.length) out.push(line("fixed", "Repairs finished", all(repairs.fixed), "ok", "/barn/repairs"));
  const summed = (list: DayReads["moves"]) => {
    const by = new Map<string, { item: string; unit: string | null; n: number }>();
    for (const m of list) {
      const key = `${m.item}|${m.unit ?? ""}`;
      by.set(key, { item: m.item, unit: m.unit, n: (by.get(key)?.n ?? 0) + Math.abs(m.change) });
    }
    return all([...by.values()].map((s) => `${s.item}: ${amount(s.n)}${s.unit ? ` ${s.unit}` : ""}`));
  };
  const used = moves.filter((m) => m.why === "used");
  const got = moves.filter((m) => RECEIVED.has(m.why));
  if (used.length) out.push(line("used", "Stock used", summed(used), "plain", "/barn/stock"));
  if (got.length) out.push(line("got", "Stock received", summed(got), "plain", "/barn/stock"));
  return out;
}

const ORDER: Record<Tone, number> = { warn: 0, ok: 1, plain: 2 };
/** One past day in lines, what went wrong first. A thing the barn doesn't use gets no line. */
export const daySummary = (reads: DayReads): DayLine[] => [...work(reads), ...team(reads.clock), ...things(reads)].sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
