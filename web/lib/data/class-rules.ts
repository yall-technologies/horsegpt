import "server-only";
import { call, type Src } from "@/lib/data/results-read";

// The rules of each class at one event, as its sources state them. Function: web/supabase/yalls-backend/20261224_records_15_class_rules.sql.

export type ClassRule = { kind: string; label: string; says: string; source: string; source_url: string | null };
export type ClassRules = { class_name: string; rules: ClassRule[]; missing: { kind: string; label: string; ask: string }[] };

/** By class name. Empty when the event has no classes we can read, or the lookup isn't installed yet. */
export async function classRules(src: Src, ref: string): Promise<Map<string, ClassRules>> {
  if (src !== "barrel") return new Map();
  const r = await call<ClassRules>("horsegpt_class_rules", { p_src: src, p_ref: ref.slice(0, 120) });
  return new Map(r.ok ? r.data.map((c) => [c.class_name, c]) : []);
}
