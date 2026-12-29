// The sentences about one horse and one kind of care. Each one is true of what was read, or says it could not tell.
import { kindLabel } from "../../../../../../lib/care-kinds.ts";
import type { CalendarEntry, CareRecord, Horse } from "../records.ts";
import type { Topic } from "./words.ts";
import { during, listed, on, plural, unread, within } from "./format.ts";
import { label, type Ctx } from "./scope.ts";
import { dateCounts, namedVaccine, recordCounts, SPECS, vaccineNames } from "./topics.ts";

const NOTE_MOST = 160;
const short = (text: string) => (text.length > NOTE_MOST ? `${text.slice(0, NOTE_MOST)}...` : text);

export function noun(ctx: Ctx, topic: Topic): string {
  const named = namedVaccine(topic, ctx.message);
  return named.length ? `${vaccineNames(named).join(" and ")} vaccine` : SPECS[topic].noun;
}

/** Past records of this kind for one horse, newest first. */
export function recordsFor(ctx: Ctx, horse: Horse, topic: Topic): CareRecord[] {
  const vaccines = namedVaccine(topic, ctx.message);
  return (ctx.records.care?.rows ?? [])
    .filter((r) => r.animalId === horse.id && r.date <= ctx.today && within(r.date, ctx.asked.period) && recordCounts(r, topic, vaccines))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function datesFor(ctx: Ctx, horse: Horse, topic: Topic, status: CalendarEntry["status"]): CalendarEntry[] {
  const vaccines = namedVaccine(topic, ctx.message);
  return (ctx.records.calendar?.rows ?? [])
    .filter((e) => e.status === status && (!e.horseIds.length || e.horseIds.includes(horse.id)) && dateCounts(e, topic, vaccines))
    .sort((a, b) => a.on.localeCompare(b.on));
}

export function detail(r: CareRecord): string {
  const d = r.details;
  const said = [
    d.product ? `Product: ${d.product}.` : "", d.result ? `Result on file: ${d.result}.` : "", d.givenBy ? `By: ${d.givenBy}.` : "",
    d.findings ? `Notes: ${short(d.findings)}` : "", d.approx ? "The date is marked as approximate." : "",
  ].filter(Boolean).join(" ");
  return said ? ` ${said}` : "";
}

/** Asked for something the record does not hold: say so. */
function missing(ctx: Ctx, r: CareRecord): string {
  const d = r.details, asked = ctx.message;
  const out = [
    /\bwho\b/i.test(asked) && !d.givenBy ? "It does not say who did it." : "",
    /\b(?:say|said|find|found|notes?)\b/i.test(asked) && !d.findings && !d.result ? "No notes or result are written on it." : "",
    /\b(?:product|what (?:wormer|dewormer|shot|medicine)|which (?:wormer|dewormer|shot|medicine))\b/i.test(asked) && !d.product ? "No product is written on it." : "",
  ].filter(Boolean).join(" ");
  return out ? ` ${out}` : "";
}

/** What else the member should hear when a record of this kind is missing or may not be the whole story. */
function also(ctx: Ctx, horse: Horse, topic: Topic): string {
  const out: string[] = [], maybe = SPECS[topic].maybe, vaccines = namedVaccine(topic, ctx.message);
  const mine = (ctx.records.care?.rows ?? []).filter((r) => r.animalId === horse.id && r.date <= ctx.today && within(r.date, ctx.asked.period));
  const unsure = maybe ? mine.filter((r) => r.kind === maybe).sort((a, b) => b.date.localeCompare(a.date))[0] : undefined;
  if (unsure) out.push(`There is a ${kindLabel(unsure.kind).toLowerCase()} record on ${on(unsure.date, ctx.today)} that does not say what was done.`);
  if (vaccines.length) {
    const other = mine.filter((r) => r.kind === "vaccine" && !recordCounts(r, topic, vaccines)).length;
    if (other) out.push(`${plural(other, "other vaccine record")} may not say every shot given.`);
  }
  const done = datesFor(ctx, horse, topic, "done").filter((e) => e.on <= ctx.today && within(e.on, ctx.asked.period)).pop();
  const newest = recordsFor(ctx, horse, topic)[0];
  if (done && (!newest || done.on > newest.date)) out.push(`The calendar shows "${done.title}" marked done, dated ${on(done.on, ctx.today)}.`);
  return out.length ? ` ${out.join(" ")}` : "";
}

export function lastLine(ctx: Ctx, horse: Horse, topic: Topic): string {
  const care = ctx.records.care!, newest = recordsFor(ctx, horse, topic)[0], name = label(ctx, horse), what = noun(ctx, topic);
  const when = during(ctx.asked.period);
  if (newest) return `${name}'s last ${what} on record${when}: ${on(newest.date, ctx.today)}.${detail(newest)}${missing(ctx, newest)}${also(ctx, horse, topic)}`;
  if (care.cut) return `I found no ${what} for ${name}${when} in the newest records, but there are too many records for me to read them all.`;
  return `No ${what} is on record for ${name}${when}.${also(ctx, horse, topic)}`;
}

export function countLine(ctx: Ctx, horse: Horse, topic: Topic): string {
  if (ctx.records.care!.cut) return `There are too many care records for me to read at once, so I can't count them for ${label(ctx, horse)}.`;
  const rows = recordsFor(ctx, horse, topic), name = label(ctx, horse), when = during(ctx.asked.period);
  if (!rows.length) return `No ${noun(ctx, topic)} is on record for ${name}${when}.${also(ctx, horse, topic)}`;
  return `${name} has ${plural(rows.length, `${noun(ctx, topic)} entry`, `${noun(ctx, topic)} entries`)} on record${when}: ${listed(rows.map((r) => on(r.date, ctx.today)))}.${also(ctx, horse, topic)}`;
}

export function dueLine(ctx: Ctx, horse: Horse, topic: Topic): string {
  const calendar = ctx.records.calendar!, name = label(ctx, horse), what = noun(ctx, topic);
  if (calendar.failed) return unread("calendar");
  if (calendar.cut) return `There is too much on the calendar for me to read at once, so I can't say when ${name}'s next ${what} is.`;
  const period = ctx.asked.period, barnDate = (e: CalendarEntry) => (e.horseIds.length ? "" : " (whole barn)");
  if (period) {
    const inside = datesFor(ctx, horse, topic, "open").filter((e) => within(e.on, period));
    return inside.length ? `Open on the calendar for ${name}'s ${what}${during(period)}: ${listed(inside.map((e) => `"${e.title}"${barnDate(e)} on ${on(e.on, ctx.today)}`))}.`
      : `I see no open calendar date marked as ${what} for ${name}${during(period)}.`;
  }
  const open = datesFor(ctx, horse, topic, "open"), next = open.find((e) => e.on >= ctx.today), late = open.filter((e) => e.on < ctx.today);
  const ahead = next
    ? `Next on the calendar for ${name}'s ${what}: ${on(next.on, ctx.today)}, "${next.title}"${barnDate(next)}.`
    : `I see no open calendar date in the year ahead marked as ${what} for ${name}.`;
  const overdue = late.length ? ` Still open with a past date: ${listed(late.map((e) => `"${e.title}"${barnDate(e)} on ${on(e.on, ctx.today)}`))}.` : "";
  return ahead + overdue;
}

export function currentLine(ctx: Ctx, horse: Horse, topic: Topic): string {
  const rows = recordsFor(ctx, horse, topic);
  if (topic !== "vaccine" || rows.length < 2) return lastLine(ctx, horse, topic);
  const newest = new Map<string, CareRecord>();
  for (const r of rows) {
    const what = r.details.product || r.title || kindLabel(r.kind);
    if (!newest.has(what.toLowerCase())) newest.set(what.toLowerCase(), r);
  }
  const lines = [...newest.values()].map((r) => `${r.details.product || r.title || kindLabel(r.kind)}, ${on(r.date, ctx.today)}`);
  const older = ctx.records.care!.cut ? " There are too many care records for me to read them all, so this may not be every one." : "";
  return `${label(ctx, horse)}'s vaccine dates on record: ${listed(lines)}.${older}`;
}
