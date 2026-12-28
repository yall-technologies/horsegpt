import "server-only";
import { db } from "@core/data/db";
import { buildGpx } from "../domain/gpx";
import { readBeats } from "../domain/heart";
import { loadRideRules } from "./load-rules";
import { getLog, rideHeart } from "./rides";

const NOT_FOUND = 404;

/** One of my rides as a GPX download. Anyone else, a ride with no route, or the files switch off: not found. */
export async function rideGpxResponse(id: string): Promise<Response> {
  const [rules, log, { userId }] = await Promise.all([loadRideRules(), getLog(id), db()]);
  const pts = log?.route?.coordinates ?? [];
  if (!rules.on.files || !log || log.rider_id !== userId || !pts.length) return new Response("Not found", { status: NOT_FOUND });
  const heart = await rideHeart(log.id, null);
  return new Response(buildGpx(`Ride ${log.on_date}`, pts, readBeats(heart?.samples)), {
    headers: {
      "Content-Type": "application/gpx+xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="ride-${log.on_date}.gpx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
