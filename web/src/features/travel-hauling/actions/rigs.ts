"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { longDate } from "@/lib/care-dates";
import { addRig, addRigCheck, dropRigCheck, rigs, saveRigFacts } from "../data/rigs";
import { dayOrNull, numberIn, text, textOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { isKey, RIG_CHECKS, RIG_TYPES } from "../domain/words";
import { addRigDue, cancelRigDue } from "../services/rig-calendar";
import { checkName, KIND_WORDS } from "../services/rig-words";

const NAME_MAX = 80, PLATE_MAX = 20, TIRE_MAX = 40, LABEL_MAX = 120, NOTES_MAX = 500, ODOMETER_MAX = 5_000_000;
// The smallest and biggest each number may be, and whether it must be whole. Matches the database checks.
const NUMBERS = {
  stalls: { label: "Stalls", min: 0, max: 40, whole: true },
  empty_lb: { label: "Empty weight", min: 100, max: 100_000, whole: true },
  max_lb: { label: "Most it may weigh loaded", min: 100, max: 200_000, whole: true },
  tow_lb: { label: "Most it may pull", min: 100, max: 200_000, whole: true },
  length_ft: { label: "Length", min: 1, max: 100, whole: false },
  height_ft: { label: "Height", min: 1, max: 20, whole: false },
} as const;

const refresh = () => revalidatePath("/travel/rigs", "layout");

export async function addRigAction(_: FormResult, f: FormData): Promise<FormResult> {
  const kind = text(f, "kind");
  const name = text(f, "name", NAME_MAX);
  if (!isKey(KIND_WORDS, kind)) return { ok: false, message: "Pick trailer or truck." };
  if (!name) return { ok: false, message: "Give it a name you'll know it by." };
  const r = await addRig(kind, name);
  if (!r.ok) return { ok: false, message: r.error };
  refresh();
  return { ok: true, message: `Added ${name}. Open it to put in its weights and upkeep.`, id: r.id };
}

export async function saveRigFactsAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "rig");
  if (!id) return { ok: false, message: "That isn't there any more." };
  const n = {} as Record<keyof typeof NUMBERS, number | null>;
  for (const key of Object.keys(NUMBERS) as (keyof typeof NUMBERS)[]) {
    const { label, min, max, whole } = NUMBERS[key];
    const v = numberIn(f, key, min, max, whole);
    if (v === "bad") return { ok: false, message: `${label} should be a ${whole ? "whole number" : "number"} from ${min} to ${max.toLocaleString("en-US")}.` };
    n[key] = v;
  }
  const type = text(f, "rig_type");
  const r = await saveRigFacts(id, { ...n, rig_type: isKey(RIG_TYPES, type) ? type : null, plate: textOrNull(f, "plate", PLATE_MAX), tire_size: textOrNull(f, "tire_size", TIRE_MAX) });
  if (!r.ok) return { ok: false, message: r.error };
  refresh();
  return { ok: true, message: "Saved the facts." };
}

export async function addRigCheckAction(_: FormResult, f: FormData): Promise<FormResult> {
  const rig = (await rigs()).rows.find((x) => x.id === uuidOrNull(f, "rig"));
  if (!rig) return { ok: false, message: "That isn't there any more." };
  const kind = text(f, "kind");
  const label = textOrNull(f, "label", LABEL_MAX);
  if (!isKey(RIG_CHECKS, kind)) return { ok: false, message: "Pick what you checked." };
  if (kind === "other" && !label) return { ok: false, message: "Say what it is, for something else." };
  const done_on = dayOrNull(f, "done_on"), due_on = dayOrNull(f, "due_on");
  if (!done_on && !due_on) return { ok: false, message: "Put in the day it was done, or the day it's due." };
  const odometer = numberIn(f, "odometer", 0, ODOMETER_MAX);
  if (odometer === "bad") return { ok: false, message: "The odometer should be a whole number of miles." };
  const r = await addRigCheck(rig.id, { kind, label, done_on, due_on, odometer, notes: textOrNull(f, "notes", NOTES_MAX) });
  if (!r.ok) return { ok: false, message: r.error };
  refresh();
  const what = checkName({ kind, label });
  if (!due_on || f.get("calendar") === null) return { ok: true, message: `Added ${what}.`, id: r.id };
  const c = await addRigDue({ rigId: rig.id, checkId: r.id, title: `${rig.name}: ${what} due`, dueOn: due_on, tz: await getTz() });
  revalidatePath("/calendar");
  return { ok: true, id: r.id, message: c.ok ? `Added ${what}. It's on your calendar for ${longDate(due_on)}.` : `Added ${what}, but it didn't go on your calendar. Add it from the calendar page.` };
}

export async function dropRigCheckAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "id");
  if (!id) return { ok: false, message: "That isn't there any more." };
  const r = await dropRigCheck(id);
  if (!r.ok) return { ok: false, message: r.error };
  await cancelRigDue(id);
  refresh();
  revalidatePath("/calendar");
  return { ok: true, message: "Deleted that line." };
}
