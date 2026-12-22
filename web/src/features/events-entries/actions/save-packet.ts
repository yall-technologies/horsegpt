"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { packetQr } from "../domain/entry-cart";
import type { SaveResult } from "./save-entry";

export async function savePacketAction(_: SaveResult | null, form: FormData): Promise<SaveResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const showId = String(form.get("showId") ?? "");
  const horseUuid = String(form.get("horseUuid") ?? "");
  if (!showId || !horseUuid) return { ok: false, message: "Open a show and horse before saving the packet." };
  const qr = packetQr(horseUuid);
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_packets").insert({
    rider_id: me.userId, show_id: showId, qr_payload: qr, offline_json: { horseUuid }, sync_status: "saved_on_phone",
  });
  if (error) return { ok: false, message: "The packet didn't save. Try again." };
  const { error: outboxError } = await sb.from("lane2_outbox").insert({
    rider_id: me.userId, route_key: "packet", payload_json: { qr }, status: "synced",
  });
  if (outboxError) return { ok: false, message: "Packet saved, but sync outbox failed. Retry." };
  revalidatePath("/showday/packet");
  return { ok: true, message: "Packet saved." };
}
