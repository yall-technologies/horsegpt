"use server";
import { revalidatePath } from "next/cache";
import { confirmAction, cancelAction, undoAction, getLogRow, type Outcome, type LogRow } from "@/lib/agent/engine";

// Buttons on "do it for me" cards (chat and the AI activity page).
const done = (o: Outcome) => { revalidatePath("/ai/activity"); return o; };
export async function confirmAgent(id: string): Promise<Outcome> { return done(await confirmAction(id)); }
export async function cancelAgent(id: string): Promise<Outcome> { return done(await cancelAction(id)); }
export async function undoAgent(id: string): Promise<Outcome> { return done(await undoAction(id)); }
export async function readAgent(id: string): Promise<Pick<LogRow, "id" | "action" | "risk" | "status" | "summary" | "result" | "error" | "created_at"> | null> {
  const r = await getLogRow(id);
  return r ? { id: r.id, action: r.action, risk: r.risk, status: r.status, summary: r.summary, result: r.result, error: r.error, created_at: r.created_at } : null;
}
