"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type ClientResult = { ok: true; message: string } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveClientAction(_: ClientResult | null, form: FormData): Promise<ClientResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const client = String(form.get("clientUuid") ?? "").trim();
  const role = String(form.get("roleKind") ?? "");
  if (!UUID_RE.test(client) || !["vet", "farrier", "trainer", "hauler"].includes(role)) {
    return { ok: false, message: "Add a valid client UUID and a role." };
  }
  if (client.toLowerCase() === me.userId.toLowerCase()) {
    return { ok: false, message: "Use a client's UUID, not your own account ID." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_pro_clients").insert({
    pro_id: me.userId, client_uuid: client, role_kind: role, claim_status: "unclaimed", status: "active",
  });
  if (error) return { ok: false, message: "The client didn't save. Try again." };
  revalidatePath("/pro");
  return { ok: true, message: "Client saved." };
}
