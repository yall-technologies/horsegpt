"use server";
import { revalidatePath } from "next/cache";
import { NO_SIGNAL, checkHorse } from "../data/action-shared";
import { startLiveLink, type MyLiveLink } from "../data/live-link";

/** A new link; any older one stops. */
export async function liveLinkStartAction(horse: string): Promise<{ ok: true; link: MyLiveLink } | { ok: false; message: string }> {
  try {
    const h = await checkHorse(String(horse ?? ""));
    if (!h.ok) return h;
    const r = await startLiveLink(h.id);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/ride/safety");
    return { ok: true, link: r.id };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
