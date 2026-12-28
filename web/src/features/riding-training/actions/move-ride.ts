"use server";
import { patchMyLog } from "../data/ride-write";
import { checkHorse, NO_SIGNAL, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function moveRideAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const id = uuidOrNull(str(f, "id", ID_CHARS));
    if (!id) return { ok: false, message: "That ride wasn't found." };
    const horse = await checkHorse(str(f, "horse", ID_CHARS));
    if (!horse.ok) return horse;
    const saved = await patchMyLog(id, { animal_id: horse.id });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id, message: horse.name ? `This ride is now on ${horse.name}.` : "This ride now has no horse." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
