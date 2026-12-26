"use server";
import { longDate } from "@/lib/care-dates";
import { addLog } from "../data/ride-write";
import { KIND_LABEL } from "../domain/ride-core";
import { saveLinks } from "@features/uploads-documents/server";
import { parseLinks } from "@features/uploads-documents";
import { NO_SIGNAL, refresh, str, type FormResult } from "../data/action-shared";
import { LINKS_CHARS } from "../config/limits";
import { readLogForm } from "../data/read-log-form";

export type { FormResult };

/** Log a ride, lesson, workout or rest day by hand. */
export async function logSessionAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const r = await readLogForm(f);
    if (!r.ok) return r;
    const v = r.v;
    const saved = await addLog({ ...v, source: "manual" });
    if (!saved.ok) return { ok: false, message: saved.error };
    const lk = await saveLinks("ride", saved.id, parseLinks(str(f, "links", LINKS_CHARS)));
    if (!lk.ok) { refresh(); return { ok: true, id: saved.id, message: "Session saved, but the extra links didn't attach. Open it and try again." }; }
    refresh();
    return { ok: true, id: saved.id, message: `${KIND_LABEL[v.kind]}${v.horseName ? ` on ${v.horseName}` : ""}, ${longDate(v.onDate)}${v.minutes ? `, ${v.minutes} minutes` : ""}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
