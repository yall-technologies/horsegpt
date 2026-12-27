// The event map: free tiles from OpenFreeMap (OpenStreetMap data, no key), in the app's own colors.
const WEST = -98.35, NORTH = 39.5; // the middle of the country
const DOT = 16, SOME = 10, BIGGER = 21, MANY = 50, BIGGEST = 27;
export const MAP = {
  style: "https://tiles.openfreemap.org/styles/liberty",
  middle: [WEST, NORTH] as [number, number],
  farZoom: 3.3, nearZoom: 11, padding: 44, groupRadius: 44, textSize: 14, pin: 9, noteWidth: "280px", noteRows: 12,
  groupSizes: [DOT, SOME, BIGGER, MANY, BIGGEST] as const, // radius, then from 10 events, then from 50
  teal: "#0B6E66", gold: "#F2C14E", goldInk: "#7A5A10", ink: "#14201F", white: "#FFFFFF",
};
