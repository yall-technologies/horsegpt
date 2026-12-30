import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type PaperFact = { fact_id: string; upload_id: string | null; field: string; value: string; status: "current" | "disputed" | "not_chosen" | "replaced"; source_kind: string; file_name: string | null; quote: string | null; report_date: string | null };

/** What the member's papers say about one horse, with the file each line came from. Row security decides what they see. */
export async function paperFacts(horseId: string): Promise<Loaded<PaperFact>> {
  const sb = await supabaseServer();
  const r = await loadRows<PaperFact>(sb.rpc("fact_sources", { p_subject_kind: "animal", p_subject_id: horseId }));
  return { ...r, rows: r.rows.filter((f) => f.source_kind === "upload" && f.status !== "replaced") };
}
