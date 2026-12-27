"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MlMap, Marker } from "maplibre-gl";
import type { Point } from "../data/places";
import { airData, airStyle, boundsOf, inUnitedStates, middleOf, type Dot, type Shape } from "../domain/air";

const NEAR = 17;
const CLOSEST = 20;
const EDGE = 40;
const BELOW_DOT: [number, number] = [0, 8];
const WORDS = {
  "CooperativeGesturesHandler.WindowsHelpText": "Hold Ctrl and scroll to zoom the picture",
  "CooperativeGesturesHandler.MacHelpText": "Hold ⌘ and scroll to zoom the picture",
  "CooperativeGesturesHandler.MobileHelpText": "Use two fingers to move the picture",
};

export type AirProps = { center: Point; shapes?: Shape[]; spots?: Dot[]; line?: Point[]; onTap?: (at: Point) => void; label?: string };

/** The land from the air, with the barn's shapes and spots on it. */
export function AirMap({ center, shapes = [], spots = [], line = [], onTap, label = "Aerial picture of your areas" }: AirProps) {
  const box = useRef<HTMLDivElement>(null);
  const tap = useRef(onTap);
  const latest = useRef({ center, shapes, spots, line });
  const [map, setMap] = useState<MlMap | null>(null);
  const [failed, setFailed] = useState(false);
  const covered = inUnitedStates(center.lat, center.lng);
  const drawing = Boolean(onTap);
  const key = JSON.stringify([shapes, spots, line]);

  useEffect(() => { tap.current = onTap; latest.current = { center, shapes, spots, line }; });

  // Built once, so tapping and saving never jump the view.
  useEffect(() => {
    if (!covered) return;
    let made: MlMap | null = null;
    let stop = false;
    let seen = false;
    (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (stop || !box.current) return;
      const now = latest.current;
      const bounds = boundsOf([...now.shapes.flatMap((s) => s.points), ...now.spots]);
      const m = new ml.Map({
        container: box.current, style: airStyle(airData(now.shapes, now.spots, now.line)),
        ...(bounds ? { bounds, fitBoundsOptions: { padding: EDGE, maxZoom: NEAR } } : { center: [now.center.lng, now.center.lat], zoom: NEAR }),
        maxZoom: CLOSEST, cooperativeGestures: true, doubleClickZoom: !drawing, dragRotate: false, pitchWithRotate: false,
        attributionControl: { compact: false }, locale: WORDS,
      });
      made = m;
      m.touchZoomRotate.disableRotation();
      m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      m.addControl(new ml.ScaleControl({ unit: "imperial" }), "bottom-left");
      m.on("error", (e) => { if ((e as { sourceId?: string }).sourceId === "air" && !seen) setFailed(true); });
      m.on("data", (e) => { const d = e as { sourceId?: string; tile?: unknown }; if (d.sourceId === "air" && d.tile) { seen = true; setFailed(false); } });
      m.on("click", (e) => tap.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
      m.on("load", () => setMap(m));
    })().catch(() => setFailed(true));
    return () => { stop = true; setMap(null); made?.remove(); };
  }, [covered, drawing]);

  useEffect(() => {
    if (!map) return;
    let tags: Marker[] = [];
    let gone = false;
    const now = latest.current;
    map.getSource<GeoJSONSource>("draw")?.setData(airData(now.shapes, now.spots, now.line));
    import("maplibre-gl").then(({ default: ml }) => {
      if (gone) return;
      const name = (text: string, spot: Point, below: boolean) => {
        const el = document.createElement("span");
        el.textContent = text;
        el.dataset.noTranslate = "";
        // Without these the map calls every name "Map marker" and says it is a button.
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", text);
        el.className = "pointer-events-none rounded-[6px] border border-line bg-card px-1.5 text-[13px] font-semibold";
        return new ml.Marker({ element: el, anchor: below ? "top" : "center", offset: below ? BELOW_DOT : [0, 0] }).setLngLat([spot.lng, spot.lat]).addTo(map);
      };
      tags = [
        ...now.shapes.flatMap((s) => { const mid = middleOf(s.points); return mid ? [name(s.name, mid, false)] : []; }),
        ...now.spots.map((p) => name(p.name, p, true)),
      ];
    }).catch(() => setFailed(true));
    return () => { gone = true; tags.forEach((t) => t.remove()); };
  }, [map, key]);

  if (!covered) return <p className="text-muted">Aerial pictures cover the United States only.</p>;
  return (
    <div className="grid min-w-0 gap-2 print:hidden">
      <div role="region" aria-label={label}>
        <div ref={box} className="h-[420px] w-full overflow-hidden rounded-[12px] border border-line [&_.maplibregl-ctrl-group_button]:!h-11 [&_.maplibregl-ctrl-group_button]:!w-11" />
      </div>
      {failed && <p role="alert">The aerial picture didn&apos;t load. Your shapes are still saved.</p>}
    </div>
  );
}

/** Folded shut: the map and its pictures load only when somebody opens it. */
export function AirFold(props: AirProps) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">See it from the air</summary>
      {open && <AirMap {...props} />}
    </details>
  );
}
