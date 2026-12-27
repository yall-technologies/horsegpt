import type { StyleSpecification } from "maplibre-gl";
import type { Point } from "../data/places.ts";

export type Shape = { name: string; points: readonly Point[] };
export type Dot = Point & { name: string };

const CORNERS = 3;
/** Free public aerial pictures, United States only, sharp to TILE_ZOOM and stretched past it. */
const TILES = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}";
const TILE_ZOOM = 16;
const TILE_SIZE = 256;
const GOLD = "#F2C14E";
const INK = "#14201F";
const FILL_STRENGTH = 0.18;
const LINE_WIDTH = 2;
const DOT_SIZE = 6;

// Rough boxes in degrees. Alaska's far islands cross to the other side of the date line.
const US_BOXES = [
  { south: 24.4, west: -125, north: 49.5, east: -66.9 },
  { south: 51, west: -180, north: 71.5, east: -129.9 },
  { south: 51, west: 172, north: 53.5, east: 180 },
  { south: 18.8, west: -160.6, north: 22.4, east: -154.7 },
] as const;

export const inUnitedStates = (lat: number, lng: number): boolean =>
  US_BOXES.some(({ south, west, north, east }) => lat >= south && lat <= north && lng >= west && lng <= east);

/** West-south and east-north corners around the points, or nothing when there are none. */
export function boundsOf(points: readonly Point[]): [[number, number], [number, number]] | null {
  if (!points.length) return null;
  const lats = points.map((p) => p.lat), lngs = points.map((p) => p.lng);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

export function middleOf(points: readonly Point[] | null | undefined): Point | null {
  const box = boundsOf(points ?? []);
  return box && { lat: (box[0][1] + box[1][1]) / 2, lng: (box[0][0] + box[1][0]) / 2 };
}

const at = (p: Point): [number, number] => [p.lng, p.lat];
const feature = (kind: string, geometry: GeoJSON.Geometry): GeoJSON.Feature => ({ type: "Feature", properties: { kind }, geometry });

/** Saved areas, marked spots, and the line being drawn. */
export function airData(shapes: readonly Shape[], spots: readonly Dot[], line: readonly Point[]): GeoJSON.FeatureCollection {
  const areas = shapes.flatMap((s) => {
    const first = s.points[0];
    return first && s.points.length >= CORNERS ? [feature("area", { type: "Polygon", coordinates: [[...s.points, first].map(at)] })] : [];
  });
  const first = line[0];
  // Three corners or more close up, so the shape reads as it will be saved.
  const path = first && line.length >= CORNERS ? [...line, first] : line;
  const drawn = path.length > 1 ? [feature("line", { type: "LineString", coordinates: path.map(at) })] : [];
  const dots = [...spots.map((p) => feature("spot", { type: "Point", coordinates: at(p) })), ...line.map((p) => feature("corner", { type: "Point", coordinates: at(p) }))];
  return { type: "FeatureCollection", features: [...areas, ...drawn, ...dots] };
}

/** The whole map: aerial pictures with the barn's lines on top. No fonts to fetch, names are page text. */
export function airStyle(data: GeoJSON.FeatureCollection): StyleSpecification {
  return {
    version: 8,
    sources: {
      air: { type: "raster", tiles: [TILES], tileSize: TILE_SIZE, maxzoom: TILE_ZOOM, attribution: "USGS The National Map" },
      draw: { type: "geojson", data },
    },
    layers: [
      { id: "air", type: "raster", source: "air" },
      { id: "fill", type: "fill", source: "draw", filter: ["==", ["get", "kind"], "area"], paint: { "fill-color": GOLD, "fill-opacity": FILL_STRENGTH } },
      { id: "edge", type: "line", source: "draw", filter: ["in", ["get", "kind"], ["literal", ["area", "line"]]], paint: { "line-color": GOLD, "line-width": LINE_WIDTH } },
      { id: "dots", type: "circle", source: "draw", filter: ["in", ["get", "kind"], ["literal", ["spot", "corner"]]], paint: { "circle-radius": DOT_SIZE, "circle-color": ["match", ["get", "kind"], "corner", GOLD, INK], "circle-stroke-color": "#FFFFFF", "circle-stroke-width": LINE_WIDTH } },
    ],
  };
}
