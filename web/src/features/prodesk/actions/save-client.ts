"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { findMembers } from "@/lib/data/profiles";

export type ClientResult = { ok: true; message: string } | { ok: false; message: string };

export async function saveClientAction(_: ClientResult | null, form: FormData): Promise<ClientResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const handle = String(form.get("clientHandle") ?? "").trim();
  const role = String(form.get("roleKind") ?? "");
  if (!handle || !["vet", "farrier", "trainer", "hauler"].includes(role)) {
    return { ok: false, message: "Pick the client by name first." };
  }
  const found = await findMembers(handle);
  const client = found.rows.find((m) => m.handle === handle)?.user_id;
  if (!client) return { ok: false, message: "That member wasn't found. Search the name again." };
  if (client === me.userId) return { ok: false, message: "That's you. Pick a client." };
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_pro_clients").insert({
    pro_id: me.userId, client_uuid: client, role_kind: role, claim_status: "unclaimed", status: "active",
  });
  if (error) return { ok: false, message: "The client didn't save. Try again." };
  revalidatePath("/pro");
  return { ok: true, message: "Client saved." };
}
