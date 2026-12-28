import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";
import { filmedRuns } from "@/lib/data/video-log";
import { linksFor } from "@features/uploads-documents/server";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { CardView } from "../components/ride-page/card-view";
import { CompareCard } from "../components/ride-page/compare-card";
import { DeleteCard } from "../components/ride-page/delete-card";
import { FilmedRunCard } from "../components/ride-page/filmed-run-card";
import { HeartCard } from "../components/ride-page/heart-card";
import { LogView } from "../components/ride-page/log-view";
import { MomentProvider } from "../components/ride-page/moment";
import { OwnerEdit } from "../components/ride-page/owner-edit";
import { TalkCard } from "../components/ride-page/talk-card";
import { ToolsCard } from "../components/ride-page/tools-card";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { openRideCard } from "../data/open-ride";
import { getLog } from "../data/rides";
import { getUnits } from "../data/units";
import { KIND_LABEL } from "../domain/ride-core";
import { entryLabel } from "../domain/ride-lists";

export const sessionMetadata: Metadata = { title: "Session" };

export async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; merged?: string; with?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const [log, horses, units, tz, { userId }, rules, dayTypes, runs] = await Promise.all([getLog(id), listHorses(), getUnits(), getTz(), db(), loadRideRules(), rideList("day_type", true), filmedRuns([id])]);
  const filmed = runs.has(id);
  const dayLabel = (r: { day_type: string | null; kind: string }) => entryLabel(dayTypes.rows, r.day_type) ?? KIND_LABEL[r.kind] ?? "Session";
  if (!log) {
    const { card, failed } = await openRideCard(id);
    if (failed) return <><PageHeader title="Ride" /><ErrorState title="This ride didn't load." body="Reload the page to try again." /></>;
    if (!card) notFound();
    return <CardView card={card} dayLabel={dayLabel(card)} units={units} tz={tz} social={rules.on.social} filmed={filmed} />;
  }
  const links = (await linksFor("ride", [log.id])).get(log.id) ?? [];
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const horse = log.animal_id ? names.get(log.animal_id) ?? "A horse you can see" : null;
  const mine = log.rider_id === userId;
  const options = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  const notice = sp.saved ? "Your ride is in your log." : sp.merged ? "The two rides are one now." : null;
  return (
    <MomentProvider>
      <PageHeader title={`${dayLabel(log)}${horse ? ` on ${horse}` : ""}`} sub={log.what ?? (log.source === "gps" ? "Tracked with GPS" : undefined)} />
      {notice && <p role="status" className="mb-4 rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2"><span className="font-semibold">Saved. </span>{notice}</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid min-w-0 content-start gap-4">
          <LogView log={log} mine={mine} units={units} tz={tz} dayLabel={dayLabel(log)} links={links} filmed={filmed} />
          <HeartCard logId={log.id} animalId={log.animal_id} />
          {mine && !filmed && <CompareCard log={log} withId={sp.with} units={units} />}
          {rules.on.social && !filmed && <TalkCard logId={log.id} myRide={mine} hasReplay={(log.route?.coordinates.length ?? 0) > 1} tz={tz} />}
        </div>
        {filmed ? (
          <div className="grid min-w-0 content-start gap-4">
            <FilmedRunCard logId={log.id} />
            {mine && <DeleteCard logId={log.id} what="Deleting removes the run, its times and its comments for good." />}
          </div>
        ) : mine && (
          <div className="grid min-w-0 content-start gap-4">
            <ToolsCard log={log} horses={options} units={units} tz={tz} files={rules.on.files} />
            <OwnerEdit log={log} horses={options} tz={tz} links={links} />
          </div>
        )}
      </div>
      <p className="mt-6"><Link href="/ride">Back to Riding</Link></p>
    </MomentProvider>
  );
}
