"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MlMap, GeoJSONSource, MapGeoJSONFeature } from "maplibre-gl";
import { typeLabel } from "@/lib/directory-core";

// Business directory map (step 3, Dec 16 2026). Free map tiles from OpenFreeMap (OpenStreetMap data, no key, no cost).
// Points load for the box on screen from /api/businesses/map, with the same filters as the list. Close points group into
// numbered circles; tap a circle to zoom in, tap a pin to see the business and open its page.
const STYLE = "https://tiles.openfreemap.org/styles/liberty";

export type MapFilters = { q?: string; state?: string | null; kind?: string | null; type?: string | null; group?: string | null; service?: string | null; discipline?: string | null; breed?: string | null; open?: boolean };

export function BusinessMap({ filters, center, zoom, single }: {
  filters?: MapFilters;
  center?: [number, number] | null;   // [lng, lat]
  zoom?: number;
  single?: { lng: number; lat: number; name: string; exact: boolean } | null;  // one listing's page: just its pin
}) {
  const box = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<string>(single ? "" : "Loading the map…");
  const [failed, setFailed] = useState(false);
  const fkey = JSON.stringify(filters ?? {});

  // Plain numbers for the effect, so the map only rebuilds when the view really changes (not on every new array).
  const cLng = center?.[0], cLat = center?.[1];
  const sLng = single?.lng, sLat = single?.lat, sExact = single?.exact;
  useEffect(() => {
    const mid: [number, number] | null = cLng != null && cLat != null ? [cLng, cLat] : null;
    const pin = sLng != null && sLat != null ? { lng: sLng, lat: sLat, exact: sExact === true } : null;
    let map: MlMap | null = null;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ctl: AbortController | null = null;
    (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (stop || !box.current) return;
      map = new ml.Map({
        container: box.current, style: STYLE,
        center: pin ? [pin.lng, pin.lat] : mid ?? [-98.35, 39.5],
        zoom: pin ? (pin.exact ? 13 : 10) : zoom ?? (mid ? 8.5 : 3.3),
        attributionControl: { compact: true }, cooperativeGestures: !pin ? false : true,
      });
      map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      map.on("error", (e) => { if (String(e.error?.message ?? "").includes("style")) setFailed(true); });
      const m = map;
      m.on("load", () => {
        if (pin) {
          new ml.Marker({ color: "#14201F" }).setLngLat([pin.lng, pin.lat]).addTo(m);
          return;
        }
        m.addSource("biz", { type: "geojson", data: { type: "FeatureCollection", features: [] }, cluster: true, clusterRadius: 44, clusterMaxZoom: 12 });
        m.addLayer({ id: "clusters", type: "circle", source: "biz", filter: ["has", "point_count"],
          paint: { "circle-color": "#F2C14E", "circle-stroke-color": "#7A5A10", "circle-stroke-width": 1.5,
            "circle-radius": ["step", ["get", "point_count"], 16, 20, 21, 100, 27, 500, 33] } });
        m.addLayer({ id: "cluster-count", type: "symbol", source: "biz", filter: ["has", "point_count"],
          layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 14, "text-font": ["Noto Sans Bold"] },
          paint: { "text-color": "#14201F" } });
        m.addLayer({ id: "pins", type: "circle", source: "biz", filter: ["!", ["has", "point_count"]],
          paint: { "circle-radius": 8, "circle-color": ["match", ["get", "p"], "street", "#14201F", "admin", "#14201F", "#5F6B66"],
            "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 2, "circle-opacity": ["case", ["get", "c"], 0.45, 1] } });

        m.on("click", "clusters", async (e) => {
          const f = e.features?.[0] as MapGeoJSONFeature | undefined;
          if (!f) return;
          const z = await (m.getSource("biz") as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id as number);
          m.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: z });
        });
        m.on("click", "pins", (e) => {
          const f = e.features?.[0];
          if (!f) return;
          const p = f.properties as { s: string; n: string; t: string; p: string; c: boolean };
          const el = document.createElement("div");
          const a = document.createElement("a");
          a.href = `/businesses/${encodeURIComponent(p.s)}`; a.textContent = p.n; a.className = "font-bold";
          const t = document.createElement("div"); t.textContent = p.t + (p.p === "town" ? " (town centre)" : p.p === "zip" ? " (ZIP area)" : "");
          t.className = "text-[14px] text-muted";
          el.append(a, t);
          new ml.Popup({ closeButton: true, maxWidth: "260px" }).setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number]).setDOMContent(el).addTo(m);
        });
        for (const l of ["clusters", "pins"]) {
          m.on("mouseenter", l, () => { m.getCanvas().style.cursor = "pointer"; });
          m.on("mouseleave", l, () => { m.getCanvas().style.cursor = ""; });
        }

        const load = () => {
          ctl?.abort(); ctl = new AbortController();
          const b = m.getBounds();
          const f = JSON.parse(fkey) as MapFilters;
          const qs = new URLSearchParams({ s: b.getSouth().toFixed(4), w: b.getWest().toFixed(4), n: b.getNorth().toFixed(4), e: b.getEast().toFixed(4) });
          for (const [k, v] of Object.entries(f)) if (v) qs.set(k, k === "open" ? "1" : String(v));
          setStatus("Loading businesses…");
          fetch(`/api/businesses/map?${qs}`, { signal: ctl.signal })
            .then((r) => r.ok ? r.json() : Promise.reject(r.status))
            .then((j: { points: { listing_id: string; slug: string; name: string; city: string | null; state: string | null; lat: number; lng: number; geo_precision: string; closed: boolean | null; main_type?: string | null }[]; total: number }) => {
              (m.getSource("biz") as GeoJSONSource).setData({ type: "FeatureCollection", features: j.points.map((p) => ({
                type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] },
                properties: { s: p.slug, n: p.name, t: [typeLabel(p.main_type), [p.city, p.state].filter(Boolean).join(", ")].filter(Boolean).join(" · "), p: p.geo_precision, c: Boolean(p.closed) },
              })) });
              setStatus(j.total === 0 ? "No businesses with a map pin here. Zoom out or change the filters."
                : j.total > j.points.length ? `Showing ${j.points.length.toLocaleString("en-US")} of ${Number(j.total).toLocaleString("en-US")} here. Zoom in to see all.`
                : `${j.total.toLocaleString("en-US")} ${j.total === 1 ? "business" : "businesses"} on the map here.`);
            })
            .catch((err) => { if ((err as Error)?.name !== "AbortError") setStatus("The map points didn't load. Move the map to try again."); });
        };
        m.on("moveend", () => { clearTimeout(timer); timer = setTimeout(load, 250); });
        load();
      });
    })();
    return () => { stop = true; clearTimeout(timer); ctl?.abort(); map?.remove(); };
  }, [fkey, cLng, cLat, zoom, sLng, sLat, sExact]);

  return (
    <div className="grid gap-2">
      <div ref={box} role="region" aria-label={single ? `Map showing ${single.name}` : "Map of businesses"}
        className={single ? "h-[220px] w-full overflow-hidden rounded-[16px] border border-line md:h-[260px]" : "h-[62vh] min-h-[360px] w-full overflow-hidden rounded-[16px] border border-line"} />
      {failed ? <p role="alert" className="text-[15px] text-muted">The map couldn&rsquo;t load. The list still works.</p>
        : status && <p role="status" aria-live="polite" className="text-[15px] text-muted">{status}</p>}
    </div>
  );
}
