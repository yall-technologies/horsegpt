import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { PAPERS } from "../config/limits";
import type { FormLine } from "../domain/form-lines";

export type PapersOverview = { waiting: number; oldest_waiting: string | null; reading: number; stuck: number; to_check: number; read_7d: number; failed_7d: number; fixed_7d: number };
export type StuckPaper = { job_id: string; kind: string; mime_type: string | null; size_bytes: number | null; attempts: number; error: string | null; finished_at: string | null };
export type PaperForm = { id: string; record_type: string; name: string; version: number; active: boolean; fields: FormLine[] };
export type PaperKind = { code: string; label: string };

export async function readOverview() {
  const sb = await supabaseServer();
  return loadRows<PapersOverview>(sb.rpc("admin_papers_overview"));
}

export async function readStuck() {
  const sb = await supabaseServer();
  return loadRows<StuckPaper>(sb.rpc("admin_failed_uploads", { p_limit: PAPERS.stuck }));
}

export async function readForms() {
  const sb = await supabaseServer();
  return loadRows<PaperForm>(sb.from("format_profiles").select("id, record_type, name, version, active, fields").order("name").limit(PAPERS.forms));
}

export async function readKinds() {
  const sb = await supabaseServer();
  return loadRows<PaperKind>(sb.from("record_types").select("code, label").order("label").limit(PAPERS.kinds));
}
