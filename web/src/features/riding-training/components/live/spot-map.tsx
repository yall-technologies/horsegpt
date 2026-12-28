"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MlMap, Marker } from "maplibre-gl";
import { MAP_STYLE } from "../places/map-style";

const ZOOM = 14;
const TEAL = "#095751";

/** One spot on a map. It moves as new places come in. The map pictures don't load: the words and link around it still say where. */
export function SpotMap({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const pin = useRef<Marker | null>(null);
  const at = useRef<[number, number]>([lng, lat]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stop = false;
    void (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (stop || !box.current) return;
      const m = new ml.Map({ container: box.current, style: MAP_STYLE, center: at.current, zoom: ZOOM, attributionControl: { compact: true } });
      map.current = m;
      let drawn = false;
      m.on("load", () => { drawn = true; });
      m.on("error", () => { if (!drawn) setFailed(true); });
      pin.current = new ml.Marker({ color: TEAL }).setLngLat(at.current).addTo(m);
    })().catch(() => setFailed(true));
    return () => { stop = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    at.current = [lng, lat];
    pin.current?.setLngLat(at.current);
    map.current?.easeTo({ center: at.current });
  }, [lat, lng]);
  if (failed) return <p className="text-muted">The map pictures didn&apos;t load. Tap Open in maps instead.</p>;
  return <div ref={box} role="region" aria-label={`Map showing where ${name} is`} className="h-[45vh] min-h-[260px] w-full overflow-hidden rounded-[16px] border border-line" />;
}
