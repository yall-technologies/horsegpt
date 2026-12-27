"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { CHECKIN_COOKIE, myCheckin, safetyDone } from "../data/safety";
import { NO_SIGNAL, type FormResult } from "../data/action-shared";

export async function safetyDoneAction(_: FormResult, _f: FormData): Promise<FormResult> {
  void _f;
  try {
    const c = await myCheckin();
    const jar = await cookies();
    if (!c) { jar.delete(CHECKIN_COOKIE); return { ok: true, message: "No check-in was running." }; }
    const r = await safetyDone(c.id);
    // Still open for the people watching, so this phone keeps it and the rider can tap again.
    if (r.end === "failed") return { ok: false, message: `${r.error} Your check-in is still on.` };
    jar.delete(CHECKIN_COOKIE);
    revalidatePath("/ride/safety");
    revalidatePath("/ride/track");
    return r.end === "closed" ? { ok: true, message: "Glad you're back safe. Your watchers can no longer see your location." } : { ok: true, message: `${r.error} We've cleared it from this phone.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
