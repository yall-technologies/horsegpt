import { Card } from "@core/ui/card";
import { LinkChips } from "@features/uploads-documents";
import type { LinkRef } from "@features/uploads-documents";
import { MS_PER_SECOND } from "@core/config/units";
import type { TrainingLogFull } from "../../data/rides";
import { shownGaits } from "../../domain/gait-edit";
import { clock, rideAmountCents, runWords, type Units } from "../../domain/ride-core";
import { VISIBILITY_LABEL } from "../../domain/ride-rules";
import { GaitBar } from "../ride/gait-bar";
import { GaitEditForm } from "./gait-edit-form";
import { rideNumbers } from "./ride-stats";
import { RouteCard } from "./route-card";
import { Stats } from "./stats";

type Props = { log: TrainingLogFull; mine: boolean; units: Units; tz: string; dayLabel: string; links: LinkRef[]; filmed: boolean };

/** Route, gaits and details of a ride in the log. Who can see a filmed run is said on the run's own page. */
export function LogView({ log, mine, units, tz, dayLabel, links, filmed }: Props) {
  const gaits = shownGaits(log);
  const amount = rideAmountCents(log);
  const gps = log.source === "gps" || (log.source === "import" && Boolean(log.route));
  const gaitPart = (
    <>
      <h2 className="mt-2">Gaits</h2>
      <GaitBar gaits={gaits} />
      {mine && log.gaits && gaits ? <GaitEditForm logId={log.id} gaits={gaits} changed={log.gait_edit !== null} /> : log.gait_edit && <p className="font-semibold">Changed by the rider</p>}
    </>
  );
  return (
    <>
      {gps && <RouteCard pts={log.route?.coordinates ?? []} startedAt={log.started_at} distanceM={log.distance_m} units={units} finish>{gaitPart}</RouteCard>}
      <Card>
        <h2 className="mb-3">Details</h2>
        <Stats stats={[
          ...rideNumbers(log, units, tz, dayLabel),
          log.run_time_ms ? ["Run time", runWords(log.run_time_ms)] : null,
          log.gps_accuracy_m ? ["GPS accuracy", `about ${Math.round(log.gps_accuracy_m)} m`] : null,
          gaits && gps ? ["Moving", clock(((gaits.walk_s ?? 0) + (gaits.trot_s ?? 0) + (gaits.canter_s ?? 0) + (gaits.gallop_s ?? 0)) * MS_PER_SECOND)] : null,
          filmed ? null : ["Who can see it", log.visibility ? VISIBILITY_LABEL[log.visibility] : mine ? "You and your horse's people" : "The rider and the horse's people"],
        ]} />
        {links.length > 0 && <div className="mt-4"><h3 className="mb-1">Linked to</h3><LinkChips links={links} /></div>}
        {log.riding_for && <p className="mt-4"><span className="font-semibold">Riding for {log.riding_for}.</span> {log.billable ? `Billable${amount != null ? `: $${(amount / 100).toFixed(2)}` : log.rate_cents != null ? "" : ", no rate set"}.` : "Not billed."}</p>}
        {log.notes && <><h3 className="mb-1 mt-4">Notes</h3><p className="whitespace-pre-wrap long-text">{log.notes}</p></>}
      </Card>
    </>
  );
}
