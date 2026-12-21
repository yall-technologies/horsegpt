"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type ClientResult = { ok: true; message: string } | { ok: false; message: string };

export async function saveClientAction(_: ClientResult | null, form: FormData): Promise<ClientResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const client = String(form.get("clientUuid") ?? "");
  const role = String(form.get("roleKind") ?? "");
  if (!client || !["vet", "farrier", "trainer", "hauler"].includes(role)) {
    return { ok: false, message: "Add a client and a role." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_pro_clients").insert({
    pro_id: me.userId, client_uuid: client, role_kind: role, claim_status: "unclaimed", status: "active",
  });
  if (error) return { ok: false, message: "The client didn't save. Try again." };
  revalidatePath("/pro");
  return { ok: true, message: "Client saved." };
}
