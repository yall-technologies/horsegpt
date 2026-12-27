"use server";
import { revalidatePath } from "next/cache";
import { saveRoadsideCard } from "../data/roadside";
import { isPhone, textOrNull, type FormResult } from "../domain/form";
import { ROADSIDE_MAX as MAX } from "../domain/roadside";

export async function saveRoadsideAction(_: FormResult, f: FormData): Promise<FormResult> {
  const phone = textOrNull(f, "plan_phone", MAX.phone);
  if (phone && !isPhone(phone)) return { ok: false, message: "That phone number doesn't look right." };
  const r = await saveRoadsideCard({
    plan_name: textOrNull(f, "plan_name", MAX.name), plan_phone: phone, plan_number: textOrNull(f, "plan_number", MAX.number),
    rig_words: textOrNull(f, "rig_words", MAX.rig), notes: textOrNull(f, "notes", MAX.notes),
  });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/travel/roadside");
  return { ok: true, message: "Saved. It shows at the top of this page." };
}
