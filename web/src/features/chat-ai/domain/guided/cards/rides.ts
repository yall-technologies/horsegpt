// Cards about the ride log (the rides the member logged) and the ride goals.
import { KIND_LABEL } from "../../../../../../lib/ride-core.ts";
import { longDate, ymdIn } from "../../../../../../lib/care-dates.ts";
import { horsesIn } from "../pieces/index.ts";
import { covers, FIRST_DAY, type Card, type TrainingLog } from "../records.ts";
import { askedFor, during, listed, on, plural, unread, within } from "./format.ts";
import { about, label, type Ctx } from "./scope.ts";
import { found } from "./search.ts";

const HOUR = 60;
const NOT_RIDES = ["rest", "fitness"];
const ASKED_KIND: [RegExp, string, string][] = [
  [/\blessons?\b/i, "lesson", "lessons"], [/\btrail\b/i, "trail", "trail rides"], [/\b(?:runs?|timed)\b/i, "run", "timed runs"],
  [/\bpattern\b/i, "pattern", "pattern work"], [/\bfitness\b/i, "fitness", "rider fitness sessions"], [/\brest days?\b/i, "rest", "rest days"],
];

function counted(ctx: Ctx, rows: readonly TrainingLog[], kind: string | undefined): TrainingLog[] {
  return rows.filter((l) => l.on_date <= ctx.today && within(l.on_date, ctx.asked.period) && (kind ? l.kind === kind : !NOT_RIDES.includes(l.kind)));
}

/** `words`: ones the log itself uses ("roping"). Only entries that say one of them count then. */
export function rideCards(ctx: Ctx, words: readonly string[] = []): Card[] {
  const rides = ctx.records.rides, period = ctx.asked.period;
  if (!rides || (period ? !covers(rides, period.start, period.end) : rides.start !== FIRST_DAY)) return [];
  const [, kind, usual] = ASKED_KIND.find(([re]) => re.test(ctx.message)) ?? [null, undefined, "rides and sessions"];
  const ids = new Set(ctx.horses.map((h) => h.id)), plain = words.length ? `${usual} that mention "${words.join('" or "')}"` : usual;
  const every = (of: Ctx) => counted(of, rides.rows, kind).filter((l) => !words.length || words.some((w) => found(`${l.what ?? ""} ${l.notes ?? ""}`, w)));
  const theirs = (list: TrainingLog[]) => (ctx.named ? list.filter((l) => l.animal_id && ids.has(l.animal_id)) : list).sort((a, b) => b.on_date.localeCompare(a.on_date));
  const all = every(ctx), rows = theirs(all);
  const forWhom = ctx.named ? ` with ${about(ctx)}` : "", when = during(period);
  const card = (id: string, words: string[], asks: string, text: string): Card => ({
    id: `rides-${id}`, words: ["ride", "rode", "ridden", "lesson", "session", "workout", ...words], asks, about: about(ctx), href: "/ride",
    text: rides.failed ? unread("ride log") : text,
  });
  const name = (l: TrainingLog) => ctx.records.horses.rows.filter((h) => h.id === l.animal_id).map((h) => ` on ${label(ctx, h)}`)[0] ?? "";
  const loose = ctx.named ? all.filter((l) => !l.animal_id).length : 0;
  const extra = loose ? ` ${plural(loose, "logged entry", "logged entries")} in that time ${loose === 1 ? "has" : "have"} no horse marked.` : "";
  const other = period && rides.start === FIRST_DAY ? theirs(every({ ...ctx, asked: { ...ctx.asked, period: null } }))[0] : undefined;
  const nothing = rides.cut ? "Your ride log is too long for me to read all of it, so I can't say." : `No ${plain}${forWhom}${when} are in your ride log.${other ? ` The newest one at any other time is ${on(other.on_date, ctx.today)}.` : ""}${extra}`;
  const minutes = rows.reduce((sum, l) => sum + (l.minutes ?? 0), 0), untimed = rows.filter((l) => l.minutes == null).length;
  const hours = Math.floor(minutes / HOUR), over = minutes % HOUR;
  const long = hours ? ` (${plural(hours, "hour")}${over ? ` ${plural(over, "minute")}` : ""})` : "";
  const time = minutes ? ` for ${plural(minutes, "minute")}${long} in all` : "";
  const gap = untimed ? ` ${untimed === rows.length ? "No time was written on any of them." : `${untimed} of them have no time written.`}` : "";
  const newest = rows[0];
  return [
    card("last", ["last", "when", "latest", "did"], `When was my last of these ${plain}${forWhom}${askedFor(period)}?`,
      newest ? `The last entry in your ride log for ${plain}${forWhom}${when}: ${KIND_LABEL[newest.kind] ?? newest.kind}${ctx.named ? "" : name(newest)} on ${on(newest.on_date, ctx.today)}${newest.minutes ? `, ${plural(newest.minutes, "minute")}` : ""}.` : nothing),
    card("count", ["how many", "how often", "how long", "minutes", "hours", "times", "count", "total", "ride time"], `How many ${plain}${forWhom} did I log${askedFor(period)}, and how much time?`,
      rides.cut ? "Your ride log is too long for me to read all of it, so I can't add it up."
        : rows.length ? `Your ride log has ${plural(rows.length, "entry", "entries")} for ${plain}${forWhom}${when}${time}: ${listed(rows.map((l) => on(l.on_date, ctx.today)))}.${gap}${extra}` : nothing),
  ];
}

