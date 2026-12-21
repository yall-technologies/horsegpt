import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PAGE = 100;

export async function listNudges() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; href: string | null; card_title: string | null }>(
    sb.from("proactive_nudges").select("id, href, card_title").eq("status", "queued").limit(PAGE),
  );
}
