import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { deleteRouteAction } from "../actions/delete-route";
import { LineDrawing } from "../components/places/line-drawing";
import { RouteBoard } from "../components/places/route-board";
import { Warnings } from "../components/places/warnings";
import { loadRideRules } from "../data/load-rules";
import { getSavedRoute, routeBoard } from "../data/saved-routes";
import { routeWarnings } from "../data/route-warnings";
import { getUnits } from "../data/units";
import { distWords } from "../domain/ride-core";
import { VISIBILITY_LABEL } from "../domain/ride-rules";
import { shortDist } from "../components/places/words";

export const routeMetadata: Metadata = { title: "Route" };

export async function RoutePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, rules] = await Promise.all([params, loadRideRules()]);
  const { route, failed } = await getSavedRoute(id);
  if (failed) return <ErrorState title="This route didn't load." body="Reload the page to try again." />;
  if (!route) notFound();
  const [board, warnings, units] = await Promise.all([
    rules.on.challenges ? routeBoard(route.id) : null, routeWarnings(route), getUnits(),
  ]);
  return (
    <>
      <PageHeader title={route.name} sub={route.about ?? undefined} action={<ButtonLink href={`/ride/track?route=${route.id}`} variant="primary" icon="pin">Follow this route</ButtonLink>} />
      <div className="grid gap-4">
        {warnings.failed && <ErrorState title="Trail warnings didn't load." body="Check the trail reports before you go." />}
        <Warnings reports={warnings.reports} label={warnings.label} />
        <LineDrawing units={units} label={`The line of ${route.name}. S is the start.`} lines={[{ pts: route.line }]}
          spots={route.line[0] ? [{ lng: route.line[0][0], lat: route.line[0][1], tag: "S" }] : []} />
        <dl className="grid gap-2 sm:grid-cols-3">
          <div><dt className="text-muted">Distance</dt><dd className="font-semibold">{distWords(route.distance_m, units)}</dd></div>
          {route.climb_m !== null && <div><dt className="text-muted">Climb</dt><dd className="font-semibold">{shortDist(route.climb_m, units)}</dd></div>}
          <div><dt className="text-muted">Who can see it</dt><dd className="font-semibold">{route.mine ? VISIBILITY_LABEL[route.visibility] : "Shared by a member"}</dd></div>
        </dl>
        {board && <RouteBoard rows={board.rows} failed={board.failed} days={rules.legendDays} />}
        {route.mine && (
          <form action={deleteRouteAction}>
            <input type="hidden" name="routeId" value={route.id} />
            <ConfirmButton label="Remove this route" confirmLabel="Tap again to remove" className="btn btn-secondary" />
          </form>
        )}
      </div>
    </>
  );
}
