import "server-only";
import { call } from "./call";

type Spot = { lat: number; lng: number };

// Share a pin or live location, move a live one, or stop it now (horsegpt.dm_location_share, dm_location_update,
// dm_location_stop). Stopping deletes its points at once.
export function locationTool(tool: "share" | "update" | "stop", id: string, spot: Spot | null, extra: { label?: string; minutes?: number | null; clientId?: string | null } = {}) {
  if (tool === "share") {
    return call<string>("dm_location_share", { p_thread: id, p_lat: spot?.lat, p_lng: spot?.lng, p_label: extra.label ?? null,
      p_minutes: extra.minutes ?? null, p_client_id: extra.clientId ?? null });
  }
  if (tool === "update") return call<boolean>("dm_location_update", { p_message: id, p_lat: spot?.lat, p_lng: spot?.lng });
  return call<null>("dm_location_stop", { p_message: id });
}
