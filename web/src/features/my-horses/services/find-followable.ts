import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type Followable = { id: string; name: string; barn_name: string | null };
const MOST = 5;

/** Horses this member can see with exactly this registered or barn name. More than one means ask which. */
export async function findFollowable(said: string): Promise<{ rows: Followable[]; failed: boolean }> {
  const name = said.trim().replace(/[\\%_]/g, "\\$&");
  const sb = await supabaseServer();
  const one = (column: "name" | "barn_name") => loadRows<Followable>(sb.from("animals").select("id,name,barn_name").ilike(column, name).limit(MOST));
  const [a, b] = await Promise.all([one("name"), one("barn_name")]);
  return { rows: [...new Map([...a.rows, ...b.rows].map((h) => [h.id, h])).values()], failed: a.state === "error" || b.state === "error" };
}
