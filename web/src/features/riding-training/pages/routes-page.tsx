import type { Metadata } from "next";
import Link from "next/link";
import { RouteSvg } from "../components/ride/route-svg";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { ButtonLink } from "@core/ui/button";
import { shortDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getUnits } from "../data/units";
import { listRoutes } from "../data/rides";
import { KIND_LABEL, distWords, minutesWords } from "../domain/ride-core";
import { getTz } from "@core/config/tz";

const ROUTES_SHOWN = 60;

export const routesMetadata: Metadata = { title: "Routes" };

export async function RoutesPage() {
  const [routes, horses, units, tz] = await Promise.all([listRoutes(ROUTES_SHOWN), listHorses(), getUnits(), getTz()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const today = todayIn(tz);
  const total = routes.rows.reduce((s, r) => s + (r.distance_m ?? 0), 0);
  return (
    <>
      <PageHeader title="Routes" sub={routes.rows.length ? `${routes.rows.length} GPS ${routes.rows.length === 1 ? "ride" : "rides"}, ${distWords(total, units)} in all.` : "Rides you track with GPS show up here, drawn out."}
        action={<ButtonLink href="/ride/track" variant="primary" icon="pin">Track a ride</ButtonLink>} />
      {routes.failed && !routes.rows.length ? (
        <ErrorState title="Your routes didn't load." body="It may be a weak signal. Reload the page to try again." />
      ) : !routes.rows.length ? (
        <EmptyState icon="pin" title="No GPS rides yet" body="Tap Track a ride before you get on. Your route, distance and gaits are saved when you finish." action={{ label: "Track a ride", href: "/ride/track" }} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="GPS rides">
          {routes.rows.map((r) => {
            const label = `${KIND_LABEL[r.kind] ?? "Ride"}${r.animal_id && names.get(r.animal_id) ? ` on ${names.get(r.animal_id)}` : ""}`;
            return (
              <li key={r.id}>
                <Link href={`/ride/${r.id}`} className="grid gap-2 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
                  <RouteSvg coords={r.route?.coordinates ?? []} label={`Route: ${label}, ${distWords(r.distance_m, units)}`} small />
                  <span className="font-semibold long-text">{label}</span>
                  <span className="text-[15px] text-muted">{[shortDate(r.on_date, today), distWords(r.distance_m, units), r.minutes ? minutesWords(r.minutes) : null].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
