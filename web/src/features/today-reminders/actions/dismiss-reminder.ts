"use server";
import { revalidatePath } from "next/cache";
import { dismissReminder } from "../data/reminders-data";
import { parseDismiss } from "../domain/reminder-parse";
import { OFFLINE } from "../domain/action-result";

export type Result = { ok: boolean; message: string };

export async function dismissAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const parsed = parseDismiss(String(f.get("id") ?? ""));
    if (!parsed.ok) return parsed;
    const r = await dismissReminder(parsed.value.id);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/reminders");
    return { ok: true, message: "Dismissed." };
  } catch { return { ok: false, message: OFFLINE }; }
}
