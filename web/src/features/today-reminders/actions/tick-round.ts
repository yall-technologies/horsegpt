"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { tick } from "@/lib/data/barn";
import { OFFLINE } from "../domain/action-result";
import { OFF_NOTE, todayOn } from "../data/today-on";

const KEY_MAX = 40;
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const refresh = () => { for (const p of ["/barn", "/barn/checklists", "/today"]) revalidatePath(p); };

export async function tickRoundAction(list: string, key: string, on: boolean, different = false): Promise<{ ok: boolean; message: string }> {
  try {
    if (!(await todayOn())) return { ok: false, message: OFF_NOTE };
    if (!isUuid(list) || !new RegExp(`^[A-Za-z0-9_-]{1,${KEY_MAX}}$`).test(key)) return { ok: false, message: "That item is gone." };
    const today = todayIn(await getTz());
    const r = await tick(list, key, today, on, different);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: on ? "Ticked." : "Unticked." };
  } catch {
    return { ok: false, message: OFFLINE };
  }
}
