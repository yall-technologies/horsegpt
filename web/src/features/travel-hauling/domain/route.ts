import { haversine, METERS_PER_MILE } from "../../../../lib/travel/gpx.ts";

// Guessing the road miles, the hours and the fuel. Every number that shapes the guess comes from Admin.
export type Point = { lat: number; lng: number };
export type RoutePace = { roadPercent: number; speedMph: number; restHours: number; restMinutes: number; dayHours: number };
export type Drive = { miles: number; driveHours: number; restStops: number; totalHours: number; tooLong: boolean };

const PERCENT = 100;
const MINUTES_IN_HOUR = 60;

/** Road miles through the points in order, or null when fewer than two are known. */
export function guessMiles(points: (Point | null)[], roadPercent: number): number | null {
  const known = points.filter((p): p is Point => p !== null);
  if (known.length < 2) return null;
  let meters = 0;
  known.slice(1).forEach((p, i) => { meters += haversine(known[i] as Point, p); });
  return Math.round((meters / METERS_PER_MILE) * (roadPercent / PERCENT));
}

/** Hours behind the wheel, the rest stops the horses need on the way, and the whole trip with them. */
export function planDrive(miles: number, pace: RoutePace): Drive {
  const driveHours = miles / pace.speedMph;
  const restStops = Math.max(0, Math.ceil(driveHours / pace.restHours) - 1);
  return { miles, driveHours, restStops, totalHours: driveHours + (restStops * pace.restMinutes) / MINUTES_IN_HOUR, tooLong: driveHours > pace.dayHours };
}

/** "9 hours 15 minutes", to the nearest quarter hour. */
export function hoursWords(hours: number): string {
  const QUARTERS = 4, QUARTER_MINUTES = 15;
  const quarters = Math.max(1, Math.round(hours * QUARTERS));
  const h = Math.floor(quarters / QUARTERS), m = (quarters % QUARTERS) * QUARTER_MINUTES;
  return [h ? `${h} ${h === 1 ? "hour" : "hours"}` : "", m ? `${m} minutes` : ""].filter(Boolean).join(" ");
}

export const fuelCents = (miles: number, mpg: number, cents: number) => Math.round((miles / mpg) * cents);
