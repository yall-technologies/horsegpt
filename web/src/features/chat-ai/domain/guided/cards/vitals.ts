// Cards about vital signs and weight: the latest reading of each, and the change since the one before. No verdicts.
import { VITAL_KEYS, VITALS, type VitalKey } from "../../../../../../lib/vitals.ts";
import type { Card, Horse, Reading } from "../records.ts";
import { askedFor, during, on, unread, within } from "./format.ts";
import { about, horseHref, label, who, type Ctx } from "./scope.ts";

const TENTHS = 10;
const round = (n: number) => Math.round(n * TENTHS) / TENTHS;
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
  const found = VITAL_KEYS.flatMap((key) => {
    const r = rows.find((x) => x[key] != null);
    return r ? [`${VITALS[key].short} ${amount(key, r[key]!)} on ${on(r.date, ctx.today)}`] : [];
  });
  if (found.length) return `${name}'s latest readings${during(ctx.asked.period)}: ${found.join("; ")}.${note}`;
  return `No vital sign or weight numbers are on record for ${name}${during(ctx.asked.period)}.${note}`;
}

function change(ctx: Ctx, horse: Horse): string {
  const rows = readings(ctx, horse), name = label(ctx, horse);
  const lines = VITAL_KEYS.flatMap((key) => {
    const [now, then] = rows.filter((r) => r[key] != null);
    if (!now || !then) return [];
    const diff = round(now[key]! - then[key]!);
    const way = diff === 0 ? "no change" : `${diff > 0 ? "up" : "down"} ${Math.abs(diff)}`;
    return [`${VITALS[key].short} ${amount(key, now[key]!)} on ${on(now.date, ctx.today)}, before that ${amount(key, then[key]!)} on ${on(then.date, ctx.today)} (${way})`];
  });
  if (lines.length) return `${name}: ${lines.join("; ")}.`;
  if (ctx.records.vitals![horse.id]!.cut) return `I can't find two readings to compare for ${name} in the ones I read.`;
  return `There are not two readings of the same kind on record for ${name}${during(ctx.asked.period)}, so there is nothing to compare.${written(ctx, horse)}`;
}

export function vitalsCards(ctx: Ctx): Card[] {
  const vitals = ctx.records.vitals;
  if (!vitals || !ctx.horses.every((h) => vitals[h.id]) || (!ctx.named && ctx.horses.length > 1)) return [];
  const card = (id: string, words: string[], asks: string, line: (h: Horse) => string): Card => ({
    id: `vitals-${id}`, words, asks, about: about(ctx), href: horseHref(ctx, "/health"),
    text: ctx.horses.map((h) => (vitals[h.id]!.failed ? unread("vitals") : line(h))).join(" "),
  });
  const words = ["temperature", "temp", "pulse", "weight", "weigh", "weighs", "vitals", "breathing", "heart rate", "body score"];
  return [
    card("latest", [...words, "latest", "last", "what"], `What were the latest vitals and weight for ${who(ctx)}${askedFor(ctx.asked.period)}?`, (h) => latest(ctx, h)),
    card("change", [...words, "change", "changed", "gained", "lost", "since", "before", "gain", "loss"], `How have the weight and vitals of ${who(ctx)} changed since the reading before${askedFor(ctx.asked.period)}?`, (h) => change(ctx, h)),
  ];
}
