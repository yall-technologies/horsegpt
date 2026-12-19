import "server-only";
import { supabaseServer } from "@core/supabase/server";

type In = Record<string, string | number | boolean | string[] | null>;
const RPC = { preset: "helper_preset_save", rule: "fact_rules_save", word: "word_save", fix: "horse_fix_settle" } as const;

// My Horses Admin Studio saves (W10). The database checks the admin and writes the audit row.
export async function adminTool(tool: keyof typeof RPC, args: In): Promise<string | null> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc(RPC[tool], args);
  if (!error) return null;
  return /Admins only/.test(error.message) ? "Only admins can change this." : /check|violates|invalid/i.test(error.message) ? "Check the values and try again." : "That didn't save. Try again.";
}
