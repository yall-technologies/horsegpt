import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { HistoryRow } from "../domain/history";
import { namesOf } from "./names";

const COLUMNS = "id,record_id,action,reason,before,changed_by,changed_at,put_back_at";
type Raw = Omit<HistoryRow, "who"> & { changed_by: string | null };

async function withNames(read: Loaded<Raw>): Promise<Loaded<HistoryRow>> {
  const names = await namesOf(read.rows.map((r) => r.changed_by));
  return { ...read, rows: read.rows.map(({ changed_by, ...r }) => ({ ...r, who: (changed_by && names.get(changed_by)) || null })) };
}

/** What one record said before each change, newest change first. */
export async function recordChanges(recordId: string, most: number): Promise<Loaded<HistoryRow>> {
  const sb = await supabaseServer();
  return withNames(await loadRows<Raw>(sb.from("care_record_history").select(COLUMNS).eq("record_id", recordId).order("changed_at", { ascending: false }).limit(most)));
}

/** Records taken off one horse that nobody has put back. */
export async function removedRecords(animalId: string, most: number): Promise<Loaded<HistoryRow>> {
  const sb = await supabaseServer();
  return withNames(await loadRows<Raw>(sb.from("care_record_history").select(COLUMNS).eq("animal_id", animalId).eq("action", "removed").is("put_back_at", null)
    .order("changed_at", { ascending: false }).limit(most)));
}
