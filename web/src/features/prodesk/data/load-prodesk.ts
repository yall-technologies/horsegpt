import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { memberHandles } from "@/lib/data/handles";
import { clientsForRole, unclaimedCount, type ClientRow, type ProRole } from "../domain/client-desk";

type DbRow = { id: string; client_uuid: string; role_kind: ProRole; claim_status: string };

export async function loadProDesk() {
  const me = await getMe();
  const sb = await supabaseServer();
  const rows = await loadRows<DbRow>(
    sb.from("lane2_pro_clients").select("id,client_uuid,role_kind,claim_status").eq("status", "active"),
  );
  const clients: ClientRow[] = rows.rows.map((row) => ({
    clientUuid: row.client_uuid, roleKind: row.role_kind, claimed: row.claim_status === "claimed",
  }));
  const first = rows.rows[0] ?? null;
  let claimToken: string | null = null;
  if (first?.claim_status === "unclaimed") {
    const { data } = await sb.rpc("lane2_claim_invite", { p_kind: "pro", p_id: first.id });
    claimToken = typeof data === "string" ? data : null;
  }
  const handles = await memberHandles(rows.rows.map((r) => r.client_uuid));
  const people = rows.rows.map((r) => ({ id: r.id, role: r.role_kind, handle: handles.get(r.client_uuid) ?? null }));
  return {
    me, first, people, claimToken, clients,
    open: unclaimedCount(clients),
    farriers: clientsForRole(clients, "farrier"),
    failed: rows.state === "error",
  };
}
