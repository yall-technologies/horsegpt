"use server";
import { getLog } from "../data/rides";
import { patchMyLog } from "../data/ride-write";
import { NO_SIGNAL, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { checkGaitEdit, EDIT_GAITS } from "../domain/gait-edit";
import { SEC_PER_MINUTE } from "../domain/measures";
import { ID_CHARS } from "../config/limits";

const NUMBER_CHARS = 6;

/** Saves the rider's own gait times, or with reset goes back to the GPS numbers. */
export async function gaitEditAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const id = uuidOrNull(str(f, "id", ID_CHARS));
    const log = id ? await getLog(id) : null;
    if (!id || !log) return { ok: false, message: "That ride wasn't found." };
    let edit = null;
    if (str(f, "reset", 1) !== "1") {
      const whole = (k: string) => { const s = str(f, k, NUMBER_CHARS); return /^\d*$/.test(s) ? Number(s) : NaN; };
      const values = Object.fromEntries(EDIT_GAITS.map(([k]) => [k, whole(`${k}_min`) * SEC_PER_MINUTE + whole(`${k}_sec`)]));
      const checked = checkGaitEdit(values, log.minutes, log.gaits);
      if (!checked.ok) return checked;
      edit = checked.gaits;
    }
    const saved = await patchMyLog(id, { gait_edit: edit });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id, message: edit ? "Gait times changed." : "Back to the GPS numbers." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
