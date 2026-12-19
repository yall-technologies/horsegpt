import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "@/lib/data/safe";

// Which child riders have the parent's AI-training yes (migration 20261217210000).
export async function childTrainingYes(): Promise<Set<string>> {
  const r = await loadRows<{ child_id: string }>((await supabaseServer()).rpc("my_children_ai_training"));
  return new Set(r.rows.map((x) => x.child_id));
}
