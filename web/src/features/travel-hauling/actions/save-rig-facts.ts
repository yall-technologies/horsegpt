"use server";
import { saveRigFacts } from "../data/rigs";
import { numberIn, text, textOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { isKey, RIG_TYPES } from "../domain/words";
import { refresh } from "../server/rigs-shared";

const PLATE_MAX = 20;
const TIRE_MAX = 40;
// The smallest and biggest each number may be, and whether it must be whole. Matches the database checks.
const NUMBERS = {
  stalls: { label: "Stalls", min: 0, max: 40, whole: true },
  empty_lb: { label: "Empty weight", min: 100, max: 100_000, whole: true },
  max_lb: { label: "Most it may weigh loaded", min: 100, max: 200_000, whole: true },
  tow_lb: { label: "Most it may pull", min: 100, max: 200_000, whole: true },
  length_ft: { label: "Length", min: 1, max: 100, whole: false },
  height_ft: { label: "Height", min: 1, max: 20, whole: false },
} as const;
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
