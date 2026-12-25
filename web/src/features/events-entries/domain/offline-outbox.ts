import { SHOWDAY_LIMITS } from "../config/showday-limits.ts";

export type OutboxRow = { id: string; routeKey: string; payload: string; status: "queued" | "synced"; showId?: string };

export function queueOffline(rows: readonly OutboxRow[], next: OutboxRow): OutboxRow[] {
  return [...rows, { ...next, status: "queued" }];
}

export function offlinePill(online: boolean, queued: number): string | null {
  if (online && queued === 0) return null;
  return SHOWDAY_LIMITS.savedOnPhone;
}

export function markSynced(rows: readonly OutboxRow[]): OutboxRow[] {
  return rows.map((row) => ({ ...row, status: "synced" }));
}
