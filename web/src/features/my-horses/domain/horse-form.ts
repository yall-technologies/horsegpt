import { findDuplicate, normalizeBreed, splitBarnName } from "../../../../lib/horse-names.ts";
import { TEXT, YEAR } from "../config/limits.ts";
import { JOBS, SEXES, SPECIES, STATUSES, isOneOf } from "./horse-words.ts";

// One reader for every form that saves a horse (add, add from a farm page, edit), so the same words always save the same way.
export type HorseValues = {
  species: string; name: string; barn_name: string | null; breed: string | null; color: string | null; sex: string | null; foal_year: number | null;
  foaled_on: string | null; sire: string | null; dam: string | null; markings: string | null; jobs: string[]; sale_status: string; lives_at_text?: string | null;
};
export type Owned = { id: string; name: string | null; barn_name: string | null };
export type Read = { ok: true; values: HorseValues } | { ok: false; error: string; field: keyof HorseValues };

const DAY = /^(\d{4})-\d{2}-\d{2}$/;
const clip = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").replace(/\s+/g, " ").trim().slice(0, max) || null;

function readYear(form: FormData, today: string): number | null | "bad" {
  const typed = String(form.get("foal_year") ?? "").trim();
  if (!typed) return null;
  const year = Number(typed);
  return Number.isInteger(year) && year >= YEAR.oldest && year <= Number(today.slice(0, YEAR.digits)) + 1 ? year : "bad";
}

function readDay(form: FormData, today: string): string | null | "bad" {
  const typed = String(form.get("foaled_on") ?? "").trim();
  if (!typed) return null;
  const year = Number(DAY.exec(typed)?.[1]);
  return !Number.isNaN(Date.parse(typed)) && year >= YEAR.oldest && typed <= today ? typed : "bad";
}

export function readHorse(form: FormData, today: string): Read {
  const name = clip(form, "name", TEXT.name);
  if (!name) return { ok: false, field: "name", error: "Type the horse's name." };
  const day = readDay(form, today);
  if (day === "bad") return { ok: false, field: "foaled_on", error: "Pick a foaling date that isn't in the future." };
  const typedYear = readYear(form, today);
  if (typedYear === "bad") return { ok: false, field: "foal_year", error: "Type the year foaled as 4 digits, like 2019." };
  const dayYear = day ? Number(day.slice(0, YEAR.digits)) : null;
  if (dayYear && typedYear && dayYear !== typedYear) return { ok: false, field: "foal_year", error: `The foaling date says ${dayYear}, but the year says ${typedYear}. Make them match.` };
  const sex = String(form.get("sex") ?? "").toLowerCase();
  const status = String(form.get("sale_status") ?? "");
  const species = String(form.get("species") ?? "");
  return { ok: true, values: {
    species: isOneOf(SPECIES, species) ? species : "horse", name, barn_name: splitBarnName(clip(form, "barn_name", TEXT.barnName)).barn, breed: normalizeBreed(clip(form, "breed", TEXT.breed)), color: clip(form, "color", TEXT.color),
    sex: isOneOf(SEXES, sex) ? sex : null, foal_year: dayYear ?? typedYear, foaled_on: day, sire: clip(form, "sire", TEXT.name), dam: clip(form, "dam", TEXT.name),
    markings: clip(form, "markings", TEXT.markings), jobs: form.getAll("jobs").map(String).filter((j) => isOneOf(JOBS, j)),
    sale_status: isOneOf(STATUSES, status) ? status : "not_for_sale",
    // The place box is left out of the form for a helper who may not see the place, so saving can't wipe what they never saw.
    ...(form.has("lives_at_text") ? { lives_at_text: clip(form, "lives_at_text", TEXT.place) } : {}),
  } };
}

/** The plain answer when this account already has the horse, or null when it's new. */
export function secondCopy(owned: Owned[], v: Pick<HorseValues, "name" | "barn_name">, self?: string): string | null {
  const dup = findDuplicate(owned, v.name, v.barn_name, self);
  return dup ? `You already have a horse called ${dup.barn_name || dup.name}. Use a different name, or open that horse instead.` : null;
}
