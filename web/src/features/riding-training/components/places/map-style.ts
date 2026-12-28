import type { StyleSpecification } from "maplibre-gl";

// Free map tiles from OpenFreeMap, like the business map. BLANK: a plain board for when they don't load.
export const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
export const BLANK_MAP: StyleSpecification = { version: 8, sources: {}, layers: [{ id: "board", type: "background", paint: { "background-color": "#F8F4EA" } }] };
