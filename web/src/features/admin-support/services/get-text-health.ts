import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type TextHealth = {
  delivered: number; failed: number; sending: number; over_limit: boolean; hours: number; limit_percent: number; ever: boolean;
  reasons: { code: number | null; texts: number }[];
};

/** How texts did lately. null means it couldn't load. */
export async function getTextHealth(): Promise<TextHealth | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_text_health");
  return error ? null : (data as TextHealth);
}
