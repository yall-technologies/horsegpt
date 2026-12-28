"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type MapLibre from "maplibre-gl";
import type { Map as MlMap, Marker } from "maplibre-gl";
import type { Spot } from "../data/places";

// Free map tiles from OpenFreeMap (OpenStreetMap data), as on the business map.
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const WEST = -98.35, NORTH = 39.5, MIDDLE: [number, number] = [WEST, NORTH], WORLD_EDGE = 180;
const FAR = 3.3, NEAR = 11, EDGE = 48, WAIT_MS = 300, PIN = 26;
type Ml = typeof MapLibre;
type Shown = Omit<Spot, "slug" | "posts"> & Partial<Pick<Spot, "slug" | "posts">>;

/** One pin: a button on the map that opens a small card with the way in. */
function pinOf(ml: Ml, s: Shown): Marker {
  const pin = document.createElement("button"), card = document.createElement("div"), link = document.createElement("a"), day = document.createElement("div");
  pin.type = "button";
  pin.setAttribute("aria-label", `${s.kind === "event" ? "Show" : "Check-in"}: ${s.name}`);
  pin.style.cssText = `width:${PIN}px;height:${PIN}px;border-radius:50%;border:3px solid #fff;background:${s.kind === "event" ? "#0B6E66" : "#F2C14E"};box-shadow:0 0 0 1.5px #14201F`;
  pin.addEventListener("keypress", (e) => e.stopImmediatePropagation()); // Enter already clicks a button; the map would open and close the card in one go
  link.href = s.kind === "event" ? (s.slug ? `/events/${s.slug}` : "/events") : `/feed/${s.id}`;
  link.textContent = s.name;
  link.className = "font-bold";
  day.textContent = `${s.on_day}${s.posts && s.posts > 1 ? ` · ${s.posts} posts` : ""}`;
  card.append(link, day);
  return new ml.Marker({ element: pin }).setLngLat([s.lng, s.lat]).setPopup(new ml.Popup({ maxWidth: "240px" }).setDOMContent(card));
}

export function SpotMap({ mine }: { mine: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState("Loading the map…");
  useEffect(() => {
    let map: MlMap | null = null, gone = false, timer: ReturnType<typeof setTimeout> | undefined, pins: Marker[] = [];
    void (async () => {
      const ml = (await import("maplibre-gl")).default;
      if (gone || !box.current) return;
      const m = new ml.Map({ container: box.current, style: STYLE, center: MIDDLE, zoom: FAR, attributionControl: { compact: true }, cooperativeGestures: true });
      map = m;
      m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      m.addControl(new ml.GeolocateControl({ fitBoundsOptions: { maxZoom: NEAR } }), "top-right");
      box.current.querySelector(".maplibregl-ctrl-geolocate")?.setAttribute("aria-label", "Find my location"); // the map names it only after asking the browser
      const load = async () => {
        const b = m.getBounds(), q = new URLSearchParams(mine ? { mine: "1" } : { s: `${b.getSouth()}`, w: `${Math.max(-WORLD_EDGE, b.getWest())}`, n: `${b.getNorth()}`, e: `${Math.min(WORLD_EDGE, b.getEast())}` });
        try {
          const r = await fetch(`/api/posts/map?${q}`), { spots = [], error } = (await r.json()) as { spots?: Shown[]; error?: string };
          if (gone) return;
          pins.forEach((p) => p.remove());
          pins = spots.map((s) => pinOf(ml, s).addTo(m));
          setSaid(error ?? (spots.length ? `${spots.length} ${spots.length === 1 ? "place" : "places"} here` : mine ? "" : "Nothing here yet. Move the map or zoom out."));
          if (mine && spots.length) m.fitBounds(spots.reduce((all, s) => all.extend([s.lng, s.lat]), new ml.LngLatBounds()), { padding: EDGE, maxZoom: NEAR });
        } catch { if (!gone) setSaid("The map didn't load. Check your signal and move the map to try again."); }
      };
      if (!mine) m.on("moveend", () => { clearTimeout(timer); timer = setTimeout(() => void load(), WAIT_MS); });
      void load();
    })().catch(() => { if (!gone) setSaid("The map can't be shown in this browser right now. Reload the page to try again."); });
    return () => { gone = true; clearTimeout(timer); map?.remove(); };
  }, [mine]);
  return (
    <div className="grid gap-2">
      <div ref={box} role="region" aria-label={mine ? "Map of my places" : "Map of check-ins and shows"} className="h-[56vh] min-h-[340px] w-full overflow-hidden rounded-[16px] border border-line" />
      <p role="status" aria-live="polite" className="text-[15px] text-muted empty:hidden">{said}</p>
      {!mine && <p className="flex flex-wrap gap-x-5 text-[15px]"><span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-4 rounded-full border border-ink bg-teal" />Shows</span><span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 w-4 rounded-full border border-ink bg-gold" />Check-ins</span></p>}
    </div>
  );
}
