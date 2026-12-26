import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@core/ui/confirm-button";
import { GaitBar } from "../components/ride/gait-bar";
import { LogForm } from "../components/ride/log-form";
import { RouteSvg } from "../components/ride/route-svg";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { linksFor } from "@features/uploads-documents/server";
import { LinkChips } from "@features/uploads-documents";
import { getLog } from "../data/rides";
import { getUnits } from "../data/units";
import { db } from "@core/data/db";
import { rideAmountCents, HOW_LABEL, KIND_LABEL, clock, distWords, mapsLink, minutesWords, runWords, speedWords } from "../domain/ride-core";
import { getTz } from "@core/config/tz";
import { deleteLogAction } from "../actions/delete-log";
import { MS_PER_SECOND } from "@core/config/units";

export const sessionMetadata: Metadata = { title: "Session" };

export async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const [log, horses, units, tz, { userId }] = await Promise.all([getLog(id), listHorses(), getUnits(), getTz(), db()]);
  if (!log) notFound();
  const rideLinks = (await linksFor("ride", [log.id])).get(log.id) ?? [];
  const amount = rideAmountCents(log);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const horse = log.animal_id ? names.get(log.animal_id) ?? "A horse you can see" : null;
  const pts = log.route?.coordinates ?? [];
  const end = pts[pts.length - 1];
  const mine = log.rider_id === userId;
  const stats: [string, string][] = [
    ["Date", longDate(log.on_date)],
    ...(log.minutes != null ? [["Time", minutesWords(log.minutes)] as [string, string]] : []),
    ...(log.distance_m ? [["Distance", distWords(log.distance_m, units)] as [string, string]] : []),
    ...(log.avg_speed_mps ? [["Average speed", speedWords(log.avg_speed_mps, units)] as [string, string]] : []),
    ...(log.max_speed_mps ? [["Top speed", speedWords(log.max_speed_mps, units)] as [string, string]] : []),
    ...(log.run_time_ms ? [["Run time", runWords(log.run_time_ms)] as [string, string]] : []),
    ...(log.how_it_went ? [["How it went", `${log.how_it_went} of 5 · ${HOW_LABEL[log.how_it_went]}`] as [string, string]] : []),
    ...(log.gps_accuracy_m ? [["GPS accuracy", `about ${Math.round(log.gps_accuracy_m)} m`] as [string, string]] : []),
  ];
  const title = `${KIND_LABEL[log.kind] ?? "Session"}${horse ? ` on ${horse}` : ""}`;
  return (
    <>
      <PageHeader title={title} sub={log.what ?? (log.source === "gps" ? "Tracked with GPS" : undefined)} />
      {sp.saved && <p role="status" className="mb-4 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2"><span className="font-semibold">Saved. </span>Your ride is in your log.</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-4">
          {log.source === "gps" && (
            <Card className="grid gap-3">
              <h2>Route</h2>
              <RouteSvg coords={pts} label={`Route of this ride, ${distWords(log.distance_m, units)}. Start is the ring, finish is the dot.`} />
              {end && <a href={mapsLink(end[1], end[0])} target="_blank" rel="noopener noreferrer" className="justify-self-start">Open the finish point in maps</a>}
              <h2 className="mt-2">Gaits</h2>
              <GaitBar gaits={log.gaits} />
            </Card>
          )}
          <Card>
            <h2 className="mb-3">Details</h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {stats.map(([k, v]) => <div key={k}><dt className="text-[14px] font-semibold text-muted">{k}</dt><dd className="num font-semibold">{v}</dd></div>)}
              {log.gaits && log.source === "gps" && <div><dt className="text-[14px] font-semibold text-muted">Moving</dt><dd className="num font-semibold">{clock(((log.gaits.walk_s ?? 0) + (log.gaits.trot_s ?? 0) + (log.gaits.canter_s ?? 0) + (log.gaits.gallop_s ?? 0)) * MS_PER_SECOND)}</dd></div>}
            </dl>
            {rideLinks.length > 0 && <div className="mt-4"><h3 className="mb-1">Linked to</h3><LinkChips links={rideLinks} /></div>}
            {log.riding_for && <p className="mt-4"><span className="font-semibold">Riding for {log.riding_for}.</span> {log.billable ? `Billable${amount != null ? `: $${(amount / 100).toFixed(2)}` : log.rate_cents != null ? "" : ", no rate set"}.` : "Not billed."}</p>}
            {log.notes && <><h3 className="mb-1 mt-4">Notes</h3><p className="whitespace-pre-wrap long-text">{log.notes}</p></>}
          </Card>
        </div>
        {mine && (
          <div className="grid content-start gap-4">
            <Card>
              <details>
                <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Change this session</summary>
                <div className="mt-3">
                  <LogForm horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} initial={log} links={rideLinks} />
                </div>
              </details>
            </Card>
            <Card>
              <form action={deleteLogAction} className="grid gap-2">
                <input type="hidden" name="id" value={log.id} />
                <p className="text-[15px] text-muted">Deleting removes the session{log.source === "gps" ? " and its route" : ""} for good.</p>
                <ConfirmButton label="Delete session" confirmLabel="Tap again to delete" className="btn btn-danger justify-self-start" />
              </form>
            </Card>
          </div>
        )}
      </div>
      <p className="mt-6"><Link href="/ride">Back to Riding</Link></p>
    </>
  );
}
