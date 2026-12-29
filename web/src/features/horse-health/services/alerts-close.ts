import "server-only";
import { alertsForStates, memberState } from "@/lib/data/health";
import { getSettings } from "@/lib/data/riding";
import { statesNear } from "@/lib/outbreak";
import { healthNumbers } from "../data/numbers";
import { nearAlerts } from "../domain/near-alerts";

/** Reports of sick horses near the member's barn. The barn's place is the one they saved for the weather. */
export async function alertsClose() {
  const [state, settings, n] = await Promise.all([memberState(), getSettings(), healthNumbers()]);
  if (!state) return { rows: [], failed: false, knowsPlace: Boolean(settings.barn) };
  const read = await alertsForStates(statesNear(state), n.health_alert_days);
  return { rows: nearAlerts(read.rows, settings.barn ? { lat: settings.barn.lat, lng: settings.barn.lon } : null, state, n.health_alert_miles), failed: read.state === "error", knowsPlace: Boolean(settings.barn) };
}
