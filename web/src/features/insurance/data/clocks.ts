import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Clock } from "../domain/clock";
import { SHOWN } from "../config/cover-limits";

type Row = { id: string; policy_id: string; what: string; started_at: string; due_at: string; agent_told_at: string | null };

/** The clocks still running on these policies, the one that ends first on top. */
export async function openClocks(policyIds: string[]): Promise<{ failed: boolean; clocks: Clock[]; now: number }> {
  const now = Date.now();
  if (!policyIds.length) return { failed: false, clocks: [], now };
  const { sb } = await db();
  const r = await loadRows<Row>(sb.from("stablecover_clocks").select("id,policy_id,what,started_at,due_at,agent_told_at").in("policy_id", policyIds).is("told_at", null).is("closed_at", null).order("due_at").limit(SHOWN.clocks));
  return { failed: r.state !== "ok", now, clocks: r.rows.map((c) => ({ id: c.id, policyId: c.policy_id, what: c.what, startedAt: c.started_at, dueAt: c.due_at, agentTold: c.agent_told_at !== null })) };
}
