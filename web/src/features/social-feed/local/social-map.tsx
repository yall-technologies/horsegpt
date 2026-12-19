"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MlMap } from "maplibre-gl";
import { US_CENTER } from "../config/caps";

// Corral map (W36): pins for check-ins and places, free OpenFreeMap tiles (no key). Tap a pin to open its link.
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const WIDE_ZOOM = 3.3;
const NEAR_ZOOM = 8;
const PIN = { checkin: "#0B6E66", alert: "#B42318", place: "#14201F" } as const;
export type MapPoint = { lat: number; lng: number; label: string; href?: string; kind: keyof typeof PIN };

export function SocialMap({ points, center, label }: { points: MapPoint[]; center?: { lat: number; lng: number } | null; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const data = JSON.stringify({ points, center: center ?? null });
  useEffect(() => {
    let map: MlMap | null = null;
    let stop = false;
    const { points: pts, center: mid } = JSON.parse(data) as { points: MapPoint[]; center: { lat: number; lng: number } | null };
    (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (stop || !box.current) return;
      const first = mid ?? pts[0] ?? null;
      map = new ml.Map({ container: box.current, style: STYLE, center: first ? [first.lng, first.lat] : US_CENTER,
        zoom: first ? NEAR_ZOOM : WIDE_ZOOM, attributionControl: { compact: true }, cooperativeGestures: true });
      map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      map.on("error", (e) => { if (String(e.error?.message ?? "").includes("style")) setFailed(true); });
      for (const p of pts) {
        const el = document.createElement(p.href ? "a" : "span");
        if (p.href && el instanceof HTMLAnchorElement) el.href = p.href;
        el.setAttribute("aria-label", p.label);
        el.className = "block size-5 rounded-full border-2 border-white shadow";
        el.style.background = PIN[p.kind];
        new ml.Marker({ element: el }).setLngLat([p.lng, p.lat]).setPopup(new ml.Popup({ offset: 12 }).setText(p.label)).addTo(map);
      }
    })();
    return () => { stop = true; map?.remove(); };
  }, [data]);
  if (failed) return <p className="rounded-[14px] border border-line bg-side px-4 py-3 text-muted">The map didn&apos;t load. The list below has the same places.</p>;
  return <div ref={box} role="region" aria-label={label} className="h-[340px] w-full overflow-hidden rounded-[16px] border border-line" />;
}
