const EARTH_METERS = 6_371_000, HALF_TURN = 180;
const rad = (d: number) => (d * Math.PI) / HALF_TURN;
export type Spot = { lat: number; lng: number };

export function metersApart(a: Spot, b: Spot): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_METERS * Math.asin(Math.sqrt(h));
}
