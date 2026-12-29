"use server";
import type { LogRow } from "../domain/agent-engine-shared";
import { getLogRow } from "../services/get-log-row";

export async function readAgent(id: string): Promise<Pick<LogRow, "id" | "action" | "risk" | "status" | "summary" | "result" | "error" | "created_at" | "decided_at"> | null> {
  const r = await getLogRow(id);
  return r ? { id: r.id, action: r.action, risk: r.risk, status: r.status, summary: r.summary, result: r.result, error: r.error, created_at: r.created_at, decided_at: r.decided_at } : null;
}
