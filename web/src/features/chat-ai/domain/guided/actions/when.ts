// Days and clock times. A day that is not certain, or points the wrong way, becomes a question.
import { addDays, weekday, fmtDay } from "../../../../../../lib/care-dates.ts";
import { datesIn, badDates, unreadDates, periodsIn, timesIn, looseTimes, horsesIn, leftOver, overlaps, taken, type DateFound, type Lean, type Span } from "../pieces/index.ts";
import type { Draft } from "./draft.ts";
import { FILLERS } from "./fillers.ts";

const WEEK = 7;
// Words about time that no reader turns into a day.
const VAGUE = /\b(?:recently|earlier|lately|soon|later|a while (?:ago|back)|the other day|some ?time|a (?:few|couple)(?: of)? (?:days?|weeks?|months?)(?: ago| back)?|this weekend|last weekend|next weekend|(?:christmas|easter|thanksgiving|halloween|new year'?s?)(?: day| eve)?|end of (?:the )?(?:week|month|year)|(?:mid|early|late)[ -](?:january|february|march|april|may|june|july|august|september|october|november|december))\b/;

const NOT_DAY = /^\s*(?:or|-|to|of|time|one|place|goal|horse|run|ride)\b/;
const DOUBTED = /\b(?:about|around|or|maybe|like|before|after|roughly|not|say)\s+$/;

/** A stretch or a part of a day left standing when no day was read: "in the wk", "the other nite". */
const LEFT_TIME = /\b(?:nights?|weeks?|wks?|months?|years?|yrs?|ago|(?:last|this|past) mo)\b(?!-?\s?olds?\b)/;

/** Words that look like a time and were not read, outside the horses' names. */
function unreadTime(draft: Draft, days: readonly Span[], required = false) {
  const names = horsesIn(draft.message, draft.horses), kept = [...draft.used, ...days, ...names.found, ...names.unclear, ...timesIn(draft.message)];
  return looseTimes(draft.message).find((t) => !taken(t, kept)) ?? (days.length || required ? undefined : draft.find(LEFT_TIME).find((t) => !taken(t, kept)));
}

/** Days the member can tap when a day has to be asked for. */
function dayTaps(draft: Draft, lean: Lean): string[] {
  const way = lean === "past" ? -1 : 1;
  return ["Today", lean === "past" ? "Yesterday" : "Tomorrow", fmtDay(addDays(draft.today, way * DAYS_ON))];
}
const DAYS_ON = 2;

/** The other day the member might mean by a weekday. */
function otherReading(found: DateFound, said: string, today: string): string | null {
  if (!/day\b/.test(said) || /\b(?:today|yesterday)\b/.test(said)) return null;
  const same = weekday(found.day);
  const later = found.day > today ? addDays(found.day, WEEK) : addDays(found.day, -WEEK);
  return weekday(later) === same ? later : null;
}

function certain(draft: Draft, field: string, found: DateFound): string {
  const said = draft.slice(found);
  // "march 13" in small letters: "march" and "may" are plain words too, but not with a day after them.
  const monthly = /^(?:march|may) \d{1,2}(?:st|nd|rd|th)?$/.test(said.toLowerCase()) && !DOUBTED.test(draft.low.slice(0, found.from));
  // "The 20th" by itself is the nearest one the right way round. Two readings are still asked about.
  const numbered = /^(?:the )?\d{1,2}(?:st|nd|rd|th)$/.test(said.toLowerCase()) && !DOUBTED.test(draft.low.slice(0, found.from)) && !NOT_DAY.test(draft.low.slice(found.to));
  if (found.sure || monthly || numbered) return found.day;
  const other = otherReading(found, said.toLowerCase(), draft.today);
  const readings = other ? `${fmtDay(found.day)} or ${fmtDay(other)}` : `${fmtDay(found.day)}, or another day`;
  return draft.ask(field, `Which day do you mean by "${said}": ${readings}?`, [found.day, ...(other ? [other] : [])].map((day) => fmtDay(day)));
}

const rightWay = (draft: Draft, field: string, day: string, lean: Lean): string => {
  if (lean === "past" && day > draft.today) draft.ask(field, `${fmtDay(day)} hasn't happened yet. What day did it happen? For something coming up, ask me for a reminder.`);
  if (lean === "future" && day < draft.today) draft.ask(field, `${fmtDay(day)} has already passed. What day do you mean?`);
  return day;
};

/** The day in a reply to a question about the day: exactly one certain day and nothing else. */
function answered(draft: Draft, field: string, lean: Lean): string | null {
  const reply = draft.reply(field);
  if (!reply) return null;
  const found = datesIn(reply.message, reply.today, lean), one = found[0];
  if (!one || found.length > 1 || !one.sure) return null;
  const rest = leftOver(reply.message, found, FILLERS);
  return rest.words.length || rest.numbers.length ? null : one.day;
}

/** Claims every day and stretch of time said, so a reply can stand in for them. */
function claimWhen(draft: Draft, days: DateFound[]): void {
  draft.take(...days, ...periodsIn(draft.message, draft.today), ...unreadDates(draft.message, draft.today), ...badDates(draft.message, draft.today));
  draft.claimAll(new RegExp(VAGUE.source));
  const loose = unreadTime(draft, days);
  if (loose) draft.take(loose);
}

/** The one day the message gives, or undefined when it says nothing about when. */
export function dayIn(draft: Draft, lean: Lean, opts: { field?: string; required?: boolean; question?: string; anyWay?: boolean } = {}): string | undefined {
  const field = opts.field ?? "date", given = answered(draft, field, lean);
  const all = datesIn(draft.message, draft.today, lean).filter((d) => !taken(d, draft.used));
  if (given) {
    claimWhen(draft, all);
    return opts.anyWay ? given : rightWay(draft, field, given, lean);
  }
  const question = opts.question ?? "What day?";
  const taps = dayTaps(draft, lean);
  const bad = badDates(draft.message, draft.today, lean)[0];
  if (bad) draft.ask(field, `"${bad.raw}" isn't a real day. ${question}`, taps);
  const odd = unreadDates(draft.message, draft.today, lean).find((u) => !taken(u, draft.used)) ?? draft.find(VAGUE)[0];
  if (odd) draft.ask(field, `I can't tell which day "${draft.slice(odd)}" is. ${question}`, taps);
  const stretch = periodsIn(draft.message, draft.today).find((p) => !taken(p, draft.used) && !all.some((d) => overlaps(d, p)));
  if (stretch) draft.ask(field, `"${stretch.words}" is more than one day. ${question}`, taps);
  const loose = unreadTime(draft, all, opts.required);
  if (loose) draft.ask(field, `I can't tell which day "${draft.slice(loose)}" is. ${question}`, taps);
  if (new Set(all.map((d) => d.day)).size > 1) draft.ask(field, `I see more than one day. ${question}`, [...new Set(all.map((d) => fmtDay(d.day)))]);
  const one = all[0];
  if (!one) return opts.required ? draft.ask(field, question, taps) : undefined;
  draft.take(...all);
  const day = certain(draft, field, one);
  return opts.anyWay ? day : rightWay(draft, field, day, lean);
}

/** One certain clock time, or none. */
export function timeIn(draft: Draft): string | undefined {
  const reply = draft.reply("time");
  const said = reply ? timesIn(reply.message) : [];
  const all = timesIn(draft.message).filter((t) => !taken(t, draft.used));
  draft.take(...all);
  if (said.length === 1 && said[0]!.sure) return said[0]!.time;
  if (all.length > 1) draft.ask("time", "I see more than one time. What time should it be?");
  const one = all[0];
  if (one && !one.sure) draft.ask("time", `What time do you mean by "${draft.slice(one)}"? Say am or pm.`);
  return one?.time;
}
