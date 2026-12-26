"use server";
import { updateLog } from "../data/ride-write";
import { saveLinks } from "@features/uploads-documents/server";
import { parseLinks } from "@features/uploads-documents";
import { NO_SIGNAL, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { ID_CHARS, LINKS_CHARS } from "../config/limits";
import { readLogForm } from "../data/read-log-form";

export async function updateLogAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const id = uuidOrNull(str(f, "id", ID_CHARS));
    if (!id) return { ok: false, message: "That session wasn't found." };
    const r = await readLogForm(f);
    if (!r.ok) return r;
    const saved = await updateLog(id, r.v);
    if (!saved.ok) return { ok: false, message: saved.error };
    const lk = await saveLinks("ride", id, parseLinks(str(f, "links", LINKS_CHARS)));
    if (!lk.ok) return { ok: false, message: "Changes saved, but the links didn't change. Try again." };
    refresh();
    return { ok: true, id, message: "Changes saved." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
