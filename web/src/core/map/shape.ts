// Land measuring on a round earth. Corners are [longitude, latitude].
export type Corner = [number, number];
const RADIUS_M = 6_371_008.8, ACRE_M2 = 4_046.8564224, FOOT_M = 0.3048, HALF_TURN = 180;
export const MIN_CORNERS = 3, MAX_CORNERS = 200;
const FULL_LAT = 90, KEEP = 1e6;
const rad = (d: number) => (d * Math.PI) / HALF_TURN;

/** Corners saved with a record, or none when what is there isn't a shape. */
export function cornersOf(v: unknown): Corner[] {
  const list = (v as { corners?: unknown } | null)?.corners;
  if (!Array.isArray(list) || list.length < MIN_CORNERS || list.length > MAX_CORNERS) return [];
  const good = list.every((c) => Array.isArray(c) && c.length === 2 && c.every((n) => typeof n === "number" && Number.isFinite(n))
    && Math.abs(c[0]) <= HALF_TURN && Math.abs(c[1]) <= FULL_LAT);
  return good ? (list as Corner[]).map(([x, y]) => [Math.round(x * KEEP) / KEEP, Math.round(y * KEEP) / KEEP]) : [];
}
/** The drawn shape posted by the map's hidden box. */
export function cornersFrom(raw: string): Corner[] {
  try { return cornersOf(JSON.parse(raw)); } catch { return []; }
}
export function acresOf(corners: readonly Corner[]): number {
  if (corners.length < MIN_CORNERS) return 0;
  const sum = corners.reduce((t, [x1, y1], i) => {
    const [x2, y2] = corners[(i + 1) % corners.length] as Corner;
    return t + rad(x2 - x1) * (2 + Math.sin(rad(y1)) + Math.sin(rad(y2)));
  }, 0);
  return Math.abs((sum * RADIUS_M * RADIUS_M) / 2) / ACRE_M2;
}
export function feetBetween([x1, y1]: Corner, [x2, y2]: Corner): number {
  const a = Math.sin(rad(y2 - y1) / 2) ** 2 + Math.cos(rad(y1)) * Math.cos(rad(y2)) * Math.sin(rad(x2 - x1) / 2) ** 2;
  return (2 * RADIUS_M * Math.asin(Math.sqrt(a))) / FOOT_M;
}
/** Feet along the corners; closed adds the last side back to the first. */
export const feetAlong = (corners: readonly Corner[], closed: boolean): number =>
  corners.reduce((t, c, i) => (i === 0 ? t : t + feetBetween(corners[i - 1] as Corner, c)), 0)
  + (closed && corners.length >= MIN_CORNERS ? feetBetween(corners[corners.length - 1] as Corner, corners[0] as Corner) : 0);
/** Tenths under 100 acres, whole acres above. */
export const acresWords = (acres: number): string => `${acres.toLocaleString("en-US", { maximumFractionDigits: acres < 100 ? 1 : 0 })} acres`;
export function middleOf(corners: readonly Corner[]): Corner | null {
  if (!corners.length) return null;
  const mid = (i: 0 | 1) => { const all = corners.map((c) => c[i]); return (Math.min(...all) + Math.max(...all)) / 2; };
  return [mid(0), mid(1)];
}
