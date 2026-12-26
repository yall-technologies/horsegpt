// What a built-in riding list entry may hold. The Admin editor checks with this on the server before saving.
import type { RideList } from "./ride-lists.ts";

export const LIST_LABEL: Record<RideList, string> = {
  goal_type: "Kinds of goals", day_type: "Kinds of days", exercise: "Exercises", fitness_program: "Rider fitness programs",
  workout_group: "Workout groups", pattern: "Arena patterns", gait_band: "Gait speeds by type of horse", trail_word: "Trail report words",
  badge: "Badges", level: "Levels", drill: "Drills", session: "Timed sessions", plan_template: "Ready-made plans",
};
export const isRideList = (v: unknown): v is RideList => typeof v === "string" && Object.hasOwn(LIST_LABEL, v);
export const BADGE_MEASURES = {
  rides: "Rides logged", tracked: "Rides tracked with GPS", miles: "Miles tracked", days_in_row: "Days in a row", hours: "Hours",
  fitness: "Rider fitness sessions", goals_done: "Goals met", plans_done: "Plans finished", challenges: "Challenges joined",
} as const;
export const GOAL_APPS = { riding: "Riding", events: "Events", barn: "Barn", care: "Horse care", money: "Money", today: "Today" } as const;
export const GOAL_SUBJECTS = { horse: "A horse", rider: "The rider", barn: "The barn", business: "The business" } as const;
const DAY_KINDS = ["ride", "workout", "run", "pattern", "lesson", "trail", "rest", "fitness"];
const GAITS = ["stand", "walk", "trot", "canter", "gallop"];
export const LABEL_CHARS = 80;
export const DETAIL_CHARS = 15000;
export const POSITION_MAX = 100000;
const TOP_MPH = 60;
const MOST_MINUTES = 300;
const MOST_WEEKS = 52;
const LAST_WEEKDAY = 6;
const MOST_MARKS = 60;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown) => typeof v === "string" && v.trim().length > 0;
const isTexts = (v: unknown) => Array.isArray(v) && v.every(isText);
const isWhole = (v: unknown, min: number, max = Number.MAX_SAFE_INTEGER) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const maybe = (v: unknown, ok: (x: unknown) => boolean) => v === undefined || ok(v);
const rows = (v: unknown, ok: (x: Obj) => boolean) => Array.isArray(v) && v.length > 0 && v.every((x) => isObj(x) && ok(x));
const oneOf = (v: unknown, among: object | readonly string[]) => typeof v === "string" && (Array.isArray(among) ? among.includes(v) : Object.hasOwn(among, v));

