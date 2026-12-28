"use server";
import { revalidatePath } from "next/cache";
import { rideSwitchOn } from "../data/load-rules";
import { setKudos } from "../data/ride-talk";
import { NO_SIGNAL, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function rideKudosAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("social"))) return { ok: false, message: "This is switched off right now." };
    const id = uuidOrNull(str(f, "id", ID_CHARS));
    if (!id) return { ok: false, message: "That ride wasn't found." };
    const on = str(f, "on", 1) === "1";
    const saved = await setKudos(id, on);
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/ride/[id]", "page");
    revalidatePath("/ride/feed");
    return { ok: true, id, message: on ? "You said well done." : "Taken back." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
