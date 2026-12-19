import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { Loaded, state } from "../domain/wiki-data-shared";

export type WikiStats = { facts: number; horses: number; people: number; events: number; from_our_data: number; open_reviews: number };

export async function wikiStats(): Promise<Loaded<WikiStats | null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("wiki_stats");
  if (error) { console.error("wiki stats", error.message); return { state: state(error), data: null }; }
  const r = ((data ?? []) as Record<string, unknown>[])[0] ?? {};
  const n = (k: string) => Number(r[k] ?? 0);
  return { state: "ok", data: { facts: n("facts"), horses: n("horses"), people: n("people"), events: n("events"), from_our_data: n("from_our_data"), open_reviews: n("open_reviews") } };
}
