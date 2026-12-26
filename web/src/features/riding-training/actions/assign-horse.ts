"use server";
import { revalidatePath } from "next/cache";
import { NO_SIGNAL, checkHorse, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { setRideHorse } from "../data/tracks";
import { ID_CHARS } from "../config/limits";

export async function assignHorseAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("allDay"))) return { ok: false, message: "This is switched off right now." };
    const logId = uuidOrNull(str(f, "logId", ID_CHARS));
    const horse = await checkHorse(str(f, "horse", ID_CHARS));
    if (!horse.ok) return horse;
    if (!logId || !horse.id) return { ok: false, message: "Pick a horse." };
    const saved = await setRideHorse(logId, horse.id);
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    revalidatePath("/ride/day");
    return { ok: true, message: `Put on ${horse.name}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
