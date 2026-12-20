"use server";
import { revalidatePath } from "next/cache";
import { getCalendarItem } from "../data/calendar-read";
import { closeCalendarItem } from "../data/calendar-write";

export async function closeItemAction(f: FormData): Promise<void> {
  const id = String(f.get("id") ?? "").trim();
  const item = await getCalendarItem(id);
  if (!item) return;
  const status = String(f.get("status") ?? "") === "skipped" ? "skipped" : "done";
  await closeCalendarItem(item, status);
  for (const p of ["/today", "/calendar", "/reminders", "/care"]) revalidatePath(p);
}
