"use server";
import { revalidatePath } from "next/cache";
import { feedUrl, webcalUrl } from "@/lib/barn-team";
import { createFeed } from "@/lib/data/barn-team";
import { supabaseConfig } from "@core/config/env";
import { FeedResult, isUuid } from "../domain/feed-actions-shared";
import { OFFLINE, str } from "../domain/form-helpers";

const BARE_40 = 40;
const BARE_60 = 60;
export async function createFeedAction(_: FeedResult | null, f: FormData): Promise<FeedResult> {
  try {
    const barn = str(f, "barn", BARE_40);
    const r = await createFeed(str(f, "label", BARE_60) || null, isUuid(barn) ? barn : null);
    if (!r.ok) return { ok: false, message: r.error };
    const url = feedUrl(supabaseConfig().url, r.token);
    revalidatePath("/settings");
    return { ok: true, message: "Calendar link is on. Copy it now: for safety we can't show it again.", url, webcal: webcalUrl(url) };
  } catch { return { ok: false, message: OFFLINE }; }
}
