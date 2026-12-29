"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@core/ui";
import { saveOutline } from "../actions/save-outline";
import type { Point } from "../data/places";
import { inUnitedStates, type Shape } from "../domain/air";
import { measure } from "../domain/walked";
import { AirMap } from "./air-map";
import { RunButton } from "./tap-button";
import { whereAmI } from "./where-am-i";

const CORNERS = 3;

/** Tap each corner on the aerial picture, and the acres and fence come out of it. */
export function AirDraw({ area, center, shapes }: { area: string; center: Point | null; shapes?: Shape[] }) {
  const [points, setPoints] = useState<Point[]>([]);
  const [here, setHere] = useState<Point | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const middle = center ?? here;
  const find = async () => {
    setBusy(true);
    const at = await whereAmI();
    setBusy(false);
    if (!at) { setNote("This phone didn't share where it is. Allow location for this site and try again."); return; }
    setHere({ lat: at.lat, lng: at.lng });
    setNote("");
  };
  const size = points.length >= CORNERS ? measure(points) : null;
  if (!middle) {
    return (
      <div className="grid gap-3 print:hidden">
        <h3>Draw it on the picture</h3>
        <Button size="sm" icon="pin" disabled={busy} onClick={find} className="justify-self-start">{busy ? "Looking..." : "Use where I am"}</Button>
        <p role="status" className="empty:hidden">{note}</p>
        <p className="text-muted">Or set the address spot for this location, then come back.</p>
        <Link href="/barn/locations" className="flex min-h-11 items-center justify-self-start">Go to locations</Link>
      </div>
    );
  }
  // Outside the pictures there is nothing to tap, and the map says why.
  if (!inUnitedStates(middle.lat, middle.lng)) return <AirMap center={middle} />;
  return (
    <div className="grid min-w-0 gap-3 print:hidden">
      <h3>Draw it on the picture</h3>
      <p className="text-muted">Tap each corner of the fence, going around in order. Treat the size as close, not a survey.</p>
      <AirMap center={middle} shapes={shapes} line={points} onTap={(at) => setPoints((p) => [...p, at])} label="Aerial picture. Tap each corner of the fence." />
      {points.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => setPoints(points.slice(0, -1))}>Take off the last one</Button>
          <Button size="sm" variant="ghost" onClick={() => setPoints([])}>Start over</Button>
          {size && <RunButton label="Save this shape" variant="primary" go={() => saveOutline(area, points)} />}
        </div>
      )}
      {size && <p role="status" className="num font-semibold">{size.acres} acres, {size.fenceFeet.toLocaleString("en-US")} feet of fence</p>}
    </div>
  );
}
