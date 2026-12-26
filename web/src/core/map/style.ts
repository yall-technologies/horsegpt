// The land maps: free street tiles (OpenFreeMap, OpenStreetMap data) and free photos from above (US Geological Survey). No key, no cost.
const WEST = -98.35, NORTH = 39.5; // the middle of the country
const FILL = 0.28, FILL_PHOTO = 0.18;
export const LAND_MAP = {
  style: "https://tiles.openfreemap.org/styles/liberty",
  above: "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}",
  aboveBy: "Photos: US Geological Survey", aboveTile: 256, aboveDeepest: 16,
  middle: [WEST, NORTH] as [number, number], farZoom: 3.3, nearZoom: 15, deepest: 19, padding: 48,
  fill: FILL, fillPhoto: FILL_PHOTO, line: 3, dot: 7, pin: 9, textSize: 14, photo: 0.85, halo: 1.5,
  teal: "#0B6E66", gold: "#F2C14E", ink: "#14201F", white: "#FFFFFF", red: "#92261A",
} as const;
export type Tone = "teal" | "gold" | "red" | "ink";
