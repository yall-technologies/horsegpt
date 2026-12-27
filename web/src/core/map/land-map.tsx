"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MlMap } from "maplibre-gl";
import { Button } from "@core/ui/button";
import { acresOf, acresWords, type Corner } from "./shape";
import { showAbove, startMap } from "./start-map";
import { LAND_MAP, type Tone } from "./style";

export type LandShape = { id: string; label: string; corners: Corner[]; tone?: Tone; href?: string };
export type LandPin = { id: string; label: string; lat: number; lng: number; tone?: Tone; href?: string };
export type LandPhoto = { id: string; url: string; corners: [Corner, Corner, Corner, Corner] };

const feature = (geometry: GeoJSON.Geometry, properties: GeoJSON.GeoJsonProperties): GeoJSON.Feature => ({ type: "Feature", geometry, properties });
const all = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });

/** Land outlines, pins and photos taken from above on one map. Everything on it is also in a list on the page, for anyone who can't use a map. */
export function LandMap({ shapes, pins = [], photos = [], label }: { shapes: LandShape[]; pins?: LandPin[]; photos?: LandPhoto[]; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef<MlMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [above, setAbove] = useState(false);
  const data = JSON.stringify({ shapes, pins, photos });
  useEffect(() => {
    let stop = false;
    let mine: MlMap | null = null;
    void (async () => {
      if (!box.current) return;
      const { map, fit } = await startMap(box.current, () => setFailed(true), true);
      if (stop) return map.remove();
      mine = live.current = map;
      const d = JSON.parse(data) as { shapes: LandShape[]; pins: LandPin[]; photos: LandPhoto[] };
      fit([...d.shapes.flatMap((s) => s.corners), ...d.pins.map((p): Corner => [p.lng, p.lat])]);
      map.on("load", () => {
        for (const p of d.photos) {
          map.addSource(`photo-${p.id}`, { type: "image", url: p.url, coordinates: p.corners });
          map.addLayer({ id: `photo-${p.id}`, type: "raster", source: `photo-${p.id}`, paint: { "raster-opacity": LAND_MAP.photo } });
        }
        const land = d.shapes.filter((s) => s.corners.length > 0).map((s) => feature({ type: "Polygon", coordinates: [[...s.corners, s.corners[0] as Corner]] },
          { label: `${s.label}\n${acresWords(acresOf(s.corners))}`, color: LAND_MAP[s.tone ?? "teal"], href: s.href ?? "" }));
        map.addSource("land", { type: "geojson", data: all(land) });
        map.addLayer({ id: "land", type: "fill", source: "land", paint: { "fill-color": ["get", "color"], "fill-opacity": LAND_MAP.fill } });
        map.addLayer({ id: "land-line", type: "line", source: "land", paint: { "line-color": ["get", "color"], "line-width": LAND_MAP.line } });
        map.addSource("pins", { type: "geojson", data: all(d.pins.map((p) => feature({ type: "Point", coordinates: [p.lng, p.lat] }, { label: p.label, color: LAND_MAP[p.tone ?? "ink"], href: p.href ?? "" }))) });
        map.addLayer({ id: "pins", type: "circle", source: "pins", paint: { "circle-radius": LAND_MAP.pin, "circle-color": ["get", "color"], "circle-stroke-color": LAND_MAP.white, "circle-stroke-width": 2 } });
        for (const [layer, source] of [["land-words", "land"], ["pin-words", "pins"]] as const) {
          map.addLayer({ id: layer, type: "symbol", source, layout: { "text-field": ["get", "label"], "text-size": LAND_MAP.textSize, "text-font": ["Noto Sans Bold"], "text-offset": source === "pins" ? [0, LAND_MAP.halo] : [0, 0] }, paint: { "text-color": LAND_MAP.ink, "text-halo-color": LAND_MAP.white, "text-halo-width": 2 } });
        }
        for (const layer of ["land", "pins"]) {
          map.on("click", layer, (e) => { const to = String(e.features?.[0]?.properties.href ?? ""); if (to.startsWith("/")) window.location.assign(to); });
          map.on("mouseenter", layer, () => { map.getCanvas().style.cursor = "pointer"; });
          map.on("mouseleave", layer, () => { map.getCanvas().style.cursor = ""; });
        }
      });
    })();
    return () => { stop = true; mine?.remove(); live.current = null; };
  }, [data]);
  const flip = () => { const next = !above; setAbove(next); if (live.current) showAbove(live.current, next); };
  return (
    <div className="grid gap-2">
      <div ref={box} role="region" aria-label={label} className="relative h-[52vh] min-h-[320px] w-full overflow-hidden rounded-[16px] border border-line" />
      <Button size="sm" icon="image" className="justify-self-start" aria-pressed={above} onClick={flip}>{above ? "Show the street map" : "Show the photo from above"}</Button>
      {failed && <p role="alert" className="text-[15px] text-muted">The map couldn&apos;t load. The list on this page still works.</p>}
    </div>
  );
}
