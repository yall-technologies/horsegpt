// The sentences about one horse and one kind of care. Each one is true of what was read, or says it could not tell.
import { kindLabel } from "../../../../../../lib/care-kinds.ts";
import { daysBetween, longDate } from "../../../../../../lib/care-dates.ts";
import type { CalendarEntry, CareRecord, Horse } from "../records.ts";
import type { Topic } from "./words.ts";
import { during, listed, on, plural, unread, within } from "./format.ts";
import { label, type Ctx } from "./scope.ts";
import { dateCounts, namedVaccine, narrowOf, says, recordCounts, SPECS, WIDER, vaccineNames } from "./topics.ts";

const NOTE_MOST = 160;
const ended = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
const short = (text: string) => (text.length > NOTE_MOST ? `${text.slice(0, NOTE_MOST)}...` : text);

export function noun(ctx: Ctx, topic: Topic): string {
  const named = namedVaccine(topic, ctx.message), narrow = narrowOf(topic, ctx.message);
  if (narrow.length) return `${narrow.map(([, name]) => name).join(" and ")} ${SPECS[topic].noun}`;
  return named.length ? `${vaccineNames(named).join(" and ")} vaccine` : SPECS[topic].noun;
}

/** Past records of this kind for one horse, newest first. */
export function recordsFor(ctx: Ctx, horse: Horse, topic: Topic): CareRecord[] {
  const vaccines = namedVaccine(topic, ctx.message);
  return (ctx.records.care?.rows ?? [])
    .filter((r) => r.animalId === horse.id && r.date <= ctx.today && within(r.date, ctx.asked.period) && recordCounts(r, topic, vaccines)
      && says(narrowOf(topic, ctx.message), `${r.title} ${r.details.product ?? ""} ${r.details.findings ?? ""}`))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function datesFor(ctx: Ctx, horse: Horse, topic: Topic, status: CalendarEntry["status"]): CalendarEntry[] {
  const vaccines = namedVaccine(topic, ctx.message);
  return (ctx.records.calendar?.rows ?? [])
    .filter((e) => e.status === status && (!e.horseIds.length || e.horseIds.includes(horse.id)) && dateCounts(e, topic, vaccines) && says(narrowOf(topic, ctx.message), e.title))
    .sort((a, b) => a.on.localeCompare(b.on));
}

/** Open dates of this kind. With none, the wider kind's (any farrier date), and what to call them. */
function openDates(ctx: Ctx, horse: Horse, topic: Topic, fits: (e: CalendarEntry) => boolean): { rows: CalendarEntry[]; wide: string | null } {
  const rows = datesFor(ctx, horse, topic, "open").filter(fits), other = WIDER[topic];
  if (rows.length || !other) return { rows, wide: null };
  const near = datesFor(ctx, horse, other, "open").filter(fits);
  return { rows: near, wide: near.length ? SPECS[other].noun : null };
}

export function detail(r: CareRecord): string {
  const d = r.details;
  const said = [
    d.product ? `Product: ${d.product}.` : "", d.result ? `Result on file: ${d.result}.` : "", d.givenBy ? `By: ${d.givenBy}.` : "",
    d.findings ? `Notes: ${ended(short(d.findings))}` : "", d.approx ? "The date is marked as approximate." : "",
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

/** "last medication record on record" reads badly; a noun that already says record stands alone. */
const onRecord = (what: string) => (/(?:record|note)$/.test(what) ? what : `${what} on record`);

const noneOn = (what: string, name: string, when: string) =>
  (/(?:record|note)$/.test(what) ? `There is no ${what} for ${name}${when}.` : `No ${what} is on record for ${name}${when}.`);

/** Nothing marked as this, but the wider kind (any farrier visit) has a record: that is said, never "none". */
function wider(ctx: Ctx, horse: Horse, topic: Topic): string | null {
  const wide = WIDER[topic], row = wide && recordsFor(ctx, horse, wide)[0];
  if (!row) return null;
  return `I see no record marked as ${noun(ctx, topic)} for ${label(ctx, horse)}${during(ctx.asked.period)}. The newest ${SPECS[wide].noun} on record is ${on(row.date, ctx.today)}, saved as "${row.title || kindLabel(row.kind)}".${detail(row)}`;
}

/** Dates of this kind still open with a past day: the day and how long past. No verdict beyond the calendar's. */
function past(ctx: Ctx, horse: Horse, topic: Topic): string {
  const calendar = ctx.records.calendar;
  if (!calendar || calendar.failed || calendar.cut) return "";
  const late = openDates(ctx, horse, topic, (e) => e.on < ctx.today).rows;
  return late.length ? ` Past due and still open on the calendar: ${listed(late.map((e) => {
    const days = daysBetween(e.on, ctx.today);
    return `"${e.title}" due ${longDate(e.on)}, ${plural(days, "day")} past`;
  }))}.` : "";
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
  const late = ctx.asked.period ? "" : past(ctx, horse, topic);
  if (newest) return `${name}'s last ${onRecord(what)}${when}: ${on(newest.date, ctx.today)}.${detail(newest)}${missing(ctx, newest)}${also(ctx, horse, topic)}${late}`;
  const near = wider(ctx, horse, topic);
  if (near) return `${near}${late}`;
  if (care.cut) return `I found no ${what} for ${name}${when} in the newest records, but there are too many records for me to read them all.`;
  return `${noneOn(what, name, when)}${outside(ctx, horse, topic)}${also(ctx, horse, topic)}${late}`;
}

/** Nothing in the days asked about: the newest one at any other time, so "none" is never the whole story. */
function outside(ctx: Ctx, horse: Horse, topic: Topic): string {
  if (!ctx.asked.period) return "";
  const other = recordsFor({ ...ctx, asked: { ...ctx.asked, period: null } }, horse, topic)[0];
  return other ? ` The newest one at any other time is ${on(other.date, ctx.today)}.` : "";
}

/** Each entry with what was used, for "what shots did they get". */
export function whatLine(ctx: Ctx, horse: Horse, topic: Topic): string {
  const rows = recordsFor(ctx, horse, topic), name = label(ctx, horse), what = noun(ctx, topic), when = during(ctx.asked.period);
  if (ctx.records.care!.cut || !rows.length) return lastLine(ctx, horse, topic);
  const lines = rows.map((r) => `${r.details.product || r.title || kindLabel(r.kind)} on ${on(r.date, ctx.today)}${r.details.givenBy ? ` by ${r.details.givenBy}` : ""}${r.details.findings ? ` (notes: ${short(r.details.findings)})` : ""}`);
  return `${name}'s ${what} entries${when}: ${listed(lines)}.${also(ctx, horse, topic)}`;
}

export function countLine(ctx: Ctx, horse: Horse, topic: Topic): string {
  if (ctx.records.care!.cut) return `There are too many care records for me to read at once, so I can't count them for ${label(ctx, horse)}.`;
  const rows = recordsFor(ctx, horse, topic), name = label(ctx, horse), when = during(ctx.asked.period);
  const near = rows.length ? null : wider(ctx, horse, topic);
  if (near) return near;
  if (!rows.length) return `${noneOn(noun(ctx, topic), name, when)}${outside(ctx, horse, topic)}${also(ctx, horse, topic)}`;
  return `${name} has ${plural(rows.length, `${noun(ctx, topic)} entry`, `${noun(ctx, topic)} entries`)} on record${when}: ${listed(rows.map((r) => on(r.date, ctx.today)))}.${also(ctx, horse, topic)}`;
}

export function dueLine(ctx: Ctx, horse: Horse, topic: Topic): string {
  const calendar = ctx.records.calendar!, name = label(ctx, horse), what = noun(ctx, topic);
  if (calendar.failed) return unread("calendar");
  if (calendar.cut) return `There is too much on the calendar for me to read at once, so I can't say when ${name}'s next ${what} is.`;
  const period = ctx.asked.period, barnDate = (e: CalendarEntry) => (e.horseIds.length ? "" : " (whole barn)");
  if (period) {
    const { rows: inside, wide } = openDates(ctx, horse, topic, (e) => within(e.on, period));
    const none = wide ? `I see no open calendar date marked as ${what} for ${name}${during(period)}. ` : "";
    return inside.length ? `${none}Open on the calendar for ${name}'s ${wide ?? what}${during(period)}: ${listed(inside.map((e) => `"${e.title}"${barnDate(e)} on ${on(e.on, ctx.today)}`))}.`
      : `I see no open calendar date marked as ${what} for ${name}${during(period)}.`;
  }
  const { rows: coming, wide } = openDates(ctx, horse, topic, (e) => e.on >= ctx.today), last = recordsFor(ctx, horse, topic)[0];
  // A horse's own date says more than a whole barn one. On the same day the barn's stands for everyone.
  const own = coming.find((e) => e.horseIds.length), barn = coming.find((e) => !e.horseIds.length);
  const next = own && (!barn || own.on < barn.on) ? own : barn && own && barn.on !== own.on ? own : barn ?? own;
  const also = barn && next && next !== barn && barn.on !== next.on ? ` The whole barn also has "${barn.title}" on ${on(barn.on, ctx.today)}.` : "";
  const kind = wide ?? what, none = `I see no open calendar date in the year ahead marked as ${what} for ${name}.`;
  const ahead = next
    ? `${wide ? `${none} ` : ""}${also && next === own && barn!.on < next.on ? `${name}'s own next ${kind} date` : `Next on the calendar for ${name}'s ${kind}`}: ${on(next.on, ctx.today)}, "${next.title}"${barnDate(next)}.${also}`
    : none;
  const done = last ? ` Last on record: ${longDate(last.date)}.` : "";
  return ahead + past(ctx, horse, topic) + done;
}

/** The facts behind "is it still good": the last one, what is past due, and the next date. */
export function currentLine(ctx: Ctx, horse: Horse, topic: Topic): string {
  const rows = recordsFor(ctx, horse, topic), name = label(ctx, horse);
  const next = ctx.records.calendar && !ctx.records.calendar.failed && !ctx.records.calendar.cut
    ? openDates(ctx, horse, topic, (e) => e.on >= ctx.today).rows[0] : undefined;
  const ahead = next ? ` Next date on the calendar: ${on(next.on, ctx.today)}, "${next.title}".` : "";
  const unchecked = !ctx.records.calendar || ctx.records.calendar.failed ? " I could not check the calendar for a due date." : "";
  if (topic !== "vaccine" || rows.length < 2) return `${lastLine(ctx, horse, topic)}${ahead}${unchecked}`;
  const newest = new Map<string, CareRecord>();
  for (const r of rows) {
    const what = r.details.product || r.title || kindLabel(r.kind);
    if (!newest.has(what.toLowerCase())) newest.set(what.toLowerCase(), r);
  }
  const lines = [...newest.values()].map((r) => `${r.details.product || r.title || kindLabel(r.kind)}, ${on(r.date, ctx.today)}`);
  const older = ctx.records.care!.cut ? " There are too many care records for me to read them all, so this may not be every one." : "";
  return `${name}'s vaccine dates on record: ${listed(lines)}.${older}${past(ctx, horse, topic)}${ahead}${unchecked}`;
}
