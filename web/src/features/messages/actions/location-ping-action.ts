"use server";
import { isUuid } from "../domain/is-uuid";
import { locationTool } from "../services/location-tool";

// The phone's newest spot for my live location. Answers false once the share has ended, so the phone stops.
export async function locationPingAction(messageId: string, lat: number, lng: number): Promise<boolean> {
  if (!isUuid(messageId) || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  const r = await locationTool("update", messageId, { lat, lng });
  return r.ok && r.data === true;
}
