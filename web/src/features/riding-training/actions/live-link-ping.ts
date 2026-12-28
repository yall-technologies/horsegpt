"use server";
import { MAX_LATITUDE, MAX_LONGITUDE } from "@core/config/units";
import { pingLiveLink } from "../data/live-link";

/** over: the link has ended, so the phone stops sending. */
export async function liveLinkPingAction(lat: number, lng: number, battery: number | null): Promise<{ over: boolean }> {
  if (!(Math.abs(lat) <= MAX_LATITUDE && Math.abs(lng) <= MAX_LONGITUDE)) return { over: false };
  const level = typeof battery === "number" && Number.isFinite(battery) ? Math.round(battery) : null;
  return { over: (await pingLiveLink(lat, lng, level)) === "over" };
}
