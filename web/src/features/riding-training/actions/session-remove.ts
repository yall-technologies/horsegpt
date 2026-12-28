"use server";
import { revalidatePath } from "next/cache";
import { NO_SIGNAL, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { removeOwnEntry } from "../data/lists";
import { rideSwitchOn } from "../data/load-rules";
import { ID_CHARS } from "../config/limits";

export async function sessionRemoveAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("sessions"))) return { ok: false, message: "Timed sessions are switched off right now." };
    const id = uuidOrNull(str(f, "id", ID_CHARS));
    const gone = id ? await removeOwnEntry(id) : null;
    if (!gone?.ok) return { ok: false, message: gone?.error ?? "That session wasn't found." };
    revalidatePath("/ride/sessions");
    return { ok: true, message: "Removed." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
