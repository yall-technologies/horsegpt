"use client";
import { distanceToLine } from "../../domain/local-xy";
import type { Pt, Units } from "../../domain/ride-core";
import { withinWords } from "../../domain/gps-quality";
import { RouteSvg } from "../ride/route-svg";
import { useSayOnce } from "./use-spoken";

export type FollowedRoute = { id: string; name: string; line: [number, number, number][] };

/** The route to follow with the rider's spot on it. Says so when they wander off it. */
export function FollowRoute({ route, at, offM, units, speak }: { route: FollowedRoute; at: Pt | undefined; offM: number; units: Units; speak: boolean }) {
  const away = at ? distanceToLine(at, route.line) : 0;
  const off = away > offM;
  useSayOnce(speak && Boolean(at), off ? "You are off the route." : "On the route.");
  return (
    <section aria-label={`Following ${route.name}`} className="grid gap-2">
      <RouteSvg coords={route.line} dot={at && [at[0], at[1]]} label={`${route.name}. The gold dot is you.`} small />
      <p role="status" className={off ? "rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 font-semibold" : "text-[15px] text-muted"}>
        {!at ? "Waiting for GPS to show you on the route." : off ? `You're off the route by about ${withinWords(away, units)}.` : "You're on the route."}
      </p>
    </section>
  );
}
