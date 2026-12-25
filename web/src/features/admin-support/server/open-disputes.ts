import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

export type OpenDispute = { id: string; animal_id: string; opened_by: string; reason: string; created_at: string; horse: string | null; member: string | null; member_no: number | null };
type Row = Pick<OpenDispute, "id" | "animal_id" | "opened_by" | "reason" | "created_at"> & { animals: { name: string } | null };

/** Ownership disputes still open, oldest first. The database lets only admins read other people's. */
export async function listOpenDisputes(): Promise<Loaded<OpenDispute>> {
  const sb = await supabaseServer();
  const open = await loadRows<Row>(sb.from("animal_disputes").select("id, animal_id, opened_by, reason, created_at, animals(name)").eq("status", "open").order("created_at"));
  const rows = await Promise.all(open.rows.map(async ({ animals, ...d }) => {
    const card = (await loadRows<{ display_name: string; member_no: number }>(sb.rpc("member_card", { p_user: d.opened_by }))).rows[0];
    return { ...d, horse: animals?.name ?? null, member: card?.display_name ?? null, member_no: card?.member_no ?? null };
  }));
  return { ...open, rows };
}