const MET = /\b(?:met|done|reach\w*|finish\w*|hit|knock\w*|accomplish\w*|made|make|complete\w*|achieve\w*|closed?)\b/i;

export function goalCards(ctx: Ctx, words: readonly string[] = []): Card[] {
  const goals = ctx.records.goals, period = ctx.asked.period;
  if (!goals) return [];
  const ids = new Set(ctx.horses.map((h) => h.id));
  const named = words.filter((w) => goals.rows.some((g) => found(g.title, w)));
  const mine = goals.rows.filter((g) => !named.length || named.some((w) => found(g.title, w))).filter((g) => !ctx.named || (g.animal_id && ids.has(g.animal_id)));
  const forWhom = `${named.length ? ` with the word "${named.join('" or "')}"` : ""}${ctx.named ? ` for ${about(ctx)}` : ""}`;
  // "Condition Biscuit" is about Biscuit, so another horse's rides are no part of it.
  const theirs = new Set(named.length ? mine.flatMap((g) => horsesIn(g.title, ctx.records.horses.rows).found.map((f) => f.horse.id)) : []);
  const rides = ctx.records.rides, logged = named.length && rides && !rides.failed && !rides.cut
    ? rides.rows.filter((l) => l.on_date <= ctx.today && (!theirs.size || theirs.has(l.animal_id ?? "")) && named.some((w) => found(`${l.what ?? ""} ${l.notes ?? ""}`, w))) : [];
  const days = logged.map((l) => `${on(l.on_date, ctx.today)}${ctx.records.horses.rows.filter((h) => h.id === l.animal_id).map((h) => `, ${label(ctx, h)}`)[0] ?? ""}`);
  const progress = days.length ? ` Your ride log has ${plural(days.length, "entry", "entries")} that say so too: ${listed(days)}.` : "";
  const card = (id: string, words: string[], asks: string, rows: string[], some: string, none: string): Card => ({
    id: `goals-${id}`, words: ["goal", "goals", ...words], asks, about: about(ctx), href: "/ride/goals",
    text: goals.failed ? unread("ride goals") : goals.cut ? "You have more ride goals than I can read at once. The goals page shows them."
      : rows.length ? `${some}${forWhom}: ${listed(rows)}.${progress}` : `${none}${forWhom} on your ride goals page.`,
  });
  const met = mine.filter((g) => g.done_at && within(ymdIn(g.done_at, ctx.tz), period));
  const out = [card("met", ["met", "done", "reached", "finished", "hit", "knocked out", "knocked", "accomplished", "made"], `Which of my goals are met${askedFor(period)}?`,
    met.map((g) => `"${g.title}", marked met ${on(ymdIn(g.done_at!, ctx.tz), ctx.today)}`), `Goals marked met${during(period)}`, `No goal is marked met${during(period)}`)];
  if (!period) out.push(card("open", ["open", "working on", "what are"], "Which goals am I still working on?",
    mine.filter((g) => !g.done_at).map((g) => `"${g.title}"${g.target ? `, target: ${g.target}` : ""}${g.ends_on ? ` (${g.ends_on < ctx.today ? "was due" : "by"} ${longDate(g.ends_on)})` : ""}`), "Open goals", "No goal is open"));
  // "Where are we at on the cutting goal" is about the open one unless it says met.
  return MET.test(ctx.message) || period ? out : out.reverse();
}
