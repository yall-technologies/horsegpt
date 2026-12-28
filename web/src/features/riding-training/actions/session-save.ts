"use server";
import { revalidatePath } from "next/cache";
import { NO_SIGNAL, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { rideList, saveOwnEntry } from "../data/lists";
import { rideSwitchOn } from "../data/load-rules";
import { ID_CHARS, TITLE_CHARS } from "../config/limits";
import { listKey } from "../domain/ride-lists";
import { cleanSteps } from "../domain/sessions";

const STEPS_CHARS = 3000;
const ABOUT_CHARS = 500;
const NAME_CHARS = 80;

/** A new timed session, or (with an id) a change to one of mine. The name stays on a change: plans point at it. */
export async function sessionSaveAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("sessions"))) return { ok: false, message: "Timed sessions are switched off right now." };
    const all = await rideList("session");
    if (all.failed) return { ok: false, message: NO_SIGNAL };
    const id = uuidOrNull(str(f, "id", ID_CHARS));
    const old = id ? all.rows.find((s) => s.id === id && s.mine) : null;
    if (id && !old) return { ok: false, message: "That session isn't yours to change." };
    const name = old?.label ?? str(f, "name", TITLE_CHARS);
    if (!name) return { ok: false, message: "Give the session a name." };
    if (name.length > NAME_CHARS) return { ok: false, message: `Keep the name to ${NAME_CHARS} letters.` };
    if (!old && all.rows.some((s) => s.key === listKey(name))) return { ok: false, message: "There's already a session with that name." };
    let raw: unknown;
    try { raw = JSON.parse(str(f, "steps", STEPS_CHARS) || "[]"); } catch { raw = []; }
    const steps = cleanSteps(raw);
    if (!steps.length || !Array.isArray(raw) || steps.length !== raw.length) return { ok: false, message: "Every step needs a gait and at least 1 minute." };
    const saved = await saveOwnEntry("session", name, { steps, about: str(f, "about", ABOUT_CHARS) }, str(f, "share", 2) === "on");
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/ride/sessions");
    return { ok: true, message: `${name} is saved.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
