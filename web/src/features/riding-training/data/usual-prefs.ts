import "server-only";
import { db } from "@core/data/db";

/** Which choices the member never picked, so they still follow Admin's starting value. Null when it couldn't be read. */
export async function usualPrefs(): Promise<{ restDays: boolean; visibility: boolean } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.from("ride_prefs").select("rest_days,visibility").eq("user_id", userId).maybeSingle();
  if (error) {
    console.error("[riding] usual prefs:", error.message);
    return null;
  }
  const r = data as { rest_days: number | null; visibility: string | null } | null;
  return { restDays: r?.rest_days == null, visibility: r?.visibility == null };
}
