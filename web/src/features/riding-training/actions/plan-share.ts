"use server";
import { NO_SIGNAL, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { setPlanShared } from "../data/plan-library";
import { ID_CHARS } from "../config/limits";

const ABOUT_CHARS = 500;

export async function planShareAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const id = uuidOrNull(str(f, "id", ID_CHARS));
    if (!id) return { ok: false, message: "That plan wasn't found." };
    const share = str(f, "share", 1) === "1";
    const saved = await setPlanShared(id, share, str(f, "about", ABOUT_CHARS) || null);
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, message: share ? "Other riders can now find and use this plan." : "This plan is no longer shared." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
