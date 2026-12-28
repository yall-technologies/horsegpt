import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { shortDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { MS_PER_SECOND } from "@core/config/units";
import { AddDrill, NameDrill } from "../components/places/drill-forms";
import { LineDrawing } from "../components/places/line-drawing";
import { SwitchedOff } from "../components/places/switched-off";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { listRuns } from "../data/places";
import { listLogs, listRoutes } from "../data/rides";
import { getUnits } from "../data/units";
import { clock, ymdAdd } from "../domain/ride-core";
import { findDrills, type Shape } from "../domain/find-drills";
import { DAYS_PER_WEEK } from "../domain/measures";

const WEEKS = 4;
const RIDES_LOOKED_AT = 15;
const COUNTED_RIDES = 500;
const SHAPE_WORDS: Record<Shape, string> = { circle: "Circle", figure8: "Figure eight", serpentine: "Serpentine", straight: "Straight line" };

export const drillsMetadata: Metadata = { title: "Drills" };

export async function DrillsPage() {
  const rules = await loadRideRules();
  if (!rules.on.markers) return <SwitchedOff title="Drills" />;
  const tz = await getTz();
  const today = todayIn(tz), from = ymdAdd(today, -WEEKS * DAYS_PER_WEEK);
  const [rides, recent, runs, drills, horses, units] = await Promise.all([
    listRoutes(RIDES_LOOKED_AT), listLogs({ from, limit: COUNTED_RIDES }), listRuns(), rideList("drill"), listHorses(), getUnits(),
  ]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const saved = runs.rows.filter((r) => r.drill && r.confirmed);
  const horseOf = new Map(recent.rows.map((l) => [l.id, (l.animal_id && names.get(l.animal_id)) || "No horse"]));
  const counts = new Map<string, number>();
  for (const r of saved) {
    const horse = horseOf.get(r.log_id);
    if (horse) counts.set(`${horse}: ${r.drill}`, (counts.get(`${horse}: ${r.drill}`) ?? 0) + 1);
  }
  const options = drills.rows.map((d) => ({ id: d.key, name: d.label }));
  const found = rides.rows.filter((r) => r.on_date >= from).map((ride) => ({ ride, shapes: findDrills(ride.route?.coordinates ?? []) })).filter((x) => x.shapes.length);
  return (
    <>
      <PageHeader title="Drills" sub="Shapes found in your GPS rides. When a shape isn't clear, we don't guess." />
      <section aria-labelledby="count-h" className="grid gap-2">
        <h2 id="count-h">Last {WEEKS} weeks, by horse</h2>
        {runs.failed || recent.failed ? (
          <ErrorState title="Your drills didn't load." body="Reload the page to try again." />
        ) : !counts.size ? (
          <p className="text-muted">Nothing saved yet. Save a drill below and it is counted here.</p>
        ) : (
          <ul className="grid gap-1" aria-label="How often each drill was done">
            {[...counts].sort().map(([what, n]) => <li key={what} className="long-text">{what}, {n} {n === 1 ? "time" : "times"}</li>)}
          </ul>
        )}
      </section>
      <section aria-labelledby="found-h" className="mt-6 grid gap-3">
        <h2 id="found-h">Found in recent rides</h2>
        {rides.failed ? (
          <ErrorState title="Your rides didn't load." body="Reload the page to try again." />
        ) : !found.length ? (
          <EmptyState icon="pin" title="No drills found yet" body="Track a ride with circles, figure eights, serpentines or straight lines and they show up here." action={{ label: "Track a ride", href: "/ride/track" }} />
        ) : (
          found.map(({ ride, shapes }) => {
            const pts = ride.route?.coordinates ?? [];
            return (
              <div key={ride.id} className="grid gap-2">
                <h3><Link href={`/ride/${ride.id}`}>{shortDate(ride.on_date, today)}{ride.animal_id && names.get(ride.animal_id) ? ` on ${names.get(ride.animal_id)}` : ""}</Link></h3>
                <ul className="grid gap-3 md:grid-cols-2" aria-label="Drills found in this ride">
                  {shapes.map((s) => {
                    const done = saved.find((r) => r.log_id === ride.id && r.from_ms === s.fromMs);
                    const what = `${SHAPE_WORDS[s.shape].toLowerCase()} at ${clock(s.fromMs - (pts[0]?.[2] ?? s.fromMs))}`;
                    return (
                      <li key={s.fromMs}>
                        <Card className="grid gap-2">
                          <p className="font-semibold">{SHAPE_WORDS[s.shape]}, {clock(s.toMs - s.fromMs)} long</p>
                          <p className="text-muted">{Math.round((s.fromMs - (pts[0]?.[2] ?? s.fromMs)) / MS_PER_SECOND) > 0 ? `${clock(s.fromMs - (pts[0]?.[2] ?? 0))} into the ride` : "At the start of the ride"}</p>
                          <LineDrawing units={units} label={`Path of the ${what}`} lines={[{ pts: pts.filter((p) => p[2] >= s.fromMs && p[2] <= s.toMs) }]} />
                          {done ? <p><span className="font-semibold">Saved as </span>{done.drill}</p>
                            : <NameDrill logId={ride.id} fromMs={s.fromMs} what={what} drills={options} guess={drills.rows.find((d) => d.detail.match === s.shape)?.key ?? options[0]?.id ?? ""} />}
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })
        )}
      </section>
      <Card className="mt-6 grid gap-3">
        <h2>Add your own drill</h2>
        <AddDrill />
      </Card>
    </>
  );
}
