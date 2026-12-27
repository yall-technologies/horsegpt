"use client";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MlMap, Marker } from "maplibre-gl";
import { Button } from "@core/ui/button";
import type { Corner } from "./shape";
import { showAbove, startMap } from "./start-map";
import { LAND_MAP } from "./style";

const PLACES = 6;
/** Tap one place on the map. Inside a form it posts `lat` and `lng`, both empty when nothing is picked. */
export function PickSpot({ start, near = [], label }: { start?: Corner | null; near?: Corner[]; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef<{ map: MlMap; pin: Marker } | null>(null);
  const [spot, setSpot] = useState<Corner | null>(start ?? null);
  const [note, setNote] = useState("");
  const first = useRef({ start, near });
  useEffect(() => {
    let stop = false;
    let mine: MlMap | null = null;
    void (async () => {
      if (!box.current) return;
      const { ml, map, fit } = await startMap(box.current, () => setNote("The map couldn't load. You can save without a place."), false);
      if (stop) return map.remove();
      mine = map;
      const { start: at, near: around } = first.current;
      fit(at ? [at] : around);
      map.on("load", () => showAbove(map, true));
      map.on("click", (e) => setSpot([e.lngLat.lng, e.lngLat.lat]));
      map.getCanvas().style.cursor = "crosshair";
      const pin = new ml.Marker({ color: LAND_MAP.teal });
      live.current = { map, pin };
      if (at) pin.setLngLat(at).addTo(map);
    })();
    return () => { stop = true; mine?.remove(); live.current = null; };
  }, []);
  useEffect(() => { const l = live.current; if (l) { if (spot) l.pin.setLngLat(spot).addTo(l.map); else l.pin.remove(); } }, [spot]);
  const here = () => {
    if (!("geolocation" in navigator)) return setNote("This device can't share where you are.");
    navigator.geolocation.getCurrentPosition(
      (p) => { const at: Corner = [p.coords.longitude, p.coords.latitude]; setNote(""); setSpot(at); live.current?.map.jumpTo({ center: at, zoom: LAND_MAP.nearZoom }); },
      () => setNote("Your device didn't share where you are. Move the map by hand."));
  };
  return (
    <div className="grid gap-2">
      <input type="hidden" name="lat" value={spot ? spot[1].toFixed(PLACES) : ""} />
      <input type="hidden" name="lng" value={spot ? spot[0].toFixed(PLACES) : ""} />
      <div ref={box} role="application" aria-label={label} className="relative h-[44vh] min-h-[280px] w-full overflow-hidden rounded-[16px] border border-line" />
      <p role="status" className="font-semibold">{spot ? "The place is picked." : "Tap the map where it is."}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon="pin" onClick={here}>I&apos;m standing at it</Button>
        <Button size="sm" icon="trash" disabled={!spot} onClick={() => setSpot(null)}>Take the place off</Button>
      </div>
      {note && <p role="alert" className="text-[15px] text-muted">{note}</p>}
    </div>
  );
}
