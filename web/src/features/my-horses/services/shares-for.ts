import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Shares } from "../domain/ownership-types";

// Owners, real shares through companies, and the waiting change for one horse or page.
export async function sharesFor(kind: "horse" | "page", id: string): Promise<Shares | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("shares_for", { p_kind: kind, p_id: id });
  return error || !data ? null : (data as Shares);
}

