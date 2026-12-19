import "server-only";
import { call } from "./call";

// Check In: start one with a contact and a time, send my latest spot, or close it as OK or cancelled
// (horsegpt.checkin_start, checkin_ping, checkin_close).
export function checkinTool(tool: "start" | "ping" | "ok" | "cancel", id: string, extra: { dueAt?: string; destination?: string; lat?: number; lng?: number } = {}) {
  if (tool === "start") {
    return call<string>("checkin_start", { p_contact: id, p_due_at: extra.dueAt, p_mode: extra.destination ? "destination" : "timer",
      p_destination: extra.destination ?? null });
  }
  if (tool === "ping") return call<null>("checkin_ping", { p_id: id, p_lat: extra.lat, p_lng: extra.lng });
  return call<null>("checkin_close", { p_id: id, p_ok: tool === "ok" });
}
