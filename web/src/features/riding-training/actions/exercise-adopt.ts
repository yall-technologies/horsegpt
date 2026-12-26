"use server";
import { revalidatePath } from "next/cache";
import { NO_SIGNAL, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { rideList, saveOwnEntry } from "../data/lists";
import { ID_CHARS } from "../config/limits";

/** A copy of an exercise another member shares, kept as my own and not shared again. */
export async function exerciseAdoptAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const all = await rideList("exercise", true);
    if (all.failed) return { ok: false, message: NO_SIGNAL };
    const e = all.rows.find((x) => x.id === uuidOrNull(str(f, "id", ID_CHARS)) && !x.mine && !x.builtIn);
    if (!e) return { ok: false, message: "That exercise isn't shared any more." };
    if (all.rows.some((x) => (x.mine || x.builtIn) && x.key === e.key)) return { ok: false, message: "You already have one with that name." };
    const saved = await saveOwnEntry("exercise", e.label, e.detail, false);
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/ride/exercises");
    return { ok: true, message: `${e.label} is in your exercises.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
