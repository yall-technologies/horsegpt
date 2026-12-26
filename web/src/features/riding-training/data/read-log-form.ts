import "server-only";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { isLogKind } from "../domain/ride-core";
import { getTz } from "@core/config/tz";
import { checkHorse, readBilling, str, type Billing } from "./action-shared";
import { DAY_MINUTES, ID_CHARS, NOTES_CHARS, RATING_MAX, WHAT_CHARS } from "../config/limits";

const KIND_CHARS = 20;
const YMD_CHARS = 10;
const MINUTES_CHARS = 5;

type LogFields = Billing & { animalId: string | null; horseName: string | null; kind: string; onDate: string; minutes: number | null; what: string | null; howItWent: number | null; notes: string | null };

export async function readLogForm(f: FormData): Promise<{ ok: true; v: LogFields } | { ok: false; message: string }> {
  const today = todayIn(await getTz());
  const kind = str(f, "kind", KIND_CHARS);
  const onDate = str(f, "date", YMD_CHARS);
  const minRaw = str(f, "minutes", MINUTES_CHARS);
  const howRaw = str(f, "how", 1);
  if (!isLogKind(kind)) return { ok: false, message: "Pick what kind of session it was." };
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
  return {
    ok: true,
    v: { ...bill.v, animalId: horse.id, horseName: horse.name, kind, onDate, minutes, what: str(f, "what", WHAT_CHARS) || null, howItWent: how, notes: str(f, "notes", NOTES_CHARS) || null },
  };
}
