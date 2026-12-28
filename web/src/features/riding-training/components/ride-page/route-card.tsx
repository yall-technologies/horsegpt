import { Card } from "@core/ui/card";
import { distWords, mapsLink, type Pt, type Units } from "../../domain/ride-core";
import type { ReactNode } from "react";
import { Replay } from "./replay";
import { RouteSvg } from "../ride/route-svg";

/** Route, replay and finish link, then whatever goes under it (the gaits). */
export function RouteCard({ pts, startedAt, distanceM, units, finish, children }: { pts: Pt[]; startedAt: string | null; distanceM: number | null; units: Units; finish: boolean; children: ReactNode }) {
  const label = `Route of this ride, ${distWords(distanceM, units)}. Start is the ring, finish is the dot.`;
  const end = pts[pts.length - 1];
  const startMs = startedAt ? Date.parse(startedAt) : pts[0]?.[2] ?? 0;
  return (
    <Card className="grid gap-3">
      <h2>Route</h2>
      {pts.length > 1 ? <Replay pts={pts} startMs={startMs} label={label} units={units} /> : <RouteSvg coords={pts} label={label} />}
      {finish && end && <a href={mapsLink(end[1], end[0])} target="_blank" rel="noopener noreferrer" className="justify-self-start">Open the finish point in maps</a>}
      {children}
    </Card>
  );
}
