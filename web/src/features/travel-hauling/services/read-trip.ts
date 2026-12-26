import "server-only";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { getHorse } from "@/lib/data/care";
import { addTrailer, listTrailers, type NewTrip } from "@/lib/data/travel";
import { isState } from "@/lib/travel/states";
import { getTz } from "@core/config/tz";
import { rigs } from "../data/rigs";
import { centsIn, dayOrNull, isUuid, numberIn, text, textOrNull, timeOrNull, uuidOrNull } from "../domain/form";
import { isKey, PURPOSES, TRANSPORT } from "../domain/words";

// The posted trip form, checked. Refusals come back as plain words.
const TITLE_MAX = 120;
const PLACE_MAX = 200;
const NOTES_MAX = 2000;
const DAYS_BACK = 365;
const MAX_STATES = 20;
const MAX_MILES = 20000;
const MAX_MPG = 60;
const MAX_FUEL_CENTS = 5000;

export type TripBase = Omit<NewTrip, "checklist">;
export type TripExtras = {
  purpose: string | null; transport: string; leaveTime: string | null; truckId: string | null; fromPlace: string | null;
  miles: number | null; fuelMpg: number | null; fuelPriceCents: number | null;
};
type Read = { ok: true; trip: TripBase; extras: TripExtras } | { ok: false; message: string };
const no = (message: string) => ({ ok: false as const, message });

async function readExtras(f: FormData): Promise<TripExtras | string> {
  const miles = numberIn(f, "miles", 1, MAX_MILES);
  if (miles === "bad") return `Miles is a whole number from 1 to ${MAX_MILES}.`;
  const mpg = numberIn(f, "mpg", 1, MAX_MPG, false);
  if (mpg === "bad") return `Miles per gallon is a number from 1 to ${MAX_MPG}.`;
  const fuel = centsIn(f, "fuel");
  if (fuel === "bad" || (fuel !== null && (fuel < 1 || fuel > MAX_FUEL_CENTS))) return "Type the price of one gallon, for example 3.59.";
  const truckId = uuidOrNull(f, "truck");
  if (truckId && !(await rigs()).rows.some((r) => r.id === truckId && r.kind === "truck")) return "That truck isn't on your list.";
  const purpose = text(f, "purpose"), transport = text(f, "transport");
  return {
    purpose: isKey(PURPOSES, purpose) ? purpose : null, transport: isKey(TRANSPORT, transport) ? transport : "own_rig",
    leaveTime: timeOrNull(f, "leaveTime"), truckId, fromPlace: textOrNull(f, "fromPlace", PLACE_MAX), miles, fuelMpg: mpg, fuelPriceCents: fuel,
  };
}

export async function readTrip(f: FormData): Promise<Read> {
  const tz = await getTz();
  const title = text(f, "title", TITLE_MAX);
  const leaveOn = dayOrNull(f, "leave");
  const returnRaw = text(f, "return");
  const fromState = text(f, "from");
  const toStates = [...new Set(f.getAll("to").map(String).filter(isState))].slice(0, MAX_STATES);
  if (!title) return no("Give the trip a name, for example 'Fort Worth futurity'.");
  if (!leaveOn || !isYmd(leaveOn)) return no("Pick the day you leave.");
  if (leaveOn < addDays(todayIn(tz), -DAYS_BACK)) return no("That leave day is more than a year ago. Pick the day you leave.");
  if (returnRaw && (!isYmd(returnRaw) || returnRaw < leaveOn)) return no("The day you come home has to be on or after the day you leave.");
  if (fromState && !isState(fromState)) return no("Pick the state you leave from.");
  const extras = await readExtras(f);
  if (typeof extras === "string") return no(extras);
  const animalIds: string[] = [];
  for (const id of f.getAll("horse").map(String)) {
    if (!isUuid(id)) continue;
    if (!(await getHorse(id))) return no("One of those horses isn't on your list any more.");
    animalIds.push(id);
  }
  let trailerId = textOrNull(f, "trailer");
  if (trailerId === "new") {
    const name = text(f, "trailerName", TITLE_MAX);
    if (!name) return no("Type a name for the new trailer, for example '3-horse slant'.");
    const t = await addTrailer(name);
    if (!t.ok) return no(t.error);
    trailerId = t.id;
  } else if (trailerId) {
    const { rows } = await listTrailers();
    if (!rows.some((t) => t.id === trailerId)) return no("That trailer isn't on your list.");
  }
  const trip = { title, leaveOn, returnOn: returnRaw || null, fromState: fromState || null, toStates, destination: textOrNull(f, "destination", PLACE_MAX),
    animalIds, trailerId, notes: textOrNull(f, "notes", NOTES_MAX) };
  return { ok: true, trip, extras };
}
