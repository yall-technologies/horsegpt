import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { shortDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { LineDrawing } from "../components/places/line-drawing";
import { NearestList } from "../components/places/nearest";
import { RouteCard } from "../components/places/route-card";
import { RouteDraw } from "../components/places/route-draw";
import { RouteFromRide } from "../components/places/route-from-ride";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { loadRidePrefs } from "../data/prefs";
import { listRoutes } from "../data/rides";
import { listSavedRoutes } from "../data/saved-routes";
import { listReports } from "../data/trail-reports";
import { getUnits } from "../data/units";
import { KIND_LABEL, distWords, minutesWords } from "../domain/ride-core";
import { warningsFor } from "../domain/trail-warn";

const ROUTES_SHOWN = 60;

export const routesMetadata: Metadata = { title: "Routes" };

export async function RoutesPage() {
  const rules = await loadRideRules();
  const [rides, saved, reports, words, horses, prefs, units, tz] = await Promise.all([
    listRoutes(ROUTES_SHOWN), listSavedRoutes(), rules.on.trailReports ? listReports(rules.trailReportDays) : null, rideList("trail_word"),
    listHorses(), loadRidePrefs(), getUnits(), getTz(),
  ]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const today = todayIn(tz);
  const warn = new Set(words.rows.filter((w) => w.detail.warn).map((w) => w.key));
  const rideName = (r: (typeof rides.rows)[number]) => `${KIND_LABEL[r.kind] ?? "Ride"}${r.animal_id && names.get(r.animal_id) ? ` on ${names.get(r.animal_id)}` : ""}`;
  return (
    <>
      <PageHeader title="Routes" sub="Save a route you like, draw one, and follow it." action={<ButtonLink href="/ride/track" variant="primary" icon="pin">Track a ride</ButtonLink>} />
      <section aria-labelledby="saved-h" className="grid gap-3">
        <h2 id="saved-h">Saved routes</h2>
        {reports?.failed && <ErrorState title="Trail warnings didn't load." body="Check the trail reports before you go." />}
        {saved.failed ? (
          <ErrorState title="Saved routes didn't load." body="Reload the page to try again." />
        ) : !saved.rows.length ? (
          <EmptyState icon="map" title="No saved routes yet" body="Save one from a ride or draw one below." />
        ) : (
          <NearestList label="Saved routes" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" items={saved.rows.map((r) => ({
            id: r.id, lat: r.start_lat, lng: r.start_lng,
            node: <RouteCard route={r} units={units} warned={warningsFor(r, reports?.rows ?? [], warn, rules.offRouteM).length > 0} />,
          }))} />
        )}
      </section>
      <Card className="mt-5 grid gap-4">
        <h2>Add a route</h2>
        <RouteDraw units={units} visibility={prefs.visibility} defaultName={`Route drawn ${shortDate(today, today)}`} />
        {rides.rows.length > 0 && (
          <RouteFromRide visibility={prefs.visibility} rides={rides.rows.map((r) => ({ id: r.id, name: `${rideName(r)}, ${shortDate(r.on_date, today)}, ${distWords(r.distance_m, units)}` }))} />
        )}
      </Card>
      <section aria-labelledby="gps-h" className="mt-6 grid gap-3">
        <h2 id="gps-h">Your GPS rides</h2>
        {rides.failed && !rides.rows.length ? (
          <ErrorState title="Your rides didn't load." body="It may be a weak signal. Reload the page to try again." />
        ) : !rides.rows.length ? (
          <EmptyState icon="pin" title="No GPS rides yet" body="Tap Track a ride before you get on. Your route, distance and gaits are saved when you finish." action={{ label: "Track a ride", href: "/ride/track" }} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="GPS rides">
            {rides.rows.map((r) => (
              <li key={r.id}>
                <Link href={`/ride/${r.id}`} className="grid gap-2 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
                  <LineDrawing units={units} label={`Route: ${rideName(r)}, ${distWords(r.distance_m, units)}`} lines={[{ pts: r.route?.coordinates ?? [] }]} />
                  <span className="font-semibold long-text">{rideName(r)}</span>
                  <span className="text-muted">{[shortDate(r.on_date, today), distWords(r.distance_m, units), r.minutes ? minutesWords(r.minutes) : null].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
