import { addDays, addMonths, isYmd } from "../../../../lib/care-dates.ts";
import { COGGINS_RESULTS } from "../../../../lib/care-fields.ts";
import { rollNext } from "../../../../lib/due-rules.ts";
import { parseEpg, reductionPercent, reductionWords, SHEDDER_WORDS } from "../../../../lib/parasite.ts";
import { shotsFor, type ShotRecord, type ShotRules } from "../../../../lib/shots-view.ts";
import { cogginsExpiry, isPositive, vaccineByKey } from "../../../../lib/vaccines.ts";

// One shot, deworming, egg count or Coggins as typed on the form, and what it means for one horse. Pure, unit-tested in tests/unit/horse-health-medicine.test.mjs.
export const SHOT_KINDS = { vaccine: "Vaccine", deworm: "Deworming", fecal_count: "Fecal egg count", coggins: "Coggins test" } as const;
export type ShotKind = keyof typeof SHOT_KINDS;
export type ShotEntry = { kind: ShotKind; date: string; title: string; details: Record<string, unknown>; vaccineKeys: string[]; epg: number | null };
const PRODUCT = 120, LOT = 60, PERSON = 80, NOTES = 500, YEAR_MONTHS = 12, YEAR_LETTERS = 4, RECHECK_WEEKS = 2, WEEK = 7;

export function readShot(f: { get: (k: string) => unknown; getAll: (k: string) => unknown[] }, today: string, rules: ShotRules): ShotEntry | string {
  const text = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
  const kind = text("kind", LOT) as ShotKind, date = text("date", LOT) || today, product = text("product", PRODUCT);
  if (!(kind in SHOT_KINDS)) return "Pick what you are logging.";
  if (!isYmd(date) || date > addDays(today, 1)) return "Pick the day it was done. It can't be in the future.";
  const given = kind === "vaccine" ? f.getAll("vaccine").flatMap((k) => vaccineByKey(String(k), rules.vaccines) ?? []) : [];
  const epg = kind === "fecal_count" ? parseEpg(text("epg", LOT)) : null, result = kind === "coggins" ? COGGINS_RESULTS.find((r) => r === f.get("result")) : undefined;
  if (kind === "vaccine" && !given.length && !product) return "Tick which vaccines were given, or type the product name.";
  if (kind === "fecal_count" && epg == null) return "Type the eggs per gram from the lab, for example 250. Use 0 if none.";
  if (kind === "coggins" && !result) return "Pick what the lab said about the Coggins.";
  const lot = text("lot", LOT), givenBy = text("givenBy", PERSON), findings = text("notes", NOTES), keys = given.map((v) => v.key);
  return {
    kind, date, vaccineKeys: keys, epg, title: kind === "fecal_count" ? `Fecal egg count: ${epg} eggs per gram` : product || given.map((v) => v.name).join(", ") || SHOT_KINDS[kind],
    details: { ...(product ? { product } : {}), ...(lot ? { lot } : {}), ...(givenBy ? { givenBy } : {}), ...(findings ? { findings } : {}), ...(keys.length ? { vaccine_keys: keys } : {}), ...(result ? { result } : {}),
      ...(epg != null ? { epg, result: `${epg} eggs per gram` } : {}) },
  };
}

const planFor = (horseId: string, s: ShotEntry, before: ShotRecord[], foalYear: number | null, rules: ShotRules) =>
  shotsFor(horseId, [{ horseId, kind: s.kind, on: s.date, title: s.title, details: s.details }, ...before], s.date, { ageYears: foalYear ? Number(s.date.slice(0, YEAR_LETTERS)) - foalYear : null, rules }).plan;

/** The day the next one is due for this horse. A positive Coggins has no next one: the vet and the state take over. */
export function nextDue(horseId: string, s: ShotEntry, before: ShotRecord[], foalYear: number | null, rules: ShotRules): string | null {
  if (s.kind === "vaccine") {
    const months = s.vaccineKeys.flatMap((k) => vaccineByKey(k, rules.vaccines)?.boosterMonths ?? []);
    return addMonths(s.date, months.length ? Math.min(...months) : YEAR_MONTHS);
  }
  if (s.kind === "coggins") return isPositive(s.details.result) ? null : cogginsExpiry(s.date, rules.cogginsMonths);
  const plan = planFor(horseId, s, before, foalYear, rules);
  return (s.kind === "deworm" ? plan.nextDewormOn : plan.nextFecOn) ?? rollNext("deworm", s.date);
}

/** What the count or the test says, in words. */
export function shotWords(horseId: string, s: ShotEntry, before: ShotRecord[], foalYear: number | null, rules: ShotRules): string {
  if (s.kind === "coggins" && isPositive(s.details.result)) return "A positive test means this horse can't travel or show. Keep it apart from other horses and call your vet and your state's animal health office today.";
  if (s.kind !== "fecal_count" || s.epg == null) return "";
  const shedder = planFor(horseId, s, before, foalYear, rules).shedder, since = addDays(s.date, -(rules.eggs.recheckDays + RECHECK_WEEKS * WEEK));
  const dewormed = before.find((r) => r.kind === "deworm" && r.on <= s.date && r.on >= since), first = dewormed && before.find((r) => r.kind === "fecal_count" && r.on <= dewormed.on);
  const firstEpg = first ? (typeof first.details?.epg === "number" ? first.details.epg : parseEpg(String(first.details?.result ?? ""))) : null;
  const less = firstEpg != null ? reductionPercent(firstEpg, s.epg) : null;
  return [shedder ? `${SHEDDER_WORDS[shedder]}.` : "", less != null ? reductionWords(less, rules.eggs.goodPercent) : ""].filter(Boolean).join(" ");
}
