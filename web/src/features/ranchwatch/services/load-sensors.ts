import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { Sensor, SensorAlert } from "../domain/sensor-words";

const SENSOR_COLS = "id, barn_id, name, watches, state, battery_pct, battery_low, last_seen_at, taken_by";
type Barn = { barn_id: string; name: string; my_role: string; acts_for_owner: boolean };

/** The sensors this member may see, what they reported last by the time it happened, and the barns they may add one to. */
export async function loadSensors() {
  const { sb, userId } = await db();
  const [sensors, alerts, barns] = await Promise.all([
    loadRows<Sensor>(sb.from("barn_sensors").select(SENSOR_COLS).is("removed_at", null).order("name").limit(LIST.rows)),
    loadRows<SensorAlert>(sb.from("barn_sensor_alerts").select("id, sensor_id, title, happened_at, received_at")
      .order("happened_at", { ascending: false }).order("seq", { ascending: false }).limit(LIST.rows)),
    loadRows<Barn>(sb.rpc("my_barns")),
  ]);
  const mine = barns.rows.filter((b) => b.acts_for_owner || b.my_role === "manager");
  return { userId, sensors, alerts, barns: mine.map((b) => ({ id: b.barn_id, name: b.name })) };
}
