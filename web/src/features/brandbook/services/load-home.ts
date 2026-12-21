import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";

export type HomeRow = { id: string; label: string };
export type HomeData = {
  animalUuid: string; title: string; claimed: boolean; claimToken: string | null; rows: HomeRow[];
};

const AX_P001 = "a0000001-0000-4000-8000-00000000a001";

export async function loadHome(): Promise<HomeData> {
  const sb = await supabaseServer();
  const { data } = await sb.from("animals").select("id, name, barn_name, claim_status").limit(LIST.rows);
  const first = (data ?? [])[0] as { id: string; name: string; barn_name: string | null; claim_status?: string } | undefined;
  const rows = ((data ?? []) as { id: string; name: string; barn_name: string | null }[]).map((r) => ({
    id: r.id, label: r.barn_name ? `${r.barn_name} (${r.name})` : r.name,
  }));
  return {
    animalUuid: first?.id ?? AX_P001,
    title: first?.barn_name || first?.name || "Unclaimed horse",
    claimed: Boolean(first) && first?.claim_status !== "unclaimed",
    claimToken: !first || first.claim_status === "unclaimed" ? "invite" : null,
    rows,
  };
}
