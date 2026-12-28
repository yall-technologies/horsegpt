import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, ymdIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { MS_PER_MINUTE } from "@core/config/units";
import { DaySorter } from "../components/places/day-sorter";
import { LineDrawing } from "../components/places/line-drawing";
import { SwitchedOff } from "../components/places/switched-off";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { listPlaces } from "../data/places";
import { getTrack } from "../data/tracks";
import { getUnits } from "../data/units";
import { suggestBlocks } from "../domain/split-track";

export const dayTrackMetadata: Metadata = { title: "Sort this track" };

export async function DayTrackPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, rules] = await Promise.all([params, loadRideRules()]);
  if (!rules.on.allDay) return <SwitchedOff title="Sort this track" />;
  const [{ track, failed }, places, horses, dayTypes, units, tz] = await Promise.all([getTrack(id), listPlaces(), listHorses(), rideList("day_type"), getUnits(), getTz()]);
  if (failed) return <ErrorState title="This track didn't load." body="Reload the page to try again." />;
  if (!track) notFound();
  const pts = track.route.coordinates ?? [];
  const pauseMs = rules.splitPauseMinutes * MS_PER_MINUTE;
  const sub = longDate(ymdIn(new Date(track.started_at), tz));
  if (track.done) {
    return (
      <>
        <PageHeader title="Sort this track" sub={sub} />
        <div className="grid gap-4">
          <p role="status" className="rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2"><span className="font-semibold">Sorted. </span>The rides are in your log.</p>
          <LineDrawing units={units} label="Your whole track" lines={[{ pts }]} />
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/ride" variant="primary">See your rides</ButtonLink>
            <ButtonLink href="/ride/day">Back to My day</ButtonLink>
          </div>
        </div>
      </>
    );
  }
  const suggested = suggestBlocks(pts, track.breaks, { pauseMs, outlierMph: rules.outlierMph, places: places.rows.map((p) => ({ ...p, radiusM: p.radius_m })) });
  return (
    <>
      <PageHeader title="Sort this track" sub={`${sub}. These are our guesses: change anything before you save.`} />
      {suggested.length ? (
        <DaySorter trackId={track.id} pts={pts} breaks={track.breaks} suggested={suggested} pauseMs={pauseMs} units={units} tz={tz} horseId={track.animal_id}
          horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))}
          dayTypes={dayTypes.rows.filter((d) => d.detail.kind !== "rest" && d.detail.kind !== "fitness").map((d) => ({ id: d.key, name: d.label }))} />
      ) : (
        <EmptyState icon="pin" title="No rides found in this track" body="It is too short, or it never moved far. Track again with the phone on you." action={{ label: "Back to My day", href: "/ride/day" }} />
      )}
    </>
  );
}
