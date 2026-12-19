"use server";
import { isUuid } from "../domain/is-uuid";
import { checkinTool } from "../services/checkin-tool";

// My newest spot for a running Check In (the contact sees it only if I miss it).
export async function checkinPingAction(id: string, lat: number, lng: number): Promise<void> {
  if (!isUuid(id) || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
  await checkinTool("ping", id, { lat, lng });
}
