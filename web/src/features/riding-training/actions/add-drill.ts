"use server";
import { revalidatePath } from "next/cache";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { saveOwnEntry } from "../data/lists";
import { rideSwitchOn } from "../data/load-rules";

const NAME_CHARS = 60;

export async function addDrillAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("markers"))) return { ok: false, message: "This is switched off right now." };
    const label = str(f, "label", NAME_CHARS);
    const saved = await saveOwnEntry("drill", label, {});
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/ride/drills");
    return { ok: true, message: `${label} is on your drill list.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
