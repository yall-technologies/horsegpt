import { Badge, Card, ErrorState } from "@core/ui";
import { getTz } from "@core/config/tz";
import { shortDate, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { lateMinutes, sensorLine } from "../domain/sensor-words";
import { loadSensors } from "../services/load-sensors";
import { SensorButton } from "./sensor-button";
import { SensorForm } from "./sensor-form";

const BADGE = { new: { tone: "neutral", label: "New" }, ok: { tone: "ok", label: "Working" }, quiet: { tone: "danger", label: "Quiet" } } as const;

/** Barn and trailer sensors: which are working, who is on a quiet one, and what they reported in the order it happened. */
export async function SensorPanel() {
  const [{ userId, sensors, alerts, barns }, tz] = await Promise.all([loadSensors(), getTz()]);
  if (sensors.state === "missing") return null;
  if (sensors.state === "error" || alerts.state === "error") return <ErrorState title="Your sensors can't be read right now" body="Nothing is lost. Try again in a minute." />;
  const today = todayIn(tz);
  const when = (iso: string) => `${timeIn(iso, tz)}${ymdIn(iso, tz) === today ? "" : `, ${shortDate(ymdIn(iso, tz), today)}`}`;
  const nameOf = new Map(sensors.rows.map((s) => [s.id, s.name]));
  const canRemove = new Set(barns.map((b) => b.id));
  return (
    <section aria-labelledby="sensors-h" className="grid gap-3">
      <h2 id="sensors-h" className="scroll-mt-20 text-[20px]">Sensors</h2>
      {sensors.rows.length ? (
        <ul className="grid gap-3">
          {sensors.rows.map((s) => (
            <li key={s.id}>
              <Card className="grid gap-2">
                <p className="flex flex-wrap items-center gap-2"><strong>{s.name}</strong><span className="text-muted">{s.watches}</span>
                  <Badge tone={BADGE[s.state].tone}>{BADGE[s.state].label}</Badge>
                  {s.battery_low ? <Badge tone="warn">Low battery</Badge> : null}</p>
                <p className="text-muted">{sensorLine(s, when)}</p>
                {s.taken_by ? <p>{s.taken_by === userId ? "You're on it." : "Someone on your crew is on it."}</p> : null}
                <div className="flex flex-wrap gap-2">
                  {s.state === "quiet" && !s.taken_by ? <SensorButton id={s.id} name={s.name} act="take" label="I'm on it" /> : null}
                  {!s.barn_id || canRemove.has(s.barn_id) ? <SensorButton id={s.id} name={s.name} act="remove" label="Remove" /> : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">No sensors yet. Add one and it tells you when a gate opens, water runs low or it stops working.</p>}
      {alerts.rows.length ? (
        <>
          <h3 className="text-[17px]">What they reported</h3>
          <ol className="grid gap-2" aria-label="Sensor reports, newest first">
            {alerts.rows.map((a) => (
              <li key={a.id}><strong>{a.title}</strong> · {nameOf.get(a.sensor_id) ?? "Removed sensor"} · {when(a.happened_at)}
                {lateMinutes(a) > 0 ? <span className="text-muted"> · came in {lateMinutes(a)} minutes later, no signal</span> : null}</li>
            ))}
          </ol>
        </>
      ) : null}
      <Card><SensorForm barns={barns} /></Card>
    </section>
  );
}
