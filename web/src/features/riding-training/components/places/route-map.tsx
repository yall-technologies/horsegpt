"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MlMap, StyleSpecification } from "maplibre-gl";
import { Button } from "@core/ui/button";
import type { LinePoint } from "../../domain/route-line";

// Free map tiles from OpenFreeMap, like the business map. No tiles: a blank board that still takes taps.
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const BLANK: StyleSpecification = { version: 8, sources: {}, layers: [{ id: "board", type: "background", paint: { "background-color": "#F8F4EA" } }] };
/** The middle of the United States, until the phone says where you are. */
const US_LNG = -98.35, US_LAT = 39.5;
const START: LinePoint = [US_LNG, US_LAT];
const FAR_ZOOM = 3.3;
const NEAR_ZOOM = 14;

export function RouteMap({ points, onAdd, center }: { points: LinePoint[]; onAdd: (p: LinePoint) => void; center: LinePoint | null }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const line = useRef(points);
  const add = useRef(onAdd);
  const [noTiles, setNoTiles] = useState(false);
  useEffect(() => { add.current = onAdd; }, [onAdd]);

  useEffect(() => {
    let stop = false;
    (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (stop || !box.current) return;
      const m = new ml.Map({ container: box.current, style: STYLE, center: START, zoom: FAR_ZOOM, attributionControl: { compact: true } });
      map.current = m;
      m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      let styled = false;
      m.on("error", () => { if (!styled) { styled = true; setNoTiles(true); m.setStyle(BLANK); } });
      m.on("styledata", () => {
        if (!m.isStyleLoaded() || m.getSource("drawn")) return;
        styled = true;
        m.addSource("drawn", { type: "geojson", data: shape(line.current) });
        m.addLayer({ id: "drawn-line", type: "line", source: "drawn", paint: { "line-color": "#095751", "line-width": 4 } });
        m.addLayer({ id: "drawn-points", type: "circle", source: "drawn", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 6, "circle-color": "#14201F" } });
      });
      m.on("click", (e) => add.current([e.lngLat.lng, e.lngLat.lat]));
    })();
    return () => { stop = true; map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    line.current = points;
    (map.current?.getSource("drawn") as GeoJSONSource | undefined)?.setData(shape(points));
  }, [points]);

  useEffect(() => { if (center) map.current?.jumpTo({ center, zoom: NEAR_ZOOM }); }, [center]);

  return (
    <div className="grid gap-2">
      <div ref={box} role="region" aria-label="Map for drawing a route. Tap to add a point." className="h-[50vh] min-h-[280px] w-full overflow-hidden rounded-[16px] border border-line" />
      <div><Button size="sm" icon="plus" onClick={() => { const c = map.current?.getCenter(); if (c) add.current([c.lng, c.lat]); }}>Add the middle of the map</Button></div>
      {noTiles && <p role="status" className="text-muted">The map pictures didn&apos;t load. You can still add points and see your line below.</p>}
    </div>
  );
}

function shape(points: LinePoint[]): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [
    ...(points.length > 1 ? [{ type: "Feature" as const, geometry: { type: "LineString" as const, coordinates: points }, properties: {} }] : []),
    ...points.map((p) => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: p }, properties: {} })),
  ] };
}
