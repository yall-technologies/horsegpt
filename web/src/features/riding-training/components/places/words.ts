import type { Units } from "../../domain/ride-core";

const FT_PER_M = 3.28084;

/** A short distance (a marker, GPS error) in feet or metres. */
export const shortDist = (m: number, units: Units) => (units === "metric" ? `${m.toFixed(1)} m` : `${Math.round(m * FT_PER_M)} ft`);
export const feetToMetres = (ft: number) => ft / FT_PER_M;
export const shortUnit = (units: Units) => (units === "metric" ? { per: 1, word: "m" } : { per: FT_PER_M, word: "ft" });

/** Said wherever marked spots are shown. */
export const gpsHonesty = (units: Units) =>
  `Phone GPS is usually off by ${units === "metric" ? "3 to 5 metres" : "10 to 15 feet"}, so this shows the path you took. It is not an official measure.`;
