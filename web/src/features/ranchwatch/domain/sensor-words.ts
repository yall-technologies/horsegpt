export type Sensor = {
  id: string; barn_id: string | null; name: string; watches: string; state: "new" | "ok" | "quiet";
  battery_pct: number | null; battery_low: boolean; last_seen_at: string | null; taken_by: string | null;
};
export type SensorAlert = { id: string; sensor_id: string; title: string; happened_at: string; received_at: string };

const MINUTE_MS = 60_000;

/** One plain line about a sensor. `when` turns a moment into the reader's own clock. */
export function sensorLine(s: Sensor, when: (iso: string) => string): string {
  if (!s.last_seen_at) return "Waiting for its first message";
  const battery = s.battery_pct === null ? "" : ` · battery ${s.battery_pct}%`;
  return `${s.state === "quiet" ? "Quiet since" : "Last heard"} ${when(s.last_seen_at)}${battery}`;
}

/** Minutes between something happening and us hearing of it; 0 when it came straight in. */
export const lateMinutes = (a: Pick<SensorAlert, "happened_at" | "received_at">): number =>
  Math.max(0, Math.floor((Date.parse(a.received_at) - Date.parse(a.happened_at)) / MINUTE_MS));
