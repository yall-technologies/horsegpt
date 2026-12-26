"use server";
import { revalidatePath } from "next/cache";
import { MS_PER_MINUTE } from "@core/config/units";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { loadRideRules } from "../data/load-rules";
import { keepCheckin, myCheckin, safetyExtend } from "../data/safety";
import { MINUTES_PER_HOUR } from "../domain/measures";

const MINUTES_CHARS = 5;

/** More time on the open check-in, from the later of now and the time already set. */
export async function safetyExtendAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const [c, rules] = await Promise.all([myCheckin(), loadRideRules()]);
    if (!c) return { ok: false, message: "No check-in is running." };
    const more = Number(str(f, "more", MINUTES_CHARS));
    if (!(more > 0 && more <= rules.checkinMaxHours * MINUTES_PER_HOUR)) return { ok: false, message: "Pick how much longer." };
    const backAt = new Date(Math.max(Date.now(), Date.parse(c.backAt)) + more * MS_PER_MINUTE).toISOString();
    const r = await safetyExtend(c.id, backAt);
    if (!r.ok) return { ok: false, message: r.error };
    await keepCheckin(c.id, backAt, rules.checkinMaxHours);
    revalidatePath("/ride/safety");
    revalidatePath("/ride/track");
    return { ok: true, message: "Your new time is set." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
