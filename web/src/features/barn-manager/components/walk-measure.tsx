"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import { saveOutline } from "../actions/save-outline";
import type { Point } from "../data/places";
import { measure } from "../domain/walked";
import { RunButton } from "./tap-button";
import { whereAmI } from "./where-am-i";

const CORNERS = 3;

/** Walk the fence, tap at each corner, and the acres and fence come out of it. */
export function WalkMeasure({ area }: { area: string }) {
  const [points, setPoints] = useState<Point[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const mark = async () => {
    setBusy(true);
    const at = await whereAmI();
    setBusy(false);
    if (!at) { setNote("This phone didn't share where it is. Allow location for this site and try again."); return; }
    setPoints([...points, { lat: at.lat, lng: at.lng }]);
    setNote(`Corner ${points.length + 1} marked, within about ${at.feet} feet.`);
  };
  const size = points.length >= CORNERS ? measure(points) : null;
  return (
    <div className="grid gap-3">
      <p className="text-muted">Walk the fence line. Stop at each corner and tap the button. Phones are off by a few feet, so treat it as close, not a survey.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon="pin" disabled={busy} onClick={mark}>{busy ? "Looking..." : "Mark this corner"}</Button>
        {points.length > 0 && <Button size="sm" variant="ghost" onClick={() => { setPoints(points.slice(0, -1)); setNote("Took off the last corner."); }}>Take off the last one</Button>}
        {size && <RunButton label="Save this shape" variant="primary" go={() => saveOutline(area, points)} />}
      </div>
      <p role="status" className="empty:hidden">{note}</p>
      {size && <p className="num font-semibold">{size.acres} acres, {size.fenceFeet.toLocaleString("en-US")} feet of fence</p>}
    </div>
  );
}
