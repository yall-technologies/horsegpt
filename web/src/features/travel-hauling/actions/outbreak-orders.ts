"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isState } from "@/lib/travel/states";
import { saveOutbreakOrder } from "../data/outbreak-orders";
import { text, uuidOrNull, type FormResult } from "../domain/form";
import { readOrder } from "../domain/outbreak-form";

/** Staff only; the database checks it again. */
export async function saveOutbreakOrderAction(_: FormResult, f: FormData): Promise<FormResult> {
  if (!(await getMe())?.isAdmin) return { ok: false, message: "Only staff can change an outbreak order." };
  const id = uuidOrNull(f, "order"), state = text(f, "state");
  if (!id && !isState(state)) return { ok: false, message: "Pick a state." };
  const order = readOrder(f);
  if (typeof order === "string") return { ok: false, message: order };
  const r = await saveOutbreakOrder(id, id ? order : { ...order, state });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/travel/entry-rules");
  return { ok: true, message: "Saved." };
}
