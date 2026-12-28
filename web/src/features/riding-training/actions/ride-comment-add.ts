"use server";
import { revalidatePath } from "next/cache";
import { rideSwitchOn } from "../data/load-rules";
import { addRideComment } from "../data/ride-talk";
import { NO_SIGNAL, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { RIDE_COMMENT_CHARS } from "../domain/social";
import { ID_CHARS } from "../config/limits";

const AT_CHARS = 12;

export async function rideCommentAddAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("social"))) return { ok: false, message: "This is switched off right now." };
    const id = uuidOrNull(str(f, "id", ID_CHARS));
    if (!id) return { ok: false, message: "That ride wasn't found." };
    const body = str(f, "body", RIDE_COMMENT_CHARS);
    if (!body) return { ok: false, message: "Write something first." };
    const raw = str(f, "atMs", AT_CHARS);
    const saved = await addRideComment(id, body, /^\d+$/.test(raw) ? Number(raw) : null);
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/ride/[id]", "page");
    return { ok: true, id, message: "Comment added." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
