"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import { Button } from "@core/ui/button";
import { acresOf, acresWords, feetAlong, MAX_CORNERS, MIN_CORNERS, type Corner } from "./shape";
import { showAbove, startMap } from "./start-map";
import { LAND_MAP } from "./style";

function drawing(corners: Corner[], closed: boolean): GeoJSON.FeatureCollection {
  const line: GeoJSON.Geometry = closed && corners.length >= MIN_CORNERS
    ? { type: "Polygon", coordinates: [[...corners, corners[0] as Corner]] } : { type: "LineString", coordinates: corners };
  const dots = corners.map((c): GeoJSON.Feature => ({ type: "Feature", geometry: { type: "Point", coordinates: c }, properties: {} }));
  return { type: "FeatureCollection", features: corners.length > 1 ? [{ type: "Feature", geometry: line, properties: {} }, ...dots] : dots };
}

/**
 * Tap the corners of a piece of land. Inside a form it posts the shape under `name`. With no name it only measures: distance for a line, acres for a shape.
 * `near` is what else is on the map, so a field can be drawn inside its parcel.
 */
export function DrawLand({ name, start = [], near = [], closed = true, label }: { name?: string; start?: Corner[]; near?: Corner[]; closed?: boolean; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef<MlMap | null>(null);
  const [corners, setCorners] = useState<Corner[]>(start);
  const [above, setAbove] = useState(true);
  const [note, setNote] = useState("");
  const first = useRef({ start, near });
  useEffect(() => {
    let stop = false;
    let mine: MlMap | null = null;
    void (async () => {
      if (!box.current) return;
      const { map, fit } = await startMap(box.current, () => setNote("The map couldn't load. Type the acres instead."), false);
      if (stop) return map.remove();
      mine = map;
      fit([...first.current.start, ...first.current.near]);
      map.on("load", () => {
        showAbove(map, true);
        if (first.current.near.length >= MIN_CORNERS) {
          map.addSource("near", { type: "geojson", data: drawing(first.current.near, true) });
          map.addLayer({ id: "near-line", type: "line", source: "near", filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": LAND_MAP.white, "line-width": LAND_MAP.line } });
        }
        map.addSource("mine", { type: "geojson", data: drawing(first.current.start, closed) });
        map.addLayer({ id: "mine-fill", type: "fill", source: "mine", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": LAND_MAP.gold, "fill-opacity": LAND_MAP.fill } });
        map.addLayer({ id: "mine-line", type: "line", source: "mine", paint: { "line-color": LAND_MAP.gold, "line-width": LAND_MAP.line } });
        map.addLayer({ id: "mine-dots", type: "circle", source: "mine", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": LAND_MAP.dot, "circle-color": LAND_MAP.white, "circle-stroke-color": LAND_MAP.ink, "circle-stroke-width": 2 } });
        live.current = map;
      });
      map.on("click", (e) => setCorners((c) => (c.length < MAX_CORNERS ? [...c, [e.lngLat.lng, e.lngLat.lat]] : c)));
      map.getCanvas().style.cursor = "crosshair";
    })();
    return () => { stop = true; mine?.remove(); live.current = null; };
  }, [closed]);
  useEffect(() => { (live.current?.getSource("mine") as GeoJSONSource | undefined)?.setData(drawing(corners, closed)); }, [corners, closed]);

  const flip = () => { const next = !above; setAbove(next); if (live.current) showAbove(live.current, next); };
  const here = () => {
    if (!("geolocation" in navigator)) return setNote("This device can't share where you are.");
    navigator.geolocation.getCurrentPosition(
      (p) => { setNote(""); live.current?.jumpTo({ center: [p.coords.longitude, p.coords.latitude], zoom: LAND_MAP.nearZoom }); },
      () => setNote("Your device didn't share where you are. Move the map by hand."));
  };
  const feet = Math.round(feetAlong(corners, closed)).toLocaleString("en-US");
  const size = closed ? (corners.length < MIN_CORNERS ? `Tap at least ${MIN_CORNERS} corners.` : `${acresWords(acresOf(corners))}, ${feet} feet around.`)
    : corners.length < 2 ? "Tap two or more places." : `${feet} feet.`;
  return (
    <div className="grid gap-2">
      {name && <input type="hidden" name={name} value={corners.length >= MIN_CORNERS ? JSON.stringify({ corners }) : ""} />}
      <div ref={box} role="application" aria-label={label} className="relative h-[52vh] min-h-[320px] w-full overflow-hidden rounded-[16px] border border-line" />
      <p role="status" className="font-semibold">{size}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon="retry" disabled={!corners.length} onClick={() => setCorners((c) => c.slice(0, -1))}>Take back last corner</Button>
        <Button size="sm" icon="trash" disabled={!corners.length} onClick={() => setCorners([])}>Start over</Button>
        <Button size="sm" icon="pin" onClick={here}>Go to where I am</Button>
        <Button size="sm" icon="image" aria-pressed={above} onClick={flip}>{above ? "Show the street map" : "Show the photo from above"}</Button>
      </div>
      {note && <p role="alert" className="text-[15px] text-muted">{note}</p>}
    </div>
  );
}
