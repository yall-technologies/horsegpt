import "server-only";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { isLogKind, KIND_LABEL } from "../domain/ride-core";
import { isVisibility, type Visibility } from "../domain/ride-rules";
import { saveOwnEntry } from "./lists";
import { loadDayTypes } from "./log-options";
import { getTz } from "@core/config/tz";
import { checkHorse, readBilling, str, type Billing } from "./action-shared";
import { DAY_MINUTES, ID_CHARS, NOTES_CHARS, RATING_MAX, WHAT_CHARS } from "../config/limits";

const KIND_CHARS = 70;
const YMD_CHARS = 10;
const MINUTES_CHARS = 5;
const NAME_CHARS = 60;
/** The select's "name my own" choice. */
const OWN = "own:new";

type LogFields = Billing & { dayType?: string; visibility?: Visibility; kindLabel: string; animalId: string | null; horseName: string | null; kind: string; onDate: string; minutes: number | null; what: string | null; howItWent: number | null; notes: string | null };

export async function readLogForm(f: FormData): Promise<{ ok: true; v: LogFields } | { ok: false; message: string }> {
  const today = todayIn(await getTz());
  const day = await readDayType(f);
  if (!day.ok) return day;
  const { kind } = day;
  const onDate = str(f, "date", YMD_CHARS);
  const minRaw = str(f, "minutes", MINUTES_CHARS);
  const howRaw = str(f, "how", 1);
  if (!isYmd(onDate)) return { ok: false, message: "Pick the date." };
  if (onDate > addDays(today, 1)) return { ok: false, message: "That date is in the future. Log a session after it happens." };
  const minutes = minRaw === "" ? null : Number(minRaw);
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > DAY_MINUTES)) return { ok: false, message: `Minutes should be a whole number from 0 to ${DAY_MINUTES}.` };
  if (kind !== "rest" && (minutes === null || minutes === 0)) return { ok: false, message: "Say how many minutes it took." };
  const how = howRaw === "" ? null : Number(howRaw);
  if (how !== null && !(how >= 1 && how <= RATING_MAX)) return { ok: false, message: `Pick how it went, from 1 to ${RATING_MAX}.` };
  const horse = kind === "fitness" ? { ok: true as const, id: null, name: null } : await checkHorse(str(f, "horse", ID_CHARS));
  if (!horse.ok) return horse;
  const bill = readBilling((k) => str(f, k, ID_CHARS));
  if (!bill.ok) return bill;
  const seen = str(f, "visibility", KIND_CHARS);
  // Last, so a day type of my own is only added once the rest of the form is good.
  const made = day.newName ? await saveOwnEntry("day_type", day.newName, { kind }) : null;
  if (made && !made.ok) return { ok: false, message: made.error };
  return {
    ok: true,
    v: { ...bill.v, dayType: made?.ok ? made.id : day.key, visibility: isVisibility(seen) ? seen : undefined, kindLabel: day.label, animalId: horse.id, horseName: horse.name, kind, onDate, minutes, what: str(f, "what", WHAT_CHARS) || null, howItWent: how, notes: str(f, "notes", NOTES_CHARS) || null },
  };
}

type Day = { ok: true; kind: string; key?: string; label: string; newName?: string } | { ok: false; message: string };
/** "kind:ride" keeps an older session as it was saved, with no day type. */
export async function readDayType(f: FormData): Promise<Day> {
  const raw = str(f, "dayType", KIND_CHARS);
  const no = { ok: false as const, message: "Pick what kind of session it was." };
  if (raw === OWN) {
    const name = str(f, "dayTypeName", NAME_CHARS);
    return name ? { ok: true, kind: "workout", label: name, newName: name } : { ok: false, message: "Name your own kind of session." };
  }
  if (raw.startsWith("kind:")) {
    const kind = raw.slice("kind:".length);
    return isLogKind(kind) ? { ok: true, kind, label: KIND_LABEL[kind] ?? "Session" } : no;
  }
  const entry = (await loadDayTypes()).find((d) => d.key === raw);
  return entry ? { ok: true, kind: entry.kind, key: entry.key, label: entry.label } : no;
}
