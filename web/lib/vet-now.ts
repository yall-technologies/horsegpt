import { addDays, daysBetween } from "./care-dates.ts";
import { dayFeet, footFlags, type FootLog, type FootNote } from "./laminitis.ts";
import { byTime, callVetNow, type AgeGroup, type Exam, type Reading, type VetNow, type VitalRanges } from "./vitals.ts";

// What the red "call your vet" boxes say from everything saved lately, not only the last thing saved. Pure, unit-tested in tests/unit/vet-now.test.mjs.
//  - A weight, or any reading without the same number, never hides a dangerous one.
//  - A better reading later the same day doesn't clear a dangerous one: a fever can drop for a few hours and climb again. A better reading on a later day does.
//    With nothing saved after that day, the box goes once the day itself is more than COUNTS_DAYS ago. One nobody took again stays.
//  - A "check again" number is cleared by the check itself, the same day too.
/** A dangerous reading still counts this many days: before the newest reading when nobody took it again, before today when a later check that day was better. Our choice. */
const COUNTS_DAYS = 7;

type Taken = Record<string, unknown>;
const isGroup = (v: unknown): v is Taken => typeof v === "object" && v !== null;
/** What was measured in one reading and not measured again in the later ones. */
function notRetaken(mine: Taken, later: Taken[]): Taken {
  return Object.fromEntries(Object.entries(mine).flatMap(([k, v]) => {
    const again = later.map((l) => l[k]).filter((x) => x != null);
    if (v == null || (!isGroup(v) && again.length)) return [];
    const left = isGroup(v) ? notRetaken(v, again.filter(isGroup)) : v;
    return isGroup(left) && !Object.keys(left).length ? [] : [[k, left]];
  }));
}
const taken = (r: Reading): Taken => ({ temp: r.temp, pulse: r.pulse, resp: r.resp, exam: r.exam });
const LEVELS: VetNow["level"][] = ["ok", "watch", "call", "emergency"];
const isDanger = (v: VetNow) => v.level === "call" || v.level === "emergency";

export type VetNowDay = { date: string; newest: boolean; reasons: string[] };
/** `days` says which day each reason comes from; `newest` when that is the newest reading alone. `better` when a later check that day no longer says to call. */
export type VetNowLately = { level: VetNow["level"]; title: string; days: VetNowDay[]; better: boolean };

export function vetNowLately(readings: Reading[], age: AgeGroup, today: string, ranges?: VitalRanges): VetNowLately | null {
  const rows = [...readings].sort((a, b) => byTime(b, a)), newest = rows[0];
  if (!newest) return null;
  const found = rows.filter((r) => daysBetween(r.date, newest.date) <= COUNTS_DAYS).map((r) => {
    const later = rows.slice(0, rows.indexOf(r));
    const say = (since: Reading[]) => { const t = notRetaken(taken(r), since.map(taken)); return callVetNow({ age: r.ageGroup ?? age, temp: t.temp as number | undefined, pulse: t.pulse as number | undefined, resp: t.resp as number | undefined, exam: t.exam as Exam | undefined, ranges }); };
    const day = say(later.filter((l) => l.date > r.date)), now = say(later);
    return { r, now, said: isDanger(day) && daysBetween(r.date, today) <= COUNTS_DAYS ? day : now };
  }).filter((f) => f.said.level !== "ok");
  const worst = found.reduce<VetNow>((w, f) => (LEVELS.indexOf(f.said.level) > LEVELS.indexOf(w.level) ? f.said : w), { level: "ok", title: "", reasons: [] });
  const days = [...new Set(found.map((f) => f.r.date))].map((date) => {
    const mine = found.filter((f) => f.r.date === date);
    return { date, newest: mine.every((f) => f.r === newest), reasons: [...new Set(mine.flatMap((f) => f.said.reasons))] };
  });
  return { level: worst.level, title: worst.title, days, better: isDanger(worst) && !found.some((f) => isDanger(f.now)) };
}

export type FootDay = { date: string; latest: boolean; notes: FootNote[] };
/** The latest foot check, then the call-your-vet lines of earlier days for any foot nobody checked again since. A foot's pulse and heat each clear on their own. */
export function footNotesLately(logs: { date: string; feet: FootLog }[]): FootDay[] {
  const dates = [...new Set(logs.map((l) => l.date))].sort().reverse(), newest = dates[0];
  if (!newest) return [];
  return dates.filter((date) => daysBetween(date, newest) <= COUNTS_DAYS).flatMap((date) => {
    const latest = date === newest, later = dates.filter((d) => d > date).map((d) => dayFeet(logs, d) ?? {});
    const left = notRetaken(dayFeet(logs, date) ?? {}, later) as FootLog;
    const notes = footFlags(left, dayFeet(logs, addDays(date, -1))).filter((n) => latest || n.level === "call");
    return notes.length ? [{ date, latest, notes }] : [];
  });
}
