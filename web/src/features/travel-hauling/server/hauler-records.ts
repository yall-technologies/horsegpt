import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { HaulerFacts } from "../domain/hauler-record";

export type HaulerRecord = HaulerFacts & { userId: string; usdot: string; proven: boolean; checkedAt: string };
type Row = { user_id: string; usdot_number: string; legal_name: string; base_state: string | null; company_active: boolean; for_hire: boolean;
  insured_cents: number; required_cents: number; proven: boolean; checked_at: string };

/** The checked USDOT records of these members. The database shows other people's only when the number was proven to be theirs. */
export async function haulerRecords(userIds: string[]): Promise<Map<string, HaulerRecord>> {
  const ids = [...new Set(userIds)];
  if (!ids.length) return new Map();
  const sb = await supabaseServer();
  const { data } = await sb.from("hauler_records").select("*").in("user_id", ids);
  return new Map(((data ?? []) as Row[]).map((r) => [r.user_id, {
    userId: r.user_id, usdot: r.usdot_number, legalName: r.legal_name, state: r.base_state, companyActive: r.company_active, forHire: r.for_hire,
    insuredCents: Number(r.insured_cents), requiredCents: Number(r.required_cents), proven: r.proven, checkedAt: r.checked_at,
  }]));
}
