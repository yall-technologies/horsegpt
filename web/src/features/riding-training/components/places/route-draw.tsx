"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { saveRouteAction } from "../../actions/save-route";
import { distWords, type Units } from "../../domain/ride-core";
import { lineLength, type LinePoint } from "../../domain/route-line";
import { ActionForm } from "./action-form";
import { LineDrawing } from "./line-drawing";
import { getSpot } from "./position";
import { RouteFields } from "./route-fields";
import { RouteMap } from "./route-map";

const SHOWN_DECIMALS = 4;

export function RouteDraw({ units, visibility, defaultName }: { units: Units; visibility: string; defaultName: string }) {
  const [open, setOpen] = useState(false);
  const [points, setPoints] = useState<LinePoint[]>([]);
  const [center, setCenter] = useState<LinePoint | null>(null);
  const [message, setMessage] = useState("");
  const here = async (andAdd: boolean) => {
    try {
      const s = await getSpot();
      const p: LinePoint = [s.lng, s.lat];
      setCenter(p);
      if (andAdd) setPoints((all) => [...all, p]);
      setMessage("");
    } catch (e) { setMessage((e as Error).message); }
  };
  if (!open) return <div><Button icon="pencil" onClick={() => { setOpen(true); here(false); }}>Draw a route on a map</Button></div>;
  return (
    <div className="grid gap-3">
      <p className="text-muted">Tap the map to add points in order. No map or no mouse? Add the spot you are standing on, or use one of your rides instead.</p>
      <RouteMap points={points} center={center} onAdd={(p) => setPoints((all) => [...all, p])} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon="pin" onClick={() => here(true)}>Add where I am</Button>
        <Button size="sm" icon="retry" disabled={!points.length} onClick={() => setPoints((all) => all.slice(0, -1))}>Undo last point</Button>
      </div>
      <p role="status" aria-live="polite">{message || `${points.length} ${points.length === 1 ? "point" : "points"}, ${distWords(lineLength(points), units)}.`}</p>
      {points.length > 0 && (
        <>
          <LineDrawing units={units} label="The route you are drawing" lines={[{ pts: points }]} spots={points.map(([lng, lat], i) => ({ lng, lat, tag: String(i + 1) }))} />
          <ol className="flex flex-wrap gap-2" aria-label="Points in your route">
            {points.map(([lng, lat], i) => <li key={i} className="rounded-[10px] border border-line bg-card px-2 py-1 text-[14px]">Point {i + 1}: {lat.toFixed(SHOWN_DECIMALS)}, {lng.toFixed(SHOWN_DECIMALS)}</li>)}
          </ol>
        </>
      )}
      <ActionForm action={saveRouteAction} submit="Save drawn route" icon="check" disabled={points.length < 2}>
        <input type="hidden" name="points" value={JSON.stringify(points)} />
        <RouteFields visibility={visibility} defaultName={defaultName} />
      </ActionForm>
    </div>
  );
}
