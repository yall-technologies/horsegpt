import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import { myOrgEvents } from "@/lib/data/producer";
import { isUuid } from "../domain/form";
import type { DivisionCheck, SheetRow } from "../domain/sheet-words";
import { readRows } from "./call";

const SHEET_LIMIT = 50;
const PAGE = 1000; // the most rows one read returns
const COLS = "id,event_id,uploaded_by,file_name,version,status,created_at,published_at,revoked_at,revoke_reason,rights_confirmed_at,rights_confirmed_name,replaces_upload_id";

export type Sheet = {
  id: string; event_id: string | null; uploaded_by: string; file_name: string | null; version: number; status: string; created_at: string;
  published_at: string | null; revoked_at: string | null; revoke_reason: string | null; rights_confirmed_at: string | null;
  rights_confirmed_name: string | null; replaces_upload_id: string | null;
};
export type SheetListRow = Sheet & { event_name: string | null; rows: number | null; problems: number | null };
export type RunEvent = { id: string; name: string };

/** Events whose results I can work with: mine, or where I'm the secretary or scorer. */
export async function eventsIRun(): Promise<{ events: RunEvent[]; failed: boolean }> {
  const r = await myOrgEvents();
  return { events: r.rows.filter((e) => ["owner", "secretary", "scorer"].includes(e.role)).map((e) => ({ id: e.id, name: e.name })), failed: r.state === "error" };
}

async function rowCount(id: string, problemsOnly: boolean): Promise<number | null> {
  const { sb } = await db();
  let q = sb.from("result_upload_rows").select("id", { count: "exact", head: true }).eq("upload_id", id);
  if (problemsOnly) q = q.or("issues.neq.{},match_status.eq.needs_review");
  const { count, error } = await q;
  return error ? null : count ?? 0;
}

export async function mySheets(events: RunEvent[]): Promise<Loaded<SheetListRow>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const ids = events.map((e) => e.id);
  const q = sb.from("result_uploads").select(COLS).order("created_at", { ascending: false }).limit(SHEET_LIMIT);
  const { data, error } = await (ids.length ? q.or(`uploaded_by.eq.${userId},event_id.in.(${ids.join(",")})`) : q.eq("uploaded_by", userId));
  const r = loaded((data ?? []) as Sheet[], error, "results sheets");
  const names = await eventNames(r.rows.map((s) => s.event_id));
  const rows = await Promise.all(r.rows.map(async (s) => {
    const [all, flagged] = await Promise.all([rowCount(s.id, false), rowCount(s.id, true)]);
    return { ...s, event_name: names.get(s.event_id ?? "") ?? null, rows: all, problems: flagged };
  }));
  return { rows, failed: r.failed };
}

async function eventNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const { sb } = await db();
  const want = [...new Set(ids.filter(isUuid))];
  if (!want.length) return new Map();
  const { data } = await sb.from("events").select("id,name").in("id", want);
  return new Map(((data ?? []) as RunEvent[]).map((e) => [e.id, e.name]));
}

/** One sheet I may see, whether I added it, and whether I may publish or take it back. */
export async function oneSheet(id: string) {
  const { sb, userId } = await db();
  if (!userId || !isUuid(id)) return { sheet: null, failed: false, mine: false, canRun: false, eventName: null };
  const { data, error } = await sb.from("result_uploads").select(COLS).eq("id", id).maybeSingle();
  const sheet = (data as Sheet | null) ?? null;
  if (!sheet) return { sheet, failed: Boolean(error), mine: false, canRun: false, eventName: null };
  const [run, names] = await Promise.all([
    sheet.event_id ? sb.rpc("can_run_event", { p_event: sheet.event_id }) : Promise.resolve({ data: false }),
    eventNames([sheet.event_id]),
  ]);
  return { sheet, failed: false, mine: sheet.uploaded_by === userId, canRun: Boolean(run.data), eventName: names.get(sheet.event_id ?? "") ?? null };
}

export async function sheetRows(id: string): Promise<Loaded<SheetRow>> {
  const { sb } = await db();
  const rows: SheetRow[] = [];
  // Every page is read: a problem on a late row must not be missed.
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb.from("result_upload_rows")
      .select("row_no,class_name,division,place,back_number,rider_name,horse_name,time_text,no_time_code,money_cents,issues,match_status")
      .eq("upload_id", id).order("row_no").range(from, from + PAGE - 1);
    const page = loaded((data ?? []) as SheetRow[], error, "results sheet rows");
    if (page.failed) return { rows, failed: true };
    rows.push(...page.rows);
    if (page.rows.length < PAGE) return { rows, failed: false };
  }
}

export const divisionChecks = (id: string) => readRows<DivisionCheck>("upload_payout_check", { p_upload: id });

export type PublicResult = {
  id: string; place: number | null; time_text: string | null; no_time_code: string | null; money_cents: number | string;
  rider_name: string | null; horse_name: string | null; status: string;
};
export async function sheetResults(id: string): Promise<Loaded<PublicResult>> {
  const { sb } = await db();
  const { data, error } = await sb.from("results").select("id,place,time_text,no_time_code,money_cents,rider_name,horse_name,status")
    .eq("upload_id", id).in("status", ["unofficial", "official", "corrected"]).order("class_id").order("place", { nullsFirst: false }).limit(PAGE);
  return loaded((data ?? []) as PublicResult[], error, "sheet results");
}
