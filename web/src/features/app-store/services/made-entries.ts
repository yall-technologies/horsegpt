import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Entry } from "../domain/blocks";

const PAGE = 1000;

/** Every entry this member saved in one app, newest first. Row security answers with theirs only. */
export async function allMadeEntries(app: string): Promise<Loaded<Entry>> {
  const sb = await supabaseServer();
  const rows: Entry[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = await loadRows<Entry>(sb.from("mini_app_entries").select("id,data,created_at,updated_at").eq("mini_app_id", app)
      .order("created_at", { ascending: false }).order("id").range(from, from + PAGE - 1));
    if (page.state !== "ok") return { rows: [], state: page.state };
    rows.push(...page.rows);
    if (page.rows.length < PAGE) return { rows, state: "ok" };
  }
}
