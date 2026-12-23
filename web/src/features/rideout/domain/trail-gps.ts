export type GpsPoint = { lat: number; lng: number };

const HALF_TURN = 180;

export function trailMilesTenths(points: readonly GpsPoint[]): number {
  if (points.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const dLat = b.lat - a.lat;
    const dLng = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / HALF_TURN);
    sum += Math.sqrt(dLat * dLat + dLng * dLng);
  }
  const TENTHS = 10;
  const DEGREE_MILES = 69;
  return Math.round(sum * DEGREE_MILES * TENTHS);
}
