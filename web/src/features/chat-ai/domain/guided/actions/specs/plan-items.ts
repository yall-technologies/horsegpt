// "monday barrels 30 min, wed long trot 45": the days, exercises and minutes of a training plan.
import { datesIn, numbersIn, leftOver, taken, type Span } from "../../../../../../core/ai/guided/index.ts";
import type { Draft } from "../draft.ts";
import { replyNumber } from "../read-bits.ts";
import { FILLERS } from "../fillers.ts";

// The action says 1 = first day of the week. The plan screens start the week on Monday.
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const STEMS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY = /\b(?:mon(?:day)?|tue(?:s|sday)?|wed(?:s|nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)s?\b/;
export const START = /\b(?:start(?:s|ing)?|begin(?:s|ning)?)(?: on| from)?\b/;
const BETWEEN = /^(?:\s|,|&|\/|\+|\band\b)*$/;
const RANGE = /^\s*(?:-|to|thru|through)\s*$/;
const REST = /^(?:off|rest|rest day|day off)$/;
const UNSURE = /\b(?:no|not|or|maybe|if|unless|might|except|skip|instead|about|around|roughly|x|sets?|times|reps?)\b|\?/;
const EDGE = /^(?:[\s:;,.\-=>!]|(?:and|then|for|of|do|is|on)\b)+|(?:[\s:;,.\-=>!]|\b(?:and|then|for|of|on)\b)+$/gi;
const HOUR = 60, MOST_MINUTES = 300, EXERCISE_MOST = 120, MOST_ITEMS = 40, START_GAP = 2;
const EXAMPLE = `What should be done, and on which days? For example: "monday barrels 30 min, wednesday long trot 45 min".`;

export type PlanRow = { day: number; exercise: string; minutes: number };

/** The day words that name exercise days, not the day the plan starts. */
function dayWords(draft: Draft) {
  const starts = draft.used.filter((s) => new RegExp(`^${START.source}$`).test(draft.low.slice(s.from, s.to)));
  const startDays = datesIn(draft.message, draft.today, "future").filter((d) => starts.some((s) => d.from >= s.to && d.from - s.to <= START_GAP));
  return draft.find(DAY).filter((d) => !taken(d, startDays));
}

/** Days said together ("mon wed fri") share what follows them. */
function groups(draft: Draft) {
  const out: (Span & { days: number[] })[] = [];
  for (const hit of dayWords(draft)) {
    const day = STEMS.indexOf(hit.low.slice(0, STEMS[0]!.length)) + 1;
    const last = out[out.length - 1], gap = last ? draft.low.slice(last.to, hit.from) : "";
    if (last && RANGE.test(gap)) draft.ask("extra", "Name each day for the plan, such as monday, tuesday and wednesday.");
    if (last && BETWEEN.test(gap)) Object.assign(last, { to: hit.to, days: [...last.days, day] });
    else out.push({ from: hit.from, to: hit.to, days: [day] });
  }
  return out;
}

/** The exercise and minutes in the words after a day. */
function detail(draft: Draft, from: number, to: number, day: string, nth: number): { exercise: string; minutes: number } | null {
  const said = draft.message.slice(from, to).replace(EDGE, "");
  if (REST.test(said.toLowerCase())) return null;
  const hour = /\ban (?:hour|hr)$/i.exec(said);
  const found = hour ? [{ value: HOUR, unit: "minutes", from: hour.index, to: said.length }] : numbersIn(said);
  const one = found[0];
  if (found.length > 1) draft.ask("extra", `I see more than one number in "${said}". Say the plan again with one number of minutes for each exercise.`);
  if (one && one.unit !== "minutes" && !(one.unit === null && one.to === said.length && /^\d+$/.test(said.slice(one.from, one.to)))) draft.ask("extra", `I'm not sure what "${said}" means. Say the plan again with each exercise and its minutes.`);
  if (one && one.from > 0 && one.to < said.length) draft.ask("extra", `I'm not sure how to read "${said}". Put the minutes after the exercise.`);
  const exercise = (one ? `${said.slice(0, one.from)}${said.slice(one.to)}` : said).replace(EDGE, "");
  if (!leftOver(exercise, [], FILLERS).words.length) draft.ask("extra", `What is the exercise on ${day}? Say the plan again with it.`);
  if (UNSURE.test(exercise.toLowerCase()) || exercise.length > EXERCISE_MOST) draft.ask("extra", `I'm not sure about "${said}". Say the plan again with just each day, exercise and minutes.`);
  const field = `minutes_${day.toLowerCase()}_${nth}`;
  const reply = draft.reply(field);
  const minutes = reply && /^(?:an|one) (?:hour|hr)[.!]?$/.test(reply.low.trim()) ? HOUR : replyNumber(draft, field) ?? one?.value;
  if (minutes === undefined || !Number.isInteger(minutes) || minutes < 1 || minutes > MOST_MINUTES) return draft.ask(field, `How many minutes for ${exercise} on ${day}?`);
  return { exercise, minutes };
}

function read(draft: Draft): PlanRow[] {
  const found = groups(draft), rows: PlanRow[] = [];
  found.forEach((group, i) => {
    // The words for these days stop at the next days, at anything already read, or at a full stop.
    const stops = [found[i + 1]?.from, ...draft.used.map((s) => (s.from >= group.to ? s.from : undefined))].filter((n): n is number => n !== undefined);
    let end = Math.min(draft.message.length, ...stops);
    const stop = /[.!?](?:\s|$)|\n\s*\n/.exec(draft.message.slice(group.to, end));
    if (stop) end = group.to + stop.index;
    const item = detail(draft, group.to, end, DAYS[group.days[0]! - 1]!, i);
    draft.take({ from: group.from, to: end });
    if (item) rows.push(...group.days.map((day) => ({ day, ...item })));
  });
  return rows;
}

export function planItems(draft: Draft): PlanRow[] {
  if (draft.find(/\b(?:every ?day|daily|weekdays|weekends?)\b/).length) draft.ask("extra", "Name the days for the plan, such as monday, wednesday and friday.");
  const reply = draft.reply("items");
  let rows: PlanRow[];
  if (reply) {
    // The reply is read like the message, with the minutes replies still in hand.
    Object.assign(reply.answers, draft.answers);
    delete reply.answers.items;
    rows = read(reply);
    const rest = leftOver(reply.message, reply.used, FILLERS);
    if (rest.words.length || rest.numbers.length) rows = [];
  } else rows = read(draft);
  if (!rows.length) draft.ask("items", EXAMPLE);
  if (rows.length > MOST_ITEMS) draft.ask("extra", "That's more than 40 exercises a week. Say the plan again with fewer.");
  return rows.sort((a, b) => a.day - b.day);
}
