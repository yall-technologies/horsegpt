import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { loadDaysheetRules } from "./load-daysheet-rules";

export type Reminder = { id: string; kind: string; title: string; event_id: string | null; occurs_at: string | null; due_at: string; status: string };

export async function myReminders(): Promise<Loaded<Reminder>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const rules = await loadDaysheetRules();
  return loadRows<Reminder>(sb.rpc("my_reminders", { p_limit: rules.upcomingLimit }));
}

export async function dismissReminder(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { sb } = await db();
  const { error } = await sb.rpc("reminder_dismiss", { p_id: id });
  if (!error) return { ok: true };
  const m = /HG_[A-Z_]+: (.+)$/.exec(error.message ?? "");
  return { ok: false, error: m?.[1] ?? "That didn't save. Check your signal and try again." };
}
