import type { Map as MlMap, LngLatBounds } from "maplibre-gl";
import { LAND_MAP } from "./style";
import type { Corner } from "./shape";

export type Ml = typeof import("maplibre-gl");
export type Started = { ml: Ml; map: MlMap; fit: (corners: Corner[]) => void };

/** Opens a map in a box with the street style and, under everything the app draws, the photo from above (hidden until asked for). */
export async function startMap(box: HTMLElement, onFail: () => void, gestures: boolean): Promise<Started> {
  const ml = (await import("maplibre-gl")).default;
  const map = new ml.Map({ container: box, style: LAND_MAP.style, center: LAND_MAP.middle, zoom: LAND_MAP.farZoom, maxZoom: LAND_MAP.deepest, attributionControl: { compact: true }, cooperativeGestures: gestures });
  map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
  map.on("error", (e) => { if (String(e.error?.message ?? "").includes("style")) onFail(); });
  map.on("load", () => {
    map.addSource("above", { type: "raster", tiles: [LAND_MAP.above], tileSize: LAND_MAP.aboveTile, maxzoom: LAND_MAP.aboveDeepest, attribution: LAND_MAP.aboveBy });
    map.addLayer({ id: "above", type: "raster", source: "above", layout: { visibility: "none" } });
  });
  const fit = (corners: Corner[]) => {
    const around: LngLatBounds = new ml.LngLatBounds();
    corners.forEach((c) => around.extend(c));
    if (around.isEmpty()) return;
    const go = () => map.fitBounds(around, { padding: LAND_MAP.padding, maxZoom: LAND_MAP.nearZoom, animate: false });
    if (box.clientWidth) go(); else map.once("resize", go); // inside a folded box it has no size until the box opens
  };
  return { ml, map, fit };
}
export const showAbove = (map: MlMap, on: boolean) => { if (map.getLayer("above")) map.setLayoutProperty("above", "visibility", on ? "visible" : "none"); };
