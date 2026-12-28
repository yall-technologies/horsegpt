"use server";
import { revalidatePath } from "next/cache";
import { stopLiveLink } from "../data/live-link";

export async function liveLinkStopAction(): Promise<{ ok: boolean }> {
  try {
    const ok = await stopLiveLink();
    revalidatePath("/ride/safety");
    return { ok };
  } catch { return { ok: false }; }
}
