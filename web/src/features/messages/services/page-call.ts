import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

// Reads one page-messages function as rows (missing function or switch -> state "missing"; refusals -> empty rows).
export async function pageRows<T>(fn: string, page: string): Promise<Loaded<T>> {
  const sb = await supabaseServer();
  return loadRows<T>(sb.rpc(fn, { p_page: page }));
}
