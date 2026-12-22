import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PAGE = 100;

export async function listNotebooks() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; title: string; visibility: string }>(
    sb.from("knowledge_notebooks").select("id, title, visibility").limit(PAGE),
  );
}
