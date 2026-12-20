"use server";
import { revalidatePath } from "next/cache";
import { isYmd } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { getCalendarItem } from "../data/calendar-read";
import { moveCalendarItem } from "../data/calendar-write";

export async function moveItemAction(f: FormData): Promise<void> {
  const id = String(f.get("id") ?? "").trim();
  const to = String(f.get("to") ?? "").trim();
  const item = await getCalendarItem(id);
  if (!item || !isYmd(to)) return;
  await moveCalendarItem(item, to, await getTz());
  for (const p of ["/today", "/calendar", "/reminders", "/care"]) revalidatePath(p);
}
