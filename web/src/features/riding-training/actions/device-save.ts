"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { checkHorse, NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";

const LABEL = 60;
const REF = 200;

/** Saves a paired strap (again: renames it) or registers a tag. */
export async function saveDeviceAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("sensors"))) return { ok: false, message: "Straps and tags are switched off right now." };
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again to save." };
    const kind = str(f, "kind") === "strap" ? "strap" : "tag";
    const label = str(f, "label", LABEL);
    const ref = kind === "strap" ? str(f, "ref", REF) : crypto.randomUUID();
    if (!label) return { ok: false, message: "Give it a name." };
    if (!ref) return { ok: false, message: "Pair the strap first." };
    const horse = await checkHorse(str(f, "horse"));
    if (!horse.ok) return { ok: false, message: horse.message };
    const { error } = await sb.from("ride_devices").upsert({ user_id: userId, kind, label, device_ref: ref, animal_id: horse.id }, { onConflict: "user_id,device_ref" });
    if (error) return { ok: false, message: savedError(error, "save ride device").error };
    revalidatePath("/ride/devices");
    return { ok: true, message: kind === "strap" ? `${label} is saved.` : `The tag ${label} is saved.` };
  } catch {
    return { ok: false, message: NO_SIGNAL };
  }
}
