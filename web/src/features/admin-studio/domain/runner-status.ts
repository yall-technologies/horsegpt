import { evaluateHeartbeatStatus } from "../../../core/observability/commandCenterSnapshot.ts";

/** How the Mac Studio stands, judged by the age of its last report. A report saved days ago doesn't mean it is working. */
export function runnerStatus(row: { value?: unknown; updated_at?: string } | null, nowMs?: number): string {
  if (!row) return "no_heartbeat";
  const saved = row.value && typeof row.value === "object" ? (row.value as { last_heartbeat_iso?: unknown }).last_heartbeat_iso : null;
  return evaluateHeartbeatStatus(typeof saved === "string" ? saved : row.updated_at, nowMs).status;
}
