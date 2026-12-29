import "server-only";
import type { supabaseService } from "@core/supabase/service";

type Service = NonNullable<ReturnType<typeof supabaseService>>;

/** Saves facts in one call (svc_facts_record) and says how many were kept. ownData: read from our own results, not from a web page. */
export async function recordFacts(sb: Service, facts: Record<string, unknown>[], ownData: boolean): Promise<number> {
  if (!facts.length) return 0;
  const { data, error } = await sb.rpc("svc_facts_record", { p_facts: facts, p_own_data: ownData });
  if (error) { console.error("horse wiki save facts", error.message); return 0; }
  const rows = (data ?? []) as { fact_id: string | null; problem: string | null }[];
  for (const r of rows) if (r.problem) console.error("horse wiki save fact", r.problem);
  return rows.filter((r) => r.problem === null).length;
}
