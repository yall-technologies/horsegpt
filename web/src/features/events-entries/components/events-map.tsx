"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import { MAP } from "../config/map";

export type MapPoint = { name: string; slug: string; when: string; place: string; lat: number; lng: number };
type Me = { lat: number; lng: number } | null;

const point = (lng: number, lat: number): GeoJSON.Point => ({ type: "Point", coordinates: [lng, lat] });
const collection = (points: MapPoint[]): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection", features: points.map((p) => ({ type: "Feature", geometry: point(p.lng, p.lat), properties: { slug: p.slug, name: p.name, when: p.when, place: p.place } })),
});

/** What a tapped pin says. Shows at one arena share one spot, so the note lists them all. Plain text only, never markup. */
function note(rows: { slug?: string; name?: string; when?: string }[], place: string): HTMLElement {
  const box = document.createElement("div");
  const where = document.createElement("p");
  where.textContent = place; where.className = "text-[14px] text-muted";
  for (const r of rows) {
    const a = document.createElement("a");
    a.href = `/events/${encodeURIComponent(r.slug ?? "")}`; a.textContent = `${r.name} · ${r.when}`; a.className = "block py-1.5 font-bold";
    box.append(a);
  }
  box.append(where);
  return box;
}

/** Every event with a known town or arena, on one map. The list under it holds the same events for anyone who can't use a map. */
export function EventsMap({ points, me }: { points: MapPoint[]; me: Me }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const data = JSON.stringify(points);
  const lat = me?.lat, lng = me?.lng;
  useEffect(() => {
    let map: MlMap | null = null;
    let stop = false;
    void (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (stop || !box.current) return;
      const list = JSON.parse(data) as MapPoint[];
      const m = new ml.Map({ container: box.current, style: MAP.style, center: MAP.middle, zoom: MAP.farZoom, attributionControl: { compact: true }, cooperativeGestures: true });
      map = m;
      m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      m.on("error", (e) => { if (String(e.error?.message ?? "").includes("style")) setFailed(true); });
      const around = new ml.LngLatBounds();
      list.forEach((p) => around.extend([p.lng, p.lat]));
      if (lat !== undefined && lng !== undefined) {
        around.extend([lng, lat]);
        new ml.Marker({ color: MAP.gold }).setLngLat([lng, lat]).addTo(m);
      }
      if (!around.isEmpty()) m.fitBounds(around, { padding: MAP.padding, maxZoom: MAP.nearZoom, animate: false });
      m.on("load", () => {
        m.addSource("events", { type: "geojson", data: collection(list), cluster: true, clusterRadius: MAP.groupRadius, clusterMaxZoom: MAP.nearZoom });
        m.addLayer({ id: "groups", type: "circle", source: "events", filter: ["has", "point_count"], paint: { "circle-color": MAP.gold, "circle-stroke-color": MAP.goldInk, "circle-stroke-width": 1, "circle-radius": ["step", ["get", "point_count"], ...MAP.groupSizes] } });
        m.addLayer({ id: "counts", type: "symbol", source: "events", filter: ["has", "point_count"], layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": MAP.textSize, "text-font": ["Noto Sans Bold"] }, paint: { "text-color": MAP.ink } });
        m.addLayer({ id: "pins", type: "circle", source: "events", filter: ["!", ["has", "point_count"]], paint: { "circle-radius": MAP.pin, "circle-color": MAP.teal, "circle-stroke-color": MAP.white, "circle-stroke-width": 2 } });
        const open = (at: [number, number], rows: GeoJSON.GeoJsonProperties[]) =>
          new ml.Popup({ maxWidth: MAP.noteWidth }).setLngLat(at).setDOMContent(note(rows.map((r) => r ?? {}), String(rows[0]?.place ?? ""))).addTo(m);
        m.on("click", "pins", (e) => { const p = e.features?.[0]; if (p) open((p.geometry as GeoJSON.Point).coordinates as [number, number], [p.properties]); });
        m.on("click", "groups", (e) => {
          const g = e.features?.[0];
          if (!g) return;
          const at = (g.geometry as GeoJSON.Point).coordinates as [number, number];
          const src = m.getSource("events") as GeoJSONSource;
          void (async () => {
            const zoom = await src.getClusterExpansionZoom(g.properties.cluster_id as number);
            if (zoom <= MAP.nearZoom) return void m.easeTo({ center: at, zoom });
            const rows = await src.getClusterLeaves(g.properties.cluster_id as number, MAP.noteRows, 0);
            open(at, rows.map((r) => r.properties));
          })();
        });
        for (const layer of ["groups", "pins"]) {
          m.on("mouseenter", layer, () => { m.getCanvas().style.cursor = "pointer"; });
          m.on("mouseleave", layer, () => { m.getCanvas().style.cursor = ""; });
        }
      });
    })();
    return () => { stop = true; map?.remove(); };
  }, [data, lat, lng]);
  return (
    <div className="grid gap-2">
      <div ref={box} role="region" aria-label="Map of events" className="h-[56vh] min-h-[340px] w-full overflow-hidden rounded-[16px] border border-line" />
      {failed && <p role="alert" className="text-[15px] text-muted">The map couldn&apos;t load. The list below still works.</p>}
    </div>
  );
}
