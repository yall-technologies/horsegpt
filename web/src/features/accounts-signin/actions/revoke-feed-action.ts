"use server";
import { revalidatePath } from "next/cache";
import { revokeFeed } from "@/lib/data/barn-team";
import { FeedResult, isUuid } from "../domain/feed-actions-shared";
import { OFFLINE, str } from "../domain/form-helpers";

const BARE_40 = 40;
export async function revokeFeedAction(_: FeedResult | null, f: FormData): Promise<FeedResult> {
  try {
    const id = str(f, "id", BARE_40);
    if (!isUuid(id)) return { ok: false, message: "That link isn't there any more." };
    const r = await revokeFeed(id);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/settings");
    return { ok: true, message: "Calendar link turned off. Calendars that use it stop updating." };
  } catch { return { ok: false, message: OFFLINE }; }
}
