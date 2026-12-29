// Cards about vital signs and weight: the latest reading of each, and the change since the one before. No verdicts.
import { VITAL_KEYS, VITALS, type VitalKey } from "../../../../../../lib/vitals.ts";
import type { Card, Horse, Reading } from "../records.ts";
import { askedFor, during, on, unread, within } from "./format.ts";
import { about, horseHref, label, who, type Ctx } from "./scope.ts";
import { grouped } from "./group.ts";

const TENTHS = 10;
const round = (n: number) => Math.round(n * TENTHS) / TENTHS;
/** The readings a message names. Named none = all of them. */
const NAMED: [RegExp, VitalKey[]][] = [
  [/\b(?:weight|weigh\w*|pounds|lbs|put on|drop\w*|gain\w*|lost|lose)\b/i, ["weight", "bcs"]], [/\bbody (?:score|condition)\b/i, ["bcs"]],
  [/\btemp\w*\b/i, ["temp"]], [/\b(?:pulse|heart rate)\b/i, ["pulse"]], [/\b(?:respiration|breathing)\b/i, ["resp"]],
];
const keysFor = (message: string): VitalKey[] => {
  const named = NAMED.filter(([re]) => re.test(message)).flatMap(([, keys]) => keys);
  return named.length ? VITAL_KEYS.filter((k) => named.includes(k)) : [...VITAL_KEYS];
};
const amount = (key: VitalKey, n: number) => `${round(n).toLocaleString("en-US")} ${VITALS[key].unit}`;

function readings(ctx: Ctx, horse: Horse): Reading[] {
  return (ctx.records.vitals?.[horse.id]?.rows ?? []).filter((r) => r.date <= ctx.today && within(r.date, ctx.asked.period))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** A weight or vitals entry written as words on the care page, which holds no number to compare. */
function written(ctx: Ctx, horse: Horse): string {
  const care = ctx.records.care;
  if (!care || care.failed) return " I could not check the weight notes on the care page.";
  const note = care.rows.filter((r) => r.animalId === horse.id && (r.kind === "weight" || r.kind === "vitals") && r.details.result && r.date <= ctx.today && within(r.date, ctx.asked.period))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return note ? ` A care page note on ${on(note.date, ctx.today)} says: ${note.details.result}.` : "";
}

function latest(ctx: Ctx, horse: Horse): string {
  const rows = readings(ctx, horse), name = label(ctx, horse), note = written(ctx, horse);
  const found = keysFor(ctx.message).flatMap((key) => {
    const r = rows.find((x) => x[key] != null);
    return r ? [`${VITALS[key].short} ${amount(key, r[key]!)} on ${on(r.date, ctx.today)}`] : [];
  });
  if (found.length) return `${name}'s latest readings${during(ctx.asked.period)}: ${found.join("; ")}.${note}`;
  const keys = keysFor(ctx.message);
  const what = keys.length === VITAL_KEYS.length ? "vital sign or weight" : keys.map((k) => VITALS[k].short.toLowerCase().replace(/^temp$/, "temperature")).join(" or ");
  return `No ${what} numbers are on record for ${name}${during(ctx.asked.period)}.${note}`;
}

/** Newest against the one before, or, for a stretch of days, against where it stood when the stretch began. */
function change(ctx: Ctx, horse: Horse): string {
  const period = ctx.asked.period, name = label(ctx, horse);
  const every = (ctx.records.vitals?.[horse.id]?.rows ?? []).filter((r) => r.date <= (period?.end ?? ctx.today) && r.date <= ctx.today)
    .sort((a, b) => b.date.localeCompare(a.date));
  const lines = keysFor(ctx.message).flatMap((key) => {
    const has = every.filter((r) => r[key] != null), now = has[0];
    const then = period ? has.find((r) => r.date <= period.start) ?? has.filter((r) => r.date >= period.start).pop() : has[1];
    if (!now || !then || now === then || (period && now.date < period.start)) return [];
    const diff = round(now[key]! - then[key]!);
    const way = diff === 0 ? "no change" : `${diff > 0 ? "up" : "down"} ${Math.abs(diff)}`;
    return [`${VITALS[key].short} ${amount(key, now[key]!)} on ${on(now.date, ctx.today)}, before that ${amount(key, then[key]!)} on ${on(then.date, ctx.today)} (${way})`];
  });
  if (lines.length) return `${name}: ${lines.join("; ")}.`;
  if (ctx.records.vitals![horse.id]!.cut) return `I can't find two readings to compare for ${name} in the ones I read.`;
  return `There are not two readings of the same kind on record for ${name}${during(period)}, so there is nothing to compare.${written(ctx, horse)}`;
}

export function vitalsCards(ctx: Ctx): Card[] {
  const vitals = ctx.records.vitals;
  if (!vitals || !ctx.horses.every((h) => vitals[h.id]) || (!ctx.named && ctx.horses.length > 1)) return [];
  const card = (id: string, words: string[], asks: string, line: (h: Horse) => string): Card => ({
    id: `vitals-${id}`, words, asks, about: about(ctx), href: horseHref(ctx, "/health"),
    text: grouped(ctx, (h) => (vitals[h.id]!.failed ? unread("vitals") : line(h))),
  });
  const words = ["temperature", "temp", "pulse", "weight", "weigh", "weighs", "vitals", "breathing", "heart rate", "body score"];
  return [
    card("latest", [...words, "latest", "last", "what"], `What were the latest vitals and weight for ${who(ctx)}${askedFor(ctx.asked.period)}?`, (h) => latest(ctx, h)),
    card("change", [...words, "change", "changed", "gaining", "losing", "any", "gained", "lost", "since", "before", "gain", "loss", "put on", "drop", "dropped"], `How have the weight and vitals of ${who(ctx)} changed since the reading before${askedFor(ctx.asked.period)}?`, (h) => change(ctx, h)),
  ];
}