type Check = { keys: string[]; problem: (d: Obj) => string | null };
const must = (ok: boolean, words: string) => (ok ? null : words);
const CHECKS: Record<RideList, Check> = {
  badge: { keys: ["measure", "at", "how"], problem: (d) => must(oneOf(d.measure, BADGE_MEASURES), "Pick what the badge counts.")
    ?? must(typeof d.at === "number" && d.at > 0, "The number to reach is above 0.") ?? must(isText(d.how), "Say how to earn it.") },
  level: { keys: ["at"], problem: (d) => must(isWhole(d.at, 0), "Points to reach is a whole number, 0 or more.") },
  gait_band: { keys: ["stand", "walk", "trot", "canter", "words"], problem: (d) => {
    const mph = [d.stand, d.walk, d.trot, d.canter];
    return must(mph.every((n, i) => typeof n === "number" && n > (i ? (mph[i - 1] as number) : 0) && n <= TOP_MPH),
      `Each top speed is a number of mph, faster than the one before it, up to ${TOP_MPH}.`) ?? must(maybe(d.words, isTexts), "Breed words are a list of words.");
  } },
  trail_word: { keys: ["warn"], problem: (d) => must(typeof d.warn === "boolean", "Say whether it is a warning.") },
  goal_type: { keys: ["app", "subject", "words"], problem: (d) => must(oneOf(d.app, GOAL_APPS), "Pick the part of HorseGPT it belongs to.")
    ?? must(maybe(d.subject, (s) => oneOf(s, GOAL_SUBJECTS)), "Pick who the goal is about.") ?? must(maybe(d.words, isTexts), "Matching words are a list of words.") },
  day_type: { keys: ["kind"], problem: (d) => must(oneOf(d.kind, DAY_KINDS), `"kind" must be one of: ${DAY_KINDS.join(", ")}.`) },
  exercise: { keys: ["code", "group", "minutes", "how", "video"], problem: (d) => must(maybe(d.code, (c) => typeof c === "string" && /^[a-z0-9-]{2,60}$/.test(c)), `"code" is small letters, numbers and dashes.`)
    ?? must(maybe(d.group, isText), `"group" is a word.`) ?? must(maybe(d.minutes, (m) => isWhole(m, 0, MOST_MINUTES)), `"minutes" is a whole number from 0 to ${MOST_MINUTES}.`)
    ?? must(maybe(d.how, isText), `"how" is text.`) ?? must(maybe(d.video, (v) => typeof v === "string" && v.startsWith("https://")), `"video" is a link that starts with https://`) },
  fitness_program: { keys: ["why", "sessions"], problem: (d) => must(maybe(d.why, isText), `"why" is text.`)
    ?? must(rows(d.sessions, (s) => isWhole(s.day, 0) && isText(s.title) && isWhole(s.minutes, 1, MOST_MINUTES) && isTexts(s.moves)),
      `"sessions" is a list, each with "day" (0 or more), "title", "minutes" and "moves" (a list of words).`) },
  workout_group: { keys: [], problem: () => null },
  pattern: { keys: ["marks", "note", "shape"], problem: (d) => must(isTexts(d.marks) && (d.marks as unknown[]).length > 0 && (d.marks as unknown[]).length <= MOST_MARKS, `"marks" is a list of marker names.`)
    ?? must(maybe(d.note, isText), `"note" is text.`)
    ?? must(maybe(d.shape, (s) => Array.isArray(s) && s.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n)))), `"shape" is a list of number pairs.`) },
  drill: { keys: ["match"], problem: (d) => must(maybe(d.match, isText), `"match" is a word.`) },
  session: { keys: ["steps", "about"], problem: (d) => must(maybe(d.about, isText), `"about" is text.`)
    ?? must(rows(d.steps, (s) => oneOf(s.gait, GAITS) && typeof s.minutes === "number" && s.minutes > 0 && s.minutes <= MOST_MINUTES),
      `"steps" is a list, each with "gait" (${GAITS.join(", ")}) and "minutes" above 0.`) },
  plan_template: { keys: ["subject", "weeks", "about", "items"], problem: (d) => must(d.subject === "horse" || d.subject === "rider", `"subject" is horse or rider.`)
    ?? must(isWhole(d.weeks, 1, MOST_WEEKS), `"weeks" is a whole number from 1 to ${MOST_WEEKS}.`) ?? must(maybe(d.about, isText), `"about" is text.`)
    ?? must(rows(d.items, (i) => isWhole(i.day, 0, LAST_WEEKDAY) && isText(i.exercise) && isWhole(i.minutes, 1, MOST_MINUTES)),
      `"items" is a list, each with "day" (0 to ${LAST_WEEKDAY}), "exercise" and "minutes".`) },
};

/** What is wrong with an entry's details, in plain words, or null when it can be saved. */
export function detailProblem(list: RideList, detail: unknown): string | null {
  if (!isObj(detail)) return "The details must be one object, inside { and }.";
  if (JSON.stringify(detail).length > DETAIL_CHARS) return "The details are too long.";
  const check = CHECKS[list];
  const extra = Object.keys(detail).find((k) => !check.keys.includes(k));
  if (extra !== undefined) return `"${extra}" isn't a field in this list.${check.keys.length ? ` The fields are: ${check.keys.join(", ")}.` : ""}`;
  return check.problem(detail);
}

export function entryProblem(label: string, position: string): string | null {
  if (!label.trim() || label.trim().length > LABEL_CHARS) return `Give it a name, ${LABEL_CHARS} letters at most.`;
  const n = Number(position);
  return position.trim() !== "" && isWhole(n, 0, POSITION_MAX) ? null : "Position is a whole number, 0 or more.";
}
