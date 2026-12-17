"use server";
import { revalidatePath } from "next/cache";
import { feedUrl, webcalUrl } from "@/lib/barn-team";
import { createFeed, revokeFeed } from "@/lib/data/barn-team";
import { supabaseConfig } from "@/lib/env";

// Calendar link for Google / Apple Calendar. The secret is shown once, right after it is made: only a hash is kept.
export type FeedResult = { ok: boolean; message: string; url?: string; webcal?: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const str = (f: FormData, k: string, max = 60) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function createFeedAction(_: FeedResult | null, f: FormData): Promise<FeedResult> {
  try {
    const barn = str(f, "barn", 40);
    const r = await createFeed(str(f, "label", 60) || null, isUuid(barn) ? barn : null);
    if (!r.ok) return { ok: false, message: r.error };
    const url = feedUrl(supabaseConfig().url, r.token);
    revalidatePath("/settings");
    return { ok: true, message: "Calendar link is on. Copy it now: for safety we can't show it again.", url, webcal: webcalUrl(url) };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function revokeFeedAction(_: FeedResult | null, f: FormData): Promise<FeedResult> {
  try {
    const id = str(f, "id", 40);
    if (!isUuid(id)) return { ok: false, message: "That link isn't there any more." };
    const r = await revokeFeed(id);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/settings");
    return { ok: true, message: "Calendar link turned off. Calendars that use it stop updating." };
  } catch { return { ok: false, message: OFFLINE }; }
}
