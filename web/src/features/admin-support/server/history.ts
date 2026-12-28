import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { dayAfter, dayStart, isId } from "../domain/history-words";
import type { ExportRow } from "../domain/history-words";
import { memberNames } from "./admin";

export type HistoryRow = ExportRow & { id: number; actor: string | null };
export type HistoryFilter = { q: string; who: string; kind: string; from: string; to: string; before: number | null };
export const HISTORY_PAGE = 50;

export async function historyPage(f: HistoryFilter) {
  const sb = await supabaseServer();
  return loadRows<HistoryRow>(sb.rpc("admin_history", {
    p_text: f.q || null, p_actor: f.who || null, p_kind: f.kind || null, p_target: null,
    p_from: f.from ? dayStart(f.from) : null, p_to: f.to ? dayStart(dayAfter(f.to)) : null,
    p_before_id: f.before, p_limit: HISTORY_PAGE,
  }));
}

export async function historyStaff() {
  const sb = await supabaseServer();
  return loadRows<{ user_id: string; name: string }>(sb.rpc("admin_list_admins"));
}

/** Names for the member numbers inside history entries, so no screen or file shows a record number. */
export async function historyNames(rows: ExportRow[]): Promise<Map<string, string>> {
  const ids = rows.flatMap((r) => [
    r.target_kind === "member" ? r.target_id : null,
    ...[r.was, r.became].map((v) => (v as { assigned_to?: unknown } | null)?.assigned_to),
  ]).filter((v): v is string => isId(v));
  const found = await memberNames(ids);
  return new Map([...found].map(([id, m]) => [id, m.name]));
}
