"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { NO_SIGNAL, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { ID_CHARS } from "../config/limits";

const NAME_CHARS = 40;

export async function renameMarkerAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("markers"))) return { ok: false, message: "This is switched off right now." };
    const { sb, userId } = await db();
    const id = uuidOrNull(str(f, "markerId", ID_CHARS)), name = str(f, "name", NAME_CHARS);
    if (!userId || !id) return { ok: false, message: "Sign in again to save." };
    if (!name) return { ok: false, message: "Give the marker a name." };
    const { data, error } = await sb.from("ride_markers").update({ name }).eq("id", id).eq("user_id", userId).select("place_id");
    if (error) return { ok: false, message: savedError(error, "renameMarker").error };
    const placeId = (data?.[0] as { place_id?: string } | undefined)?.place_id;
    if (!placeId) return { ok: false, message: "That marker isn't yours, or it was removed." };
    revalidatePath(`/ride/arena/${placeId}`);
    return { ok: true, message: "Name changed." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
