"use server";
import { patchMyLog } from "../data/ride-write";
import { NO_SIGNAL, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { isVisibility, VISIBILITY_LABEL } from "../domain/ride-rules";
import { ID_CHARS } from "../config/limits";

export async function rideVisibilityAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const id = uuidOrNull(str(f, "id", ID_CHARS));
    const seen = str(f, "visibility", ID_CHARS);
    if (!id) return { ok: false, message: "That ride wasn't found." };
    if (!isVisibility(seen)) return { ok: false, message: "Pick who can see it." };
    const saved = await patchMyLog(id, { visibility: seen });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id, message: `Who can see it: ${VISIBILITY_LABEL[seen]}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
