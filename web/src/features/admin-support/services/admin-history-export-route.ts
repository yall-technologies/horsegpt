import "server-only";
import { csvLine } from "@/lib/expense-csv";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { requireApiAdmin, textDenied } from "@core/supabase/api-guard";
import { supabaseServer } from "@core/supabase/server";
import { dayAfter, dayStart, EXPORT_HEAD, exportCells, isDay, type ExportRow } from "../domain/history-words";
import { plainRefusal } from "../domain/plain-refusal";
import { historyNames } from "../server/history";

const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const SERVER_ERROR = 500;
const API_ROW_CAP = 1000; // the data service never answers with more rows than this (max_rows), so a full answer may be cut short

const refuse = (status: number, message: string) => new Response(message, { status, headers: { "Cache-Control": "private, no-store" } });

export async function adminHistoryExport(request: Request): Promise<Response> {
  const gate = await requireApiAdmin();
  if (gate.denied) return gate.denied.status === 401 ? textDenied(401, "Sign in first.") : textDenied(FORBIDDEN, "Not allowed");
  const asked = new URL(request.url).searchParams;
  const from = asked.get("from");
  const to = asked.get("to");
  const reason = (asked.get("reason") ?? "").trim().slice(0, 500);
  if (!isDay(from) || !isDay(to) || to < from) return refuse(BAD_REQUEST, "Pick a first day and a last day, with the first day no later than the last.");
  const min = await readAuditReasonMin();
  if (reason.length < min) return refuse(BAD_REQUEST, `Write a reason of at least ${min} letters. It goes in the history.`);

  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_history_export", { p_from: dayStart(from), p_to: dayStart(dayAfter(to)), p_reason: reason });
  if (error) {
    const said = error.message;
    const status = said.includes("HG_OWNER_ONLY") ? FORBIDDEN : /HG_(REASON|BAD_VALUE)/.test(said) ? BAD_REQUEST : SERVER_ERROR;
    return refuse(status, status === SERVER_ERROR ? "The file could not be made. Try again." : plainRefusal(said));
  }
  const rows = (data ?? []) as ExportRow[];
  if (rows.length >= API_ROW_CAP) return refuse(BAD_REQUEST, "That is too many entries for one file. Pick fewer days and save again.");
  const names = await historyNames(rows);
  const csv = [EXPORT_HEAD, ...rows.map((r) => exportCells(r, names))].map(csvLine).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="horsegpt-history-${from}-to-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
